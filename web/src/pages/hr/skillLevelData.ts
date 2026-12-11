import { koreaToday } from '../../domain/koreaDate.ts'
export type Holder = { id: string; name?: string; years: number; level: number; grade: string; anonymous?: boolean }
export type CompareBasis = 'SKILLSET' | 'MEMBER_SKILL'
export type CompareAverage = { level: number | null; years: number | null }
export type LevelTone = 'low' | 'mid' | 'high'

const avg = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0
/** 평균 대비 위치: (값 - 평균) / 표준편차. 스킬셋 수준 비교와 추천이 같이 씀 */
export const zScore = (v: number, xs: number[]) => {
  if (!xs.length) return 0
  const m = avg(xs), sd = Math.sqrt(avg(xs.map(x => (x - m) ** 2)))
  return sd ? (v - m) / sd : 0
}

/** 비교군 대비 수준 판정. 비교군이 모두 같은 레벨(sd === 0)이면 평균과의 대소로 직접 낮음·높음을 판정한다. */
export const levelTone = (level: number, mean: number, sd: number, z: number | null, refCount: number): LevelTone => {
  if (!refCount) return 'mid'
  if (sd > 0 && z != null) return z <= -1 ? 'low' : z >= 1 ? 'high' : 'mid'
  if (level < mean) return 'low'
  if (level > mean) return 'high'
  return 'mid'
}

export type Metrics = Record<string, number>
export type Person = {
  id: string; m?: Metrics; ss?: Record<string, [level: number, years: number]>
  pf?: Record<string, number>; pj?: { p: string; s: string[]; a: string | null; b: string | null }[]
}
export type Basis = { skillsetIds?: string[]; skillIds?: string[]; memberSkillIds?: string[] }

const dayOf = (d: string) => Date.parse(d) / 864e5
/** 기술 지표 (프로젝트 이력): techYears = 그 기술을 쓴 참여 기간 합(겹치면 한 번), techProjects = 그 프로젝트 수,
    techProf = 보유기술 숙련도 1~3 (경력 기술서에 적은 사람만). 쓴 이력이 없으면 {} */
export function techMetrics(p: Person, skillIds: string[], memberSkillIds: string[], today: string): Metrics {
  const used = (p.pj ?? []).filter(x => x.a && x.s.some(id => skillIds.includes(id)))
  if (!used.length) return {}
  const iv = used.map(x => [dayOf(x.a!), dayOf(x.b && x.b < today ? x.b : today)]).sort((x, y) => x[0] - y[0])
  let total = 0, [s, e] = iv[0]
  for (const [a, b] of iv.slice(1)) {
    if (a > e) { total += e - s; [s, e] = [a, b] } else e = Math.max(e, b)
  }
  total += e - s
  const prof = Math.max(0, ...memberSkillIds.map(m => p.pf?.[m] ?? 0))
  return { techYears: Math.round(total / 365.25 * 10) / 10, techProjects: new Set(used.map(x => x.p)).size, ...(prof ? { techProf: prof } : {}) }
}

/** local: 질문 기준으로 사람별 지표.
    스킬셋 기준(skillsetIds): 그 스킬셋 중 가장 높은 수준(같으면 직무별 경력이 긴 것)이 level·years. 없는 사람은 level·years 빠짐 (축·추천에서 제외)
    기술 기준(skillIds): techYears·techProjects·techProf 를 더함. 기준이 없으면 주력 스킬셋 값(m) 그대로 */
export function metricsFor(people: Person[], basis: Basis | null | undefined, today = koreaToday()): Record<string, Metrics> {
  const ssIds = basis?.skillsetIds ?? [], skillIds = basis?.skillIds ?? []
  return Object.fromEntries(people.filter(p => p.m).map(p => {
    let m: Metrics = p.m!
    if (ssIds.length) {
      const best = ssIds.map(id => p.ss?.[id]).filter(x => x !== undefined).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0]
      const rest = Object.fromEntries(Object.entries(m).filter(([k]) => k !== 'level' && k !== 'years'))
      m = best ? { ...rest, level: best[0], years: best[1] } : rest
    }
    return [p.id, skillIds.length ? { ...m, ...techMetrics(p, skillIds, basis?.memberSkillIds ?? [], today) } : m]
  }))
}

