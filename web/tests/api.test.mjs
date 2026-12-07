import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src/', import.meta.url))
const KEY = 'jevra.auth.refresh'
const users = { pm: { id: 1, email: 'pm@sk.com', name: '홍길동', role: 'PM', employeeId: 'V072' } }

const json = (status, body) => new Response(JSON.stringify(body), { status })
const problem = (status, detail) => json(status, { status, detail })

// 그래프·챗봇: 배포 서버 응답을 줄인 예시 (2026-12-07 확인)
const overview = { countsByType: { EMPLOYEE: 1, PROJECT: 2, SKILL: 1, CLIENT: 1 }, nodes: [
  { id: 'EMPLOYEE:V026', type: 'EMPLOYEE', label: 'V026', degree: 3, m: { level: null, career: 34.8 }, ssIds: ['SS01'], ssLevels: [3], ssYears: [5], pfIds: [], pfLevels: [],
    parts: [{ p: 'P0079', skillIds: ['S270'], start: '2023-01-07', end: '2023-11-12' }, { p: 'P0080', skillIds: [], start: '2025-01-01', end: null }] },
  { id: 'PROJECT:P0079', type: 'PROJECT', label: '물류 플랫폼 구축', degree: 2 },
  { id: 'PROJECT:P0080', type: 'PROJECT', label: '운영', degree: 1 },
  { id: 'SKILL:S270', type: 'SKILL', label: 'Linux', degree: 2 },
  { id: 'CLIENT:C07', type: 'CLIENT', label: 'SK스퀘어', degree: 0 },
] }
const standards = {
  CLIENT: [{ standardId: 'C07', name: 'SK스퀘어', attributes: { groupName: 'SK그룹', legalName: '에스케이스퀘어 주식회사', englishAbbreviation: 'SKSQ' } },
    { standardId: 'C02', name: 'SK텔레콤', attributes: { groupName: 'SK그룹' } }, { standardId: 'C50', name: '농심', attributes: { groupName: '농심그룹' } }],
  SKILL: [{ standardId: 'S270', name: 'Linux', attributes: { kind: '운영체제·인프라·가상화' } }],
  MEMBER_SKILL: [{ standardId: 'MS003', name: 'Java 개발', attributes: { category: '백엔드 개발_프로그래밍 언어' } }],
  SKILLSET: [{ standardId: 'SS01', name: 'Application PM', attributes: { jobId: 'J01' } }],
  JOB: [{ standardId: 'J01', name: 'Project Management', attributes: {} }],
  DOMAIN: [{ standardId: 'D05', name: '제조', attributes: {} }],
  PROJECT: [{ standardId: 'P0079', name: '물류 플랫폼 구축', attributes: { programKey: 'C07_PG01' } }, { standardId: 'P0080', name: '운영', attributes: { programKey: 'C99_PG01' } }],
}
const chatAnswer = { type: 'answer', status: 'OK', message: null,
  query: { intent: 'employee_search', filters: { skillIds: ['S001'], jobIds: ['J05'] }, target: {}, limit: 20 },
  resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', confidence: 1 }, { text: '개발자', field: 'jobIds', standardIds: ['J05'], status: 'linked', confidence: 1 }],
  results: [{ employeeId: 'V174', name: 'V174', careerYears: 39.6, availableFrom: null, jobIds: ['J05'], memberSkillIds: ['MS031'],
    projects: [{ projectId: 'P0487', name: '생산 이력 마이그레이션', start: '2025-07', end: '2025-10', roleIds: ['R07'], skillIds: ['S001'], clientIds: ['C28'], domainIds: ['D05'] }] }],
  graph: { nodes: [], edges: [] }, compare: null, distribution: null, names: { S001: 'Java', J05: '개발자', R07: '개발자', MS031: 'Java 숙련' } }
const chatReview = { type: 'answer', status: 'OK', query: { intent: 'project_review', filters: { clientIds: ['C18'] }, limit: 20 },
  resolved: [{ text: '한국철도공사', field: 'clientIds', standardIds: ['C18'], status: 'linked' }],
  results: [{ projectId: 'P0296', name: '온라인 업무 포털 구축', domainIds: ['D06'], requiredSkills: [{ skillId: 'S071', name: 'Spring Boot' }],
    participants: [{ employeeId: 'V013', name: 'V013', roleIds: [] }, { employeeId: 'V187', name: 'V187', roleIds: ['R01'] }] }],
  names: { C18: '한국철도공사', R01: 'PM' } }
