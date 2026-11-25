import { PEOPLE } from './scenarioData'

/* 연차별 스킬셋 수준 비교 (목업): "김도윤의 현재 Java 스킬셋 수준이 평균에 비해 어때?"
   ponytail: 모집단은 시드 고정 난수로 만든 가짜 데이터 + 시나리오 인물. 실제로는 Java 보유 구성원의 (직무 경력, 스킬셋 수준) 조회 API 로 교체 */

export const LEVEL_Q = '김도윤의 현재 Java 스킬셋 수준이 평균에 비해 어때?'
export const isLevelQuestion = (q: string) => /java|자바/i.test(q) && /평균/.test(q) && /스킬셋|수준|레벨/.test(q)

export type Holder = { id: string; name?: string; years: number; level: number }
export type LevelResult = {
  skill: string; target: Holder; holders: Holder[]
  band: { from: number; to: number; n: number; mean: number; sd: number; median: number; below: number }
  z: number; overall: { n: number; mean: number }
}

// 시드 고정 난수 (새로고침해도 같은 점)
function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32 }
}
const r = rng(42)
const clampLv = (v: number) => Math.min(5, Math.max(1, Math.round(v)))
// 연차가 쌓일수록 수준이 오르되 사람마다 편차가 있는 분포
const HOLDERS: Holder[] = [
  ...Array.from({ length: 84 }, (_, i) => {
    const years = Math.round((1 + r() * 21) * 10) / 10
    return { id: `V${String(i + 101).padStart(3, '0')}`, years, level: clampLv(0.7 + years / 5 + (r() + r() - 1) * 1.6) }
  }),
  ...PEOPLE.filter(p => p.techs.some(([t]) => t === 'Java')).map(p => ({ id: p.id, name: p.name, years: p.years, level: p.level })),
]

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const sdev = (xs: number[]) => { const m = avg(xs); return Math.sqrt(avg(xs.map(x => (x - m) ** 2))) }
const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), k = s.length >> 1; return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2 }

/** 연차대: 대상 연차 ±2년 */
export const bandOf = (years: number) => ({ from: Math.max(0, Math.floor(years) - 2), to: Math.floor(years) + 2 })

export function levelAnswer(q: string): LevelResult | { missing: string } {
  const name = q.trim().match(/^(\S+?)(?:님)?(?:의|\s)/)?.[1] ?? ''
  const target = HOLDERS.find(h => h.name === name || h.id.toLowerCase() === name.toLowerCase())
  if (!target) return { missing: name }
  const { from, to } = bandOf(target.years)
  const peers = HOLDERS.filter(h => h.years >= from && h.years < to + 1).map(h => h.level)
  const mean = avg(peers), sd = sdev(peers)
  return {
    skill: 'Java', target, holders: HOLDERS,
    band: { from, to, n: peers.length, mean, sd, median: med(peers), below: peers.filter(l => l < target.level).length + peers.filter(l => l === target.level).length / 2 },
    z: sd ? (target.level - mean) / sd : 0,
    overall: { n: HOLDERS.length, mean: avg(HOLDERS.map(h => h.level)) },
  }
}

/** 연차별 평균 곡선: 각 연차 ±2년 이웃의 평균 (이웃 3명 이상인 연차만) */
export function meanCurve(holders: Holder[]) {
  const max = Math.ceil(Math.max(...holders.map(h => h.years)))
  return Array.from({ length: max + 1 }, (_, x) => {
    const ls = holders.filter(h => Math.abs(h.years - x) <= 2).map(h => h.level)
    return ls.length >= 3 ? { x, y: avg(ls) } : null
  }).filter(p => p !== null)
}
