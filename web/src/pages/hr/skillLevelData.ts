/* 직무별 경력에 따른 스킬셋 수준 비교 (발표 시연용 목업): 질문 내용과 상관없이 김도윤 · Software Architect 결과를 보여줌
   모집단: 그래프 데이터(public/graph/graph-data.js) 구성원 중 SS10 Software Architect 직무 이력 43건 + 김도윤
   ponytail: 실제로는 (구성원, 스킬셋) 해석 + 스킬셋별 (직무별 경력, 스킬셋 수준) 조회 API 로 LEVEL 교체 */

export const LEVEL_Q = '김도윤의 현재 Software Architect 스킬셋 수준이 평균에 비해 어때?'

export type Holder = { id: string; name?: string; years: number; level: number; grade: string }

// [사번, 직무별 경력(년), 스킬셋 수준, 직무등급]
const ROWS: [string, number, number, string][] = [
  ['P001', 23.1, 4, 'Pro'], ['P002', 19.4, 4, 'Pro'], ['P004', 3, 2, 'Pro'], ['P007', 9.5, 2, 'Specialist'], ['P012', 3.8, 3, 'Pro'],
  ['P016', 2.6, 3, 'Pro'], ['P019', 9.2, 3, 'Pro'], ['P020', 3.2, 3, 'Associate'], ['P021', 9, 3, 'Specialist'], ['P037', 4.8, 3, 'Associate'],
  ['P039', 6.8, 1, 'Pro'], ['P041', 10.6, 2, 'Pro'], ['P050', 3.1, 2, 'Pro'], ['P053', 8.3, 1, 'Pro'], ['P056', 6.3, 3, 'Specialist'],
  ['P059', 4.7, 3, 'Associate'], ['P060', 6.5, 3, 'Specialist'], ['P065', 20.9, 3, 'Expert'], ['P066', 6.1, 2, 'Specialist'], ['P071', 9.3, 3, 'Pro'],
  ['P084', 12.7, 1, 'Pro'], ['P087', 4.6, 3, 'Associate'], ['P092', 18.8, 3, 'Expert'], ['P095', 8.1, 3, 'Pro'], ['P098', 2.8, 3, 'Pro'],
  ['P116', 14.2, 3, 'Pro'], ['P118', 8.3, 3, 'Specialist'], ['P119', 4.3, 2, 'Associate'], ['P123', 6.4, 2, 'Expert'], ['P127', 10.8, 3, 'Specialist'],
  ['P137', 6.1, 2, 'Pro'], ['P138', 2.8, 3, 'Associate'], ['P140', 6, 3, 'Pro'], ['P143', 13, 2, 'Expert'], ['P146', 6.8, 1, 'Pro'],
  ['P154', 16.6, 3, 'Pro'], ['P160', 15.7, 2, 'Pro'], ['P170', 3.4, 2, 'Pro'], ['P172', 16.4, 3, 'Specialist'], ['P178', 3.9, 2, 'Pro'],
  ['P179', 9.3, 2, 'Specialist'], ['P187', 5.5, 2, 'Pro'], ['P194', 1.8, 1, 'Pro'],
]
// 추천 시나리오의 김도윤과 같은 값: Architect · Expert · Software Architect Lv.2 · 직무별 경력 12년 0개월
const target: Holder = { id: 'P60', name: '김도윤', years: 12, level: 2, grade: 'Expert' }
const holders: Holder[] = [...ROWS.map(([id, years, level, grade]) => ({ id, years, level, grade })), target]

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/** 비교 결과: 직무별 경력 ±2년 구성원과 같은 직무등급 구성원의 스킬셋 수준 평균. 성장 점검(그래프 데이터)도 같은 계산을 씀 */
export function levelResult(skillset: { id: string; name: string; job: string }, target: Holder, holders: Holder[]) {
  const from = Math.floor(target.years) - 2, to = Math.floor(target.years) + 2  // 비교 연차대: 직무별 경력 ±2년
  const peers = holders.filter(h => h.years >= from && h.years < to + 1).map(h => h.level)
  const mean = avg(peers), sd = Math.sqrt(avg(peers.map(l => (l - mean) ** 2)))
  const sorted = [...peers].sort((a, b) => a - b), k = sorted.length >> 1
  const same = holders.filter(h => h.grade === target.grade).map(h => h.level)
  return {
    skillset, target, holders,
    band: { from, to, n: peers.length, mean, sd, median: sorted.length % 2 ? sorted[k] : (sorted[k - 1] + sorted[k]) / 2,
      below: peers.filter(l => l < target.level).length + peers.filter(l => l === target.level).length / 2 },
    z: sd ? (target.level - mean) / sd : 0, overall: { n: holders.length, mean: avg(holders.map(h => h.level)) },
    grade: { n: same.length, mean: avg(same) },
  }
}
export const LEVEL = levelResult({ id: 'SS10', name: 'Software Architect', job: 'Architect' }, target, holders)
export type LevelResult = typeof LEVEL

/** 연차별 평균 곡선: 각 연차 ±2년 이웃의 평균 (이웃 3명 이상인 연차만) */
export function meanCurve(hs: Holder[]) {
  const max = Math.ceil(Math.max(...hs.map(h => h.years)))
  return Array.from({ length: max + 1 }, (_, x) => {
    const ls = hs.filter(h => Math.abs(h.years - x) <= 2).map(h => h.level)
    return ls.length >= 3 ? { x, y: avg(ls) } : null
  }).filter(p => p !== null)
}