/** local: 추천 1명 = 후보 중 전체 구성원 평균 대비 가장 위 (지표마다 z 를 더함). 점수 없는 후보는 빼고, 동점이면 앞(검색 순위) */
export function recommend(ids: string[], scores: Record<string, Record<string, number>>, keys: string[]) {
  const pop = keys.map(k => Object.values(scores).map(s => s[k]).filter(Number.isFinite))
  let best: string | null = null, top = -Infinity
  for (const id of ids) {
    const s = scores[id]
    if (!s || !keys.every(k => Number.isFinite(s[k]))) continue
    const z = keys.reduce((a, k, i) => a + zScore(s[k], pop[i]), 0)
    if (z > top) { top = z; best = id }
  }
  return best
}

/** 비교 결과: 경력 ±2년 구성원과 같은 직무등급 구성원의 수준·숙련도 평균. 서버 compare는 serverAverage가 있을 때만 평균을 표시한다 */
export function levelResult(
  skillset: { id: string; name: string; job: string },
  target: Holder,
  holders: Holder[],
  basis: CompareBasis = 'SKILLSET',
  serverAverage?: CompareAverage | null,
  evidenceNames?: string[],
) {
  const from = Math.max(0, Math.floor(target.years) - 2), to = Math.floor(target.years) + 2  // 비교 연차대: 경력 ±2년
  // AI compare.py / to_compare와 동일하게 비교군 평균·백분위·표준편차는 본인을 제외하고 계산한다 (비교군이 비었을 때만 전체 폴백)
  const others = holders.filter(h => h !== target && h.id !== target.id)
  const pool = others.length ? others : holders
  const peers = pool.filter(h => h.years >= from && h.years < to + 1).map(h => h.level)
  const overallLevels = pool.map(h => h.level)
  const ref = peers.length ? peers : overallLevels
  const mean = avg(ref), sd = Math.sqrt(avg(ref.map(l => (l - mean) ** 2)))
  const sorted = [...ref].sort((a, b) => a - b), k = sorted.length >> 1
  const median = !sorted.length ? 0 : sorted.length % 2 ? sorted[k] : (sorted[k - 1] + sorted[k]) / 2
  const same = target.grade ? pool.filter(h => h.grade && h.grade === target.grade).map(h => h.level) : []
  const showAverage = serverAverage === undefined ? true : serverAverage?.level != null
  const overallMean = serverAverage?.level != null ? serverAverage.level : avg(overallLevels)
  // 판정은 문장에 보이는 평균(같은 연차대가 없으면 서버 전체 평균)과 같은 기준으로 한다
  const refMean = peers.length ? mean : overallMean
  const z = sd > 0 ? (target.level - refMean) / sd : null
  const tone = levelTone(target.level, refMean, sd, z, ref.length)
  return {
    basis, skillset, target, holders, showAverage, evidenceNames: evidenceNames ?? [],
    band: { from, to, n: peers.length, mean, sd, median,
      below: ref.filter(l => l < target.level).length + ref.filter(l => l === target.level).length / 2 },
    z, tone, overall: { n: pool.length, mean: overallMean },
    grade: { n: same.length, mean: avg(same) },
  }
}
export type LevelResult = ReturnType<typeof levelResult>

/** 연차별 평균 곡선: 각 연차 ±2년 이웃의 평균 (이웃 3명 이상인 연차만) */
export function meanCurve(hs: Holder[]) {
  if (!hs.length) return []
  const max = Math.ceil(Math.max(0, ...hs.map(h => h.years)))
  return Array.from({ length: max + 1 }, (_, x) => {
    const ls = hs.filter(h => Math.abs(h.years - x) <= 2).map(h => h.level)
    return ls.length >= 3 ? { x, y: avg(ls) } : null
  }).filter(p => p !== null)
}
