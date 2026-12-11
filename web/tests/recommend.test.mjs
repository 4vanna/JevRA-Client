import test from 'node:test'
import assert from 'node:assert/strict'

// 이슈 #120 1번: 비교군이 모두 같은 레벨(표준편차 0)이면 대상자가 낮거나 높을 때 평균 수준이 아니라 낮음·높음으로 판정
test('levelResult classifies lower/higher targets when all peers share the same level', async () => {
  const { levelResult } = await import('../src/pages/hr/skillLevelData.ts')
  const ss = { id: 'SS10', name: 'Software Architect', job: 'Architect' }
  const peers = [
    { id: 'P1', years: 5, level: 3, grade: 'Pro' },
    { id: 'P2', years: 6, level: 3, grade: 'Pro' },
    { id: 'P3', years: 7, level: 3, grade: 'Pro' },
  ]
  const low = levelResult(ss, { id: 'T1', years: 6, level: 1, grade: 'Pro' }, peers)
  assert.equal(low.band.sd, 0)
  assert.equal(low.z, null)
  assert.equal(low.tone, 'low')

  const high = levelResult(ss, { id: 'T2', years: 6, level: 5, grade: 'Pro' }, peers)
  assert.equal(high.z, null)
  assert.equal(high.tone, 'high')

  const mid = levelResult(ss, { id: 'T3', years: 6, level: 3, grade: 'Pro' }, peers)
  assert.equal(mid.z, null)
  assert.equal(mid.tone, 'mid')
})

test('the Korea date changes at Korea midnight', async t => {
  const { koreaToday } = await import('../src/domain/koreaDate.ts')
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T14:59:59.999Z') })
  assert.equal(koreaToday(), '2026-12-31')
  t.mock.timers.setTime(Date.parse('2026-12-31T15:00:00.000Z'))
  assert.equal(koreaToday(), '2027-01-01')
})

test('levelResult judges against the server average shown when no peers share the experience band', async () => {
  const { levelResult } = await import('../src/pages/hr/skillLevelData.ts')
  const ss = { id: 'SS10', name: 'Software Architect', job: 'Architect' }
  const others = [
    { id: 'P1', years: 1, level: 1 },
    { id: 'P2', years: 2, level: 2 },
    { id: 'P3', years: 3, level: 3 },
  ]
  const r = levelResult(ss, { id: 'T1', years: 20, level: 3 }, others, 'SKILLSET', { level: 4, years: null })
  assert.equal(r.band.n, 0)
  assert.equal(r.overall.mean, 4)
  assert.equal(r.tone, 'low')
})
