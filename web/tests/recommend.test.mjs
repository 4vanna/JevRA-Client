import test from 'node:test'
import assert from 'node:assert/strict'
import { recommend, zScore } from '../src/pages/hr/skillLevelData.ts'

// local: 추천 1명 = 후보 중 전체 평균 대비 가장 위 (지표별 z 합). 점수 없는 후보는 제외, 동점이면 검색 순서
test('recommend picks the candidate furthest above the population mean', () => {
  const scores = { A: { perf: 2, rel: 2 }, B: { perf: 6, rel: 3 }, C: { perf: 4, rel: 7 }, D: { perf: 1, rel: 1 }, E: { perf: 8 } }
  assert.equal(zScore(5, [3, 5, 7]), 0)
  assert.equal(recommend(['A', 'B', 'C'], scores, ['perf', 'rel']), 'C')   // z 합: C > B
  assert.equal(recommend(['A', 'E'], scores, ['perf', 'rel']), 'A')        // E 는 rel 없음 → 제외
  assert.equal(recommend(['X'], scores, ['perf', 'rel']), null)
  assert.equal(recommend(['B', 'B2'], { ...scores, B2: { perf: 6, rel: 3 } }, ['perf', 'rel']), 'B')  // 동점 → 앞
})

// local: 질문 기준 스킬셋 → 그 스킬셋 중 가장 높은 수준·그 경력. 없는 사람은 level·years 빠짐, 기준이 없으면 주력 값 그대로
test('metricsFor uses the best focus skillset and drops people without it', async () => {
  const { metricsFor } = await import('../src/pages/hr/skillLevelData.ts')
  const people = [
    { id: 'A', m: { level: 1, years: 30, skill: 2 }, ss: { SS13: [5, 13], SS10: [2, 7], SS05: [1, 30] } },
    { id: 'B', m: { level: 4, years: 20, skill: 3 }, ss: { SS07: [4, 20] } },
    { id: 'C' },
  ]
  const r = metricsFor(people, { skillsetIds: ['SS13', 'SS10'] })
  assert.deepEqual(r.A, { skill: 2, level: 5, years: 13 })
  assert.deepEqual(r.B, { skill: 3 })
  assert.equal(r.C, undefined)
  assert.deepEqual(metricsFor(people, null).B, people[1].m)
})

// local: 기술 기준 = 그 기술을 쓴 프로젝트 이력. 겹치는 기간은 한 번, 진행 중은 오늘까지, 숙련도는 적은 사람만
test('techMetrics merges overlapping project periods for the asked skill', async () => {
  const { techMetrics } = await import('../src/pages/hr/skillLevelData.ts')
  const p = { id: 'A', pf: { MS132: 3 }, pj: [
    { p: 'P1', s: ['S001'], a: '2020-01-01', b: '2021-01-01' },
    { p: 'P2', s: ['S001', 'S002'], a: '2020-07-01', b: '2021-07-01' },   // P1 과 반년 겹침 → 합쳐 1.5년
    { p: 'P3', s: ['S002'], a: '2010-01-01', b: '2015-01-01' },           // 다른 기술
    { p: 'P4', s: ['S001'], a: '2025-01-01', b: null },                   // 진행 중 → 오늘(2026-01-01)까지 1년
  ] }
  assert.deepEqual(techMetrics(p, ['S001'], ['MS132'], '2026-01-01'), { techYears: 2.5, techProjects: 3, techProf: 3 })
  assert.deepEqual(techMetrics(p, ['S999'], [], '2026-01-01'), {})
  assert.equal(techMetrics(p, ['S001'], ['MS160'], '2026-01-01').techProf, undefined)
})