const chatReplies = {
  review: chatReview,
  clarify: { type: 'clarify', about: 'purpose', question: '어떤 용도로 찾으세요?', options: [{ label: '투입 가능한 사람 찾기', intent: 'available_staff' }], resolved: [], pending: { filters: { jobIds: ['J05'] } } },
  notice: { type: 'notice', reason: 'OUT_OF_SCOPE', message: '인재·프로젝트 검색과 관련된 질문에만 답할 수 있어요.' },
  dist: { type: 'answer', status: 'OK', query: { intent: 'skill_distribution', filters: {}, limit: 20 }, resolved: [],
    distribution: { totalEmployees: 200, skills: [{ id: 'S003', name: 'JavaScript', count: 152 }] }, results: [] },
}

// 서버와 같은 규칙으로 토큰을 다루는 가짜 서버. 이미 쓴 Refresh 토큰이 다시 오면 모두 폐기한다.
function fakeServer() {
  const server = { calls: [], access: new Set(), refresh: new Set(), used: new Set(), user: users.pm, down: false, hold: null, count: 0 }
  server.issue = () => {
    const n = ++server.count
    server.access.add(`access-${n}`)
    server.refresh.add(`refresh-${n}`)
    return { accessToken: `access-${n}`, tokenType: 'Bearer', expiresIn: 1800, refreshToken: `refresh-${n}`, user: server.user }
  }
  server.fetch = async (url, { method, headers, body }) => {
    const { pathname: raw, searchParams } = new URL(url)
    const pathname = decodeURIComponent(raw)
    const data = body ? JSON.parse(body) : undefined
    server.calls.push({ method, pathname, query: Object.fromEntries(searchParams), headers, data })
    await new Promise(resolve => setTimeout(resolve))
    if (server.down) throw new TypeError('fetch failed')
    if (pathname === '/api/v1/auth/login') {
      return data.password === 'right' ? json(200, server.issue()) : problem(401, '이메일 또는 비밀번호가 올바르지 않습니다.')
    }
    if (pathname === '/api/v1/auth/refresh') {
      if (server.hold) await server.hold
      if (server.refreshStatus) return problem(server.refreshStatus, '서버 오류')
      if (!server.refresh.delete(data.refreshToken)) {
        if (server.used.has(data.refreshToken)) server.refresh.clear()
        return problem(401, '유효하지 않은 토큰입니다.')
      }
      server.used.add(data.refreshToken)
      return json(200, server.issue())
    }
    if (pathname === '/api/v1/auth/logout') {
      server.refresh.delete(data.refreshToken)
      return new Response(null, { status: 204 })
    }
    if (!server.access.has(headers.Authorization?.replace('Bearer ', ''))) return new Response('', { status: 401 })
    if (pathname === '/api/v1/forbidden') return new Response('', { status: 403 })
    if (pathname === '/api/v1/graph/overview') return json(200, overview)
    if (pathname === '/api/v1/standard-entities') {
      const items = standards[searchParams.get('type')] ?? []
      return json(200, { items: searchParams.get('page') === '0' ? items : [], page: 0, size: 100, totalElements: items.length })
    }
    if (pathname === '/api/v1/graph') return json(200, { truncated: true, nodes: [{ id: 'PROJECT:P0079', type: 'PROJECT', label: '물류 플랫폼 구축', properties: { domainIds: ['D05'] } }, { id: 'CLIENT:C07', type: 'CLIENT', label: 'SK스퀘어' }],
      edges: [{ id: 'x', type: 'FOR_CLIENT', source: 'PROJECT:P0079', target: 'CLIENT:C07' }] })
    if (pathname === '/api/v1/graph/nodes/PROJECT:P0079') return json(200, { id: 'PROJECT:P0079', neighborCounts: { EMPLOYEE: 55, PROJECT: 0, SKILL: 0, CLIENT: 1 }, properties: { domainIds: ['D05'] } })
    if (pathname === '/api/v1/graph/nodes/PROJECT:P0079/neighbors') return json(200, { nodes: [{ id: 'EMPLOYEE:V174', type: 'EMPLOYEE', label: 'V174' }],
      edges: [{ id: 'y', type: 'PARTICIPATED_IN', source: 'EMPLOYEE:V174', target: 'PROJECT:P0079' }], nextCursor: searchParams.get('cursor') ? null : 'c2' })
    if (pathname === '/api/v1/chat') {
      if (!data.conversationId) return problem(400, 'conversationId: must not be blank', 'CLIENT_VALIDATION_ERROR')
      return json(200, chatReplies[data.question] ?? chatAnswer)
    }
    return json(200, server.user)
  }
  server.callsTo = name => server.calls.filter(call => call.pathname === name).length
  return server
}

