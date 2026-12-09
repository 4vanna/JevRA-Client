import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

// 그래프 iframe 과 같은 스크립트(graph-data.js → api.js)를 그대로 읽어 챗봇 목업 API(JEV-141)를 확인
const dir = new URL('../public/graph/', import.meta.url)
const ctx = vm.createContext({})
ctx.window = ctx
for (const f of ['graph-data.js', 'api.js']) vm.runInContext(fs.readFileSync(new URL(f, dir), 'utf8'), ctx)
const api = ctx.JevApi.build(ctx.STD)
const ask = (question, extra) => JSON.parse(JSON.stringify(api.chat({ question, ...extra })))  // vm 밖 배열로
const role = (r, k) => r.graph.nodes.filter(n => n.role === k)

test('조건 낱말은 모두 조건 노드가 되고, 결과 사람은 모든 조건과 선으로 이어짐', () => {
  const r = ask('Java 쓰는 PL')
  assert.deepEqual(r.query.where, { skillIds: ['S001'], roleIds: ['role:PL'] })
  assert.deepEqual(role(r, 'condition').map(n => n.id), ['S001', 'role:PL'])
  for (const p of role(r, 'result'))
    assert.deepEqual(r.graph.edges.filter(e => e.source === p.id).map(e => e.target).sort(), ['S001', 'role:PL'].sort(), p.id)
})

test('사람은 조건에 맞는 인원이 많아도 최대 10명', () => {
  for (const q of ['Java 쓰는 PL', '한국철도공사 프로젝트 해 본 사람', '3월에 투입 가능한 사람', '자바 개발자']) {
    const r = ask(q)
    assert.ok(r.total > 10, q)
    assert.equal(r.results.length, 10, q)
    assert.equal(role(r, 'result').length, 10, q)
  }
})

test('일반어("기술", "도메인", "역할")는 펼칠 정보, 이름 뒤에 붙으면 이름의 일부', () => {
  const r = ask('한국철도공사 프로젝트에 참여한 사람의 다른 도메인 경험을 알려줘')
  assert.deepEqual(r.query.where, { clientIds: ['C18'] })
  assert.deepEqual(r.query.expand, ['domain'])
  assert.ok(role(r, 'expand').every(n => n.type === 'domain'))
  assert.deepEqual(ask('금융 도메인 인력 기술 구성').query.where, { domainIds: ['D07', 'D08'] })
  assert.deepEqual(ask('P001이 참여한 프로젝트와 담당한 역할을 알려줘').query.expand, ['proj', 'role'])
})

test('목적에 따라 보여주는 방식: 집계는 차트, 성장 점검은 비교 자료', () => {
  const agg = ask('금융 도메인 인력 기술 구성')
  assert.equal(agg.query.view, 'aggregate')
  assert.equal(agg.graph.nodes.length, 0)
  assert.ok(agg.aggregates[0].items.length > 0 && agg.aggregates[0].items.every(x => x.pct > 0 && x.pct <= 1))
  const cmp = ask('V001 경력 정체인가')
  assert.equal(cmp.query.view, 'compare')
  assert.equal(cmp.compare.target.id, 'P001')
})

test('투입 가능: 시점 없으면 되묻고, 고른 보기는 다시 해석하지 않고 바로 검색', () => {
  const c = ask('다음주에 투입 가능한 사람')
  assert.equal(c.type, 'clarify')
  assert.equal(c.about, 'time')
  const r = ask(c.options[1].label, { option: c.options[1], pending: c.pending })
  assert.equal(r.type, 'query')
  assert.deepEqual(r.query.where.availability, { from: '2026-10', to: '2026-10' })
  for (const p of r.results)
    assert.ok(!ctx.STD.member[p.employeeId].hist.some(h => h[2] <= '2026-10-31' && '2026-10-01' <= h[3]), p.employeeId)
})

test('집계 막대를 고르면 같은 조건 + 그 기술로 사람 그래프', () => {
  const agg = ask('금융 도메인 인력 기술 구성'), item = agg.aggregates[0].items[0]
  const r = ask(item.label, { option: { label: item.label, searchType: 'employee_search', view: 'graph', expand: [], where: { skillIds: [item.id] } }, pending: agg.query })
  assert.deepEqual(r.query.where, { domainIds: ['D07', 'D08'], skillIds: [item.id] })
  assert.ok(role(r, 'result').length > 0)
})

test('범위 밖·못 찾음은 안내', () => {
  assert.equal(ask('자바 개발자 연봉 얼마야?').reason, 'OUT_OF_SCOPE')
  assert.equal(ask('a').reason, 'INVALID_INPUT')
})

test('사용자 더블 클릭(드릴) 질문은 프로젝트·기술·역할을 펼쳐 노드가 고립되지 않는다', () => {
  const r = ask('P001 참여 프로젝트와 보유 기술, 역할 이력 보여줘')
  assert.equal(r.type, 'query')
  assert.equal(r.query.searchType, 'employee_detail')
  assert.deepEqual([...r.query.expand].sort(), ['proj', 'role', 'tech'])
  assert.ok(r.graph.edges.some(e => e.source === 'P001'))
})
