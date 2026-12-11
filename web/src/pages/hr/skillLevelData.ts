export type Holder = { id: string; name?: string; years: number; level: number; grade: string; anonymous?: boolean }
export type CompareBasis = 'SKILLSET' | 'MEMBER_SKILL'
export type CompareAverage = { level: number | null; years: number | null }
export type LevelTone = 'low' | 'mid' | 'high'

const avg = (xs: number[]) => xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0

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