function app(server, store = new Map()) {
  const sessionStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  }
  const cache = new Map([
    [path.resolve(root, 'config/api.ts'), { API_BASE_URL: 'http://api.test', USE_MOCK_AUTH: false }],
    [path.resolve(root, 'mock/auth.ts'), {}],
    [path.resolve(root, 'mock/standards.ts'), {}],
  ])
  const context = vm.createContext({ sessionStorage, fetch: server.fetch, AbortSignal, URLSearchParams, crypto, console, Error, SyntaxError })
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    }).outputText
    vm.runInContext(`(function(exports, require) {\n${code}\n})`, context, { filename })(
      exports, specifier => load(path.resolve(path.dirname(filename), `${specifier}.ts`)))
    return exports
  }
  const service = name => load(path.resolve(root, `services/${name}.ts`))
  return { auth: service('auth'), api: service('api'), graph: service('graph'), chat: service('chat'), store }
}

async function loggedIn() {
  const server = fakeServer()
  const a = app(server)
  await a.auth.login('pm@sk.com', 'right')
  return { server, ...a }
}

test('login maps the server user and sends the bearer token afterwards', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  const user = await auth.login(' pm@sk.com ', 'right')
  assert.deepEqual({ ...user }, { id: 'V072', name: '홍길동', role: 'pm' })
  assert.deepEqual(server.calls[0].data, { email: 'pm@sk.com', password: 'right' })
  assert.equal(server.calls[0].headers.Authorization, undefined)
  assert.equal(store.get(KEY), 'refresh-1')
  await auth.getMe()
  assert.equal(server.calls.at(-1).headers.Authorization, 'Bearer access-1')
})

test('every server role has a screen role; accounts without an employee ID use the account number', async () => {
  for (const [role, expected] of [['HR', 'hr'], ['PM', 'pm'], ['TEAM_LEAD', 'manager'], ['EMPLOYEE', 'employee']]) {
    const server = fakeServer()
    server.user = { ...users.pm, role, employeeId: null }
    const user = await app(server).auth.login('a@sk.com', 'right')
    assert.equal(user.role, expected)
    assert.equal(user.id, '1')
  }
  const server = fakeServer()
  server.user = { ...users.pm, role: 'ADMIN' }
  const { auth, store } = app(server)
  await assert.rejects(auth.login('a@sk.com', 'right'), /Unknown role/)
  assert.equal(store.size, 0)
})

test('background graph: overview nodes without prefixes, links from participation, clients·groups·jobs from standards', async () => {
  const { graph } = await loggedIn()
  const std = await graph.loadGraph()
  const byId = Object.fromEntries(std.nodes.map((n, i) => [n.id, { ...n, i }]))
  assert.deepEqual(Object.keys(byId).sort(), ['C07', 'D05', 'J01', 'P0079', 'P0080', 'S270', 'V026'])   // 없는 고객사(C99)는 건너뜀, 도메인은 늘 표지로
  assert.equal(byId.D05.t, 'domain')
  assert.deepEqual([byId.V026.t, byId.P0079.t, byId.S270.t, byId.P0079.l, byId.S270.l], ['person', 'proj', 'tech', '물류 플랫폼 구축', 'Linux'])
  assert.deepEqual({ ...byId.V026.m }, { career: 34.8 })
  assert.deepEqual([...byId.V026.ss.SS01], [3, 5])
  assert.equal(byId.V026.s, 1)     // 끝나지 않은 프로젝트에 참여 중
  assert.equal(byId.P0080.s, 1)
  const pairs = []
  for (let k = 0; k < std.links.length; k += 3) pairs.push([std.nodes[std.links[k]].id, std.nodes[std.links[k + 1]].id].sort().join('-'))
  assert.deepEqual(pairs.sort(), ['C07-P0079', 'J01-V026', 'P0079-S270', 'P0079-V026', 'P0080-V026', 'S270-V026'])
  assert.deepEqual([...std.groups[0].labels], ['SK그룹'])   // 고객사가 1곳뿐인 그룹(농심그룹)은 묶음 노드 없음
  assert.equal(std.groups[1].labels.length, 10)              // 기술 분류는 고정 10개
  assert.deepEqual([byId.C07.t, byId.C07.l, byId.C07.g[0], [...byId.C07.a].join('/'), std.groups[1].labels[byId.S270.g[1]], byId.J01.l],
    ['client', 'SK스퀘어', 0, '에스케이스퀘어 주식회사/SKSQ', '클라우드·인프라', 'Project Management'])
})

test('node relations: counts and properties from the node, up to the limit of one kind across pages, local neighbours, tech categories', async () => {
  const { server, graph } = await loggedIn()
  assert.equal(graph.hasRelations('proj'), true)
  assert.equal(graph.hasRelations('job'), false)
  assert.deepEqual(Array.from(graph.RELATION_KINDS.person, k => k.name), ['참여 프로젝트', '보유 기술'])   // 함께 일한 사람은 없음
  const node = await graph.loadNode('P0079', 'proj')
  assert.deepEqual({ ...node.counts }, { EMPLOYEE: 55, PROJECT: 0, SKILL: 0, CLIENT: 1 })
  assert.deepEqual([...node.properties.domainIds], ['D05'])
  const people = graph.RELATION_KINDS.proj.find(k => k.nodeType === 'EMPLOYEE')
  const all = await graph.loadRelations('P0079', 'proj', people, 20)   // 두 쪽(c2 다음은 끝)을 이어 받음
  assert.deepEqual(Array.from(all.nodes, n => `${n.type}:${n.id}`), ['person:V174'])
  assert.deepEqual(server.calls.filter(c => c.pathname.endsWith('/neighbors')).map(c => c.query.cursor ?? '-'), ['-', 'c2'])
  assert.deepEqual({ ...server.calls.at(-1).query }, { limit: '10', cursor: 'c2', types: 'PARTICIPATED_IN' })
  const std = await graph.loadGraph()
  assert.deepEqual(Array.from(graph.localNeighbors(std, 'S270', 'proj').nodes, n => n.id), ['P0079'])
  assert.deepEqual(Array.from(graph.localNeighbors(std, 'P0079', 'tech').nodes, n => n.id), ['S270'])
  assert.deepEqual({ ...graph.clientsOfProjects(std).get('P0079') }, { id: 'C07', label: 'SK스퀘어' })   // 고객사 묶음
  assert.equal(graph.clientsOfProjects(std).has('P0080'), false)
  assert.equal((await graph.domainNames()).get('D05'), '제조')
  const cats = await graph.techCategories()
  assert.deepEqual([cats.get('S270'), cats.get('MS003')], ['클라우드·인프라', '프로그래밍 언어'])   // 두 분류 체계를 10개로 합침
})

test('chat sends the conversation and keeps its history; every reply kind maps to the screen', async () => {
  const { server, chat } = await loggedIn()
  const conv = chat.newConversation()
  const first = await chat.askChat('Java 개발자', [], conv)
  const sent = server.calls.at(-1).data
  assert.equal(sent.conversationId, conv.id)
  assert.match(conv.id, /^[A-Za-z0-9_-]{1,100}$/)
  assert.deepEqual([...sent.history], [])
  assert.equal(first.reply.type, 'query')
  assert.deepEqual([first.reply.results[0].employeeId, first.reply.results[0].sub], ['V174', '경력 39.6년'])
  assert.deepEqual(Array.from(first.reply.resolved, r => r.text), ['Java', '개발자'])
  assert.ok(first.graph.nodes.some(n => n.id === 'V174' && n.role === 'result'))
  assert.ok(first.graph.nodes.some(n => n.id === 'S001' && n.role === 'condition'))
  assert.ok(first.graph.edges.some(e => e.source === 'V174' && e.target === 'S001'))   // 근거 프로젝트에서 Java 사용

  const clarify = await chat.askChat('clarify', [], conv)
  assert.deepEqual([clarify.reply.type, clarify.reply.question, clarify.reply.options[0].label], ['clarify', '어떤 용도로 찾으세요?', '투입 가능한 사람 찾기'])
  assert.deepEqual(Array.from(server.calls.at(-1).data.history, t => t.role), ['user', 'assistant'])
  assert.equal(server.calls.at(-1).data.history[1].query.intent, 'employee_search')
  await chat.askChat('투입 가능한 사람 찾기', [], conv, { option: clarify.reply.options[0], pending: clarify.reply.pending })
  assert.deepEqual({ ...server.calls.at(-1).data.pending.filters }, { jobIds: ['J05'] })
  assert.equal(server.calls.at(-1).data.option.intent, 'available_staff')

  const notice = await chat.askChat('notice', [], conv)
  assert.deepEqual([notice.reply.type, notice.reply.reason, notice.graph.nodes.length], ['notice', 'OUT_OF_SCOPE', 0])
  const dist = await chat.askChat('dist', [], conv)
  assert.deepEqual([dist.reply.total, dist.reply.aggregates[0].items[0].label, dist.reply.aggregates[0].items[0].n], [200, 'JavaScript', 152])
  const review = await chat.askChat('review', [], conv)   // 프로젝트 점검: 참여자마다 그 프로젝트의 기술·역할
  assert.deepEqual(Array.from(review.reply.aggregates, a => a.kind), ['tech', 'role'])
  assert.deepEqual(Array.from(review.reply.aggregates[0].items, i => `${i.label}:${i.n}`), ['Spring Boot:2'])
  assert.equal(chat.newConversation().id === conv.id, false)
})

test('a wrong password shows the server message without refreshing', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  await assert.rejects(auth.login('pm@sk.com', 'wrong'), { name: 'ApiError', status: 401, message: '이메일 또는 비밀번호가 올바르지 않습니다.' })
  assert.equal(server.calls.length, 1)
  assert.equal(store.size, 0)
})

test('an expired access token is refreshed and the request is retried with the new tokens', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  assert.equal((await auth.getMe()).id, 'V072')
  assert.equal(store.get(KEY), 'refresh-2')
  server.access.clear()
  assert.equal((await auth.getMe()).id, 'V072')
  assert.equal(store.get(KEY), 'refresh-3')
})

test('simultaneous 401s refresh once and nobody is logged out', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  const results = await Promise.all(Array.from({ length: 5 }, () => auth.getMe()))
  assert.equal(results.length, 5)
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
  assert.equal(expired, 0)
  assert.equal(store.get(KEY), 'refresh-2')
})

test('a 401 that arrives after another refresh reuses the new token', async () => {
  const { server, auth } = await loggedIn()
  server.access.clear()
  const slow = auth.getMe()
  await auth.getMe()
  await slow
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
})

test('a rejected refresh ends the session once', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  server.refresh.clear()
  const results = await Promise.allSettled([auth.getMe(), auth.getMe(), auth.getMe()])
  assert.deepEqual(results.map(result => result.status), ['rejected', 'rejected', 'rejected'])
  assert.equal(expired, 1)
  assert.equal(store.size, 0)
  assert.equal(auth.hasSession(), false)
})

test('connection and server failures keep the session', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  server.refreshStatus = 503
  await assert.rejects(auth.getMe(), { name: 'ApiError', status: 503 })
  server.refreshStatus = undefined
  server.down = true
  await assert.rejects(auth.getMe(), { name: 'NetworkError' })
  assert.equal(expired, 0)
  assert.equal(store.get(KEY), 'refresh-1')
  server.down = false
  assert.equal((await auth.getMe()).id, 'V072')
})

test('a 403 without a body is reported and does not refresh', async () => {
  const { server, api } = await loggedIn()
  await assert.rejects(api.apiFetch('/api/v1/forbidden'), { name: 'ApiError', status: 403, message: '이 기능을 사용할 권한이 없습니다.' })
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 0)
})

test('a reload restores the session from the refresh token', async () => {
  const { server, store } = await loggedIn()
  const reloaded = app(server, store)
  assert.equal(reloaded.auth.hasSession(), true)
  // StrictMode처럼 두 번 확인해도 재발급은 한 번만 한다.
  const [first, second] = await Promise.all([reloaded.auth.getMe(), reloaded.auth.getMe()])
  assert.equal(first.id, second.id)
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
})

test('logout revokes the token on the server and always ends the local session', async () => {
  const { server, auth, store } = await loggedIn()
  await auth.logout()
  assert.equal(server.refresh.size, 0)
  assert.equal(store.size, 0)

  const offline = await loggedIn()
  offline.server.down = true
  await offline.auth.logout()
  assert.equal(offline.store.size, 0)
})

test('logout during a refresh revokes the new token and does not restore the session', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  let release
  server.hold = new Promise(resolve => { release = resolve })
  const pending = auth.getMe().catch(() => {})
  await new Promise(resolve => setTimeout(resolve, 20))
  const leaving = auth.logout()
  release()
  await Promise.all([pending, leaving])
  assert.equal(server.refresh.size, 0)
  assert.equal(store.size, 0)
  assert.equal(auth.hasSession(), false)
})

test('a request from the previous login never uses the next login', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  const stale = assert.rejects(auth.getMe(), { status: 401 })
  await auth.logout()
  await auth.login('pm@sk.com', 'right')
  await stale
  assert.equal(auth.hasSession(), true)
  assert.equal((await auth.getMe()).id, 'V072')
  assert.ok(server.refresh.has(store.get(KEY)))
})
