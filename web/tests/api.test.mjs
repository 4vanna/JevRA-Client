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
    const { pathname, searchParams } = new URL(url)
    const data = body ? JSON.parse(body) : undefined
    server.calls.push({ method, pathname, query: Object.fromEntries(searchParams), headers, data })
    await new Promise(resolve => setTimeout(resolve))
    if (server.down) throw new TypeError('fetch failed')
    if (pathname === '/api/v1/auth/login') {
      return data.password === 'right' ? json(200, server.issue()) : problem(401, '이메일 또는 비밀번호가 올바르지 않습니다.')
    }
    if (pathname === '/api/v1/auth/signup') {
      return data.email === 'pm@sk.com' ? problem(409, '이미 가입된 이메일입니다.') : json(201, { ...users.pm, id: 2, email: data.email })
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
    const routed = server.route?.({ method, pathname, query: Object.fromEntries(searchParams), data })
    if (routed) return routed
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
  const local = new Map()
  // 서버 모드에서도 임시 저장은 브라우저에 둔다. 지운 초안만 기록한다.
  const localCareer = { clearedDrafts: [], clearCareerDraft: userId => localCareer.clearedDrafts.push(userId) }
  const localStorage = { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value), removeItem: key => local.delete(key) }
  const cache = new Map([
    [path.resolve(root, 'config/api.ts'), { API_BASE_URL: 'http://api.test', USE_MOCK_AUTH: false }],
    [path.resolve(root, 'mock/career.ts'), localCareer],
    [path.resolve(root, 'mock/auth.ts'), {}],
    [path.resolve(root, 'mock/directory.ts'), {}],
    [path.resolve(root, 'mock/accounts.ts'), {}],
    [path.resolve(root, 'mock/standards.ts'), {}],
  ])
  const context = vm.createContext({ sessionStorage, localStorage, crypto, fetch: server.fetch, AbortSignal, URLSearchParams, structuredClone, console, Error, SyntaxError })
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
  return { auth: service('auth'), api: service('api'), users: service('users'), standards: service('standards'), career: service('career'),
    domain: name => load(path.resolve(root, `domain/${name}.ts`)), localCareer, store }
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
  assert.deepEqual({ ...user }, { id: 'V072', name: '홍길동', role: 'pm', team: null })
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

test('signup accepts only sk.com emails and sends the trimmed form without a token', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  for (const email of ['', 'a@gmail.com', 'a@sk.com.evil', 'a@xsk.com', '@sk.com']) assert.equal(auth.isCompanyEmail(email), false, email)
  assert.equal(auth.isCompanyEmail(' New@SK.com '), true)
  await auth.signup({ name: ' 새 사람 ', email: ' new@sk.com ', password: 'password1', role: 'EMPLOYEE' })
  assert.deepEqual(server.calls[0].data, { name: '새 사람', email: 'new@sk.com', password: 'password1', role: 'EMPLOYEE' })
  assert.equal(server.calls[0].headers.Authorization, undefined)
  assert.equal(store.size, 0)
  await assert.rejects(auth.signup({ name: 'a', email: 'pm@sk.com', password: 'password1', role: 'PM' }), { name: 'ApiError', status: 409 })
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

// HR 사용자 관리 (API-061~063) · 표준 목록 (API-009)
const adminUser = (userId, extra = {}) => ({
  userId, email: `u${userId}@sk.com`, name: `사용자${userId}`, role: 'EMPLOYEE', employeeId: `V${userId}`,
  team: { id: 'T001', name: '플랫폼팀' }, job: { id: 'J01', name: '개발' }, position: '팀원', createdAt: '2026-12-01T00:00:00Z', ...extra,
})

function pageOf(items, { page = '0', size = '20' }) {
  const start = Number(page) * Number(size)
  return json(200, { items: items.slice(start, start + Number(size)), page: Number(page), size: Number(size), totalElements: items.length })
}

test('the HR user list reads every page and keeps team and job IDs next to their names', async () => {
  const { server, users } = await loggedIn()
  const rows = Array.from({ length: 130 }, (_, i) => adminUser(i + 1))
  rows[0] = adminUser(1, { role: 'TEAM_LEAD', team: null, job: null, position: null, employeeId: null })
  server.route = ({ pathname, query }) => pathname === '/api/v1/admin/users' ? pageOf(rows, query) : undefined
  const list = await users.getUsers()
  assert.equal(list.length, 130)
  assert.deepEqual({ ...list[0] }, { id: '1', name: '사용자1', team: '', teamId: null, job: '', jobId: null, title: '', role: 'manager' })
  assert.deepEqual({ ...list[1] }, { id: '2', name: '사용자2', team: '플랫폼팀', teamId: 'T001', job: '개발', jobId: 'J01', title: '팀원', role: 'employee' })
  assert.deepEqual(server.calls.filter(call => call.pathname === '/api/v1/admin/users').map(call => call.query), [{ page: '0', size: '100' }, { page: '1', size: '100' }])
})

test('saving a user sends only the changed fields in server terms and does not reload the list; deleting sends DELETE', async () => {
  const { server, users } = await loggedIn()
  let rows = [adminUser(7)]
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/admin/users') return pageOf(rows, query)
    if (pathname === '/api/v1/admin/users/7' && method === 'PATCH') {
      rows = [adminUser(7, { role: data.role ?? 'EMPLOYEE', ...(data.teamId && { team: { id: data.teamId, name: '데이터팀' } }) })]
      return json(200, rows[0])
    }
    if (pathname === '/api/v1/admin/users/7' && method === 'DELETE') { rows = []; return new Response(null, { status: 204 }) }
  }
  const [before] = await users.getUsers()
  const reads = () => server.callsTo('/api/v1/admin/users')
  const readsBefore = reads()
  await users.updateUser(before, { ...before, role: 'manager' })
  assert.deepEqual(server.calls.at(-1).data, { role: 'TEAM_LEAD' })
  assert.equal(reads(), readsBefore)
  const [afterRole] = await users.getUsers()
  assert.equal(afterRole.role, 'manager')
  await users.updateUser(afterRole, { ...afterRole, team: '데이터팀', teamId: 'T002' })
  assert.deepEqual(server.calls.at(-1).data, { teamId: 'T002' })
  await users.updateUser(before, null)
  assert.equal(server.calls.at(-1).method, 'DELETE')
  assert.equal((await users.getUsers()).length, 0)
})

test('server error codes reach the screen with the server message', async () => {
  const { server, users } = await loggedIn()
  server.route = ({ method }) => method === 'DELETE' ? json(400, { status: 400, detail: '자기 자신은 삭제할 수 없습니다.', code: 'CANNOT_DELETE_SELF' }) : undefined
  await assert.rejects(users.updateUser({ id: '1', name: '나', team: '', teamId: null, job: '', jobId: null, title: '', role: 'hr' }, null),
    { name: 'ApiError', status: 400, code: 'CANNOT_DELETE_SELF', message: '자기 자신은 삭제할 수 없습니다.' })
})

test('team and job choices come from the standard list with their IDs', async () => {
  const { server, standards } = await loggedIn()
  server.route = ({ pathname, query }) => pathname === '/api/v1/standard-entities'
    ? pageOf([{ type: 'TEAM', standardId: 'T001', name: '플랫폼팀', attributes: {}, activeAliasCount: 0 }], query) : undefined
  assert.deepEqual([...await standards.getStandardOptions('team')].map(option => ({ ...option })), [{ id: 'T001', name: '플랫폼팀' }])
  assert.deepEqual(server.calls.at(-1).query, { type: 'TEAM', page: '0', size: '100' })
})

test('my team name comes with my account information', async () => {
  const server = fakeServer()
  server.user = { ...users.pm, team: { id: 'T001', name: '플랫폼팀' } }
  const { auth } = app(server)
  assert.equal((await auth.login('pm@sk.com', 'right')).team, '플랫폼팀')
  server.user = { ...users.pm, team: null }
  assert.equal((await auth.getMe()).team, null)
})

// 테스트 VM에서 만든 배열·객체를 비교할 수 있게 바꾼다.
const plain = value => JSON.parse(JSON.stringify(value))

// 서버 경력 제출 응답. 목록 항목에는 md 본문이 없고 상세·최신 md 조회에만 있다.
function submissionItem(id, status, overrides = {}) {
  return { submissionId: id, status, revisionReason: null, levelGrantReason: null, submittedAt: '2026-12-01T01:00:00Z',
    approvedAt: null, fileId: null, reflectionStatus: 'NOT_STARTED', ...overrides }
}
const projectEntries = name => ({ projects: [{ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: name } }] })

function careerServer(server, template, { submissions = [], latest = { source: 'NONE', markdown: null }, approved = null } = {}) {
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/profile-submissions/me') {
      return pageOf(submissions.filter(item => !query.status || item.status === query.status), query)
    }
    if (pathname === '/api/v1/profiles/me/latest-markdown') return json(200, { employeeId: 'V072', ...latest })
    if (pathname === '/api/v1/employees/V072/profile') return json(200, { employeeId: 'V072', markdown: approved })
    if (pathname.startsWith('/api/v1/profile-submissions/') && method === 'GET') {
      const item = submissions.find(row => row.submissionId === pathname.split('/').at(-1))
      return item ? json(200, { employeeId: 'V072', markdown: template(projectEntries('상세 프로젝트')), ...item })
        : json(404, { status: 404, detail: '경력 제출 건을 찾을 수 없습니다.', code: 'SUBMISSION_NOT_FOUND' })
    }
    if (pathname === '/api/v1/profile-submissions' && method === 'POST') return server.submit?.(data) ?? json(201, { submissionId: 'sub-new', status: 'SUBMITTED' })
  }
}

test('my career comes from the server: the open submission fills the form, the approved md is my registered career', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  const submissions = [
    submissionItem('sub-3', 'SUBMITTED', { submittedAt: '2026-12-05T01:00:00Z' }),
    submissionItem('sub-2', 'RESUBMITTED', { revisionReason: '기간 확인' }),
    submissionItem('sub-1', 'APPROVED_TO_HR', { approvedAt: '2026-11-20T01:00:00Z', fileId: 'file-1', reflectionStatus: 'COMPLETED' }),
    ...Array.from({ length: 120 }, (_, i) => submissionItem(`old-${i}`, 'APPROVED_TO_HR', { reflectionStatus: 'PROCESSING' })),
  ]
  careerServer(server, careerTemplate, {
    submissions,
    latest: { source: 'SUBMISSION', submissionId: 'sub-3', submissionStatus: 'SUBMITTED', markdown: careerTemplate(projectEntries('제출 중')) },
    approved: careerTemplate(projectEntries('승인됨')),
  })
  const record = await career.getCareer('V072')
  // 보완 요청 뒤 다시 내서 닫힌 건(RESUBMITTED)은 새 제출로 바뀌었으므로 보여 주지 않는다.
  assert.deepEqual(plain(record.submissions.slice(0, 2).map(item => [item.id, item.status, item.createdAt])),
    [['sub-3', 'pending', '2026-12-05T01:00:00Z'], ['sub-1', 'approved', '2026-12-01T01:00:00Z']])
  assert.equal(record.submissions.length, 122)
  assert.equal(record.submissions[0].entries.projects[0].values.프로젝트명, '제출 중')
  assert.equal(record.registered.projects[0].values.프로젝트명, '승인됨')
  const { isApplied, latestCareerEntries } = domain('career')
  assert.equal(isApplied(record.submissions[1]), true)
  assert.equal(isApplied(record.submissions[2]), false)
  assert.equal(latestCareerEntries(record).projects[0].values.프로젝트명, '제출 중')
  assert.deepEqual(server.calls.filter(call => call.pathname === '/api/v1/profile-submissions/me').map(call => call.query),
    [{ page: '0', size: '100' }, { page: '1', size: '100' }])
})

test('without an open submission the latest md is the approved one and is read only once', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { latest: { source: 'APPROVED', markdown: careerTemplate(projectEntries('승인됨')) } })
  const record = await career.getCareer('V072')
  assert.equal(record.registered.projects[0].values.프로젝트명, '승인됨')
  assert.equal(server.callsTo('/api/v1/employees/V072/profile'), 0)
  careerServer(server, careerTemplate)
  assert.deepEqual({ ...(await career.getCareer('V072')).registered }, {})
})

test('a submission detail shows the submitted md and how far it has been applied', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { submissions: [submissionItem('sub-1', 'REVISION_REQUESTED', { revisionReason: '기간 확인' })] })
  const view = await career.getSubmissionView('V072', 'sub-1')
  assert.equal(view.submission.status, 'revision')
  assert.equal(view.submission.revisionReason, '기간 확인')
  assert.equal(view.submission.entries.projects[0].values.프로젝트명, '상세 프로젝트')
  assert.equal(view.deletions.length, 0)
  assert.equal(await career.getSubmissionView('V072', 'missing'), null)
})

test('submitting sends the whole md; the server decides when it is blocked', async () => {
  const { server, career, domain, localCareer } = await loggedIn()
  const { careerTemplate, submissionMarkdown } = domain('careerTemplate')
  const { CareerSubmitError, SameCareerError } = domain('careerValidation')
  careerServer(server, careerTemplate, { submissions: [submissionItem('sub-1', 'REVISION_REQUESTED')] })
  const draft = { entries: projectEntries('새 프로젝트'), revisionId: 'sub-1' }
  await career.submitCareerTemplate('V072', draft)
  assert.deepEqual(server.calls.at(-1).data, { markdown: submissionMarkdown(projectEntries('새 프로젝트')) })
  assert.deepEqual(plain(localCareer.clearedDrafts), ['V072'])

  const reply = (status, code) => { server.submit = () => json(status, { status, detail: '서버 문구', code }) }
  reply(409, 'SUBMISSION_IDENTICAL_TO_APPROVED')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof SameCareerError)
  reply(409, 'SUBMISSION_ALREADY_PENDING')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof CareerSubmitError && /승인 대기/.test(error.message))
  reply(413, 'PAYLOAD_TOO_LARGE')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof CareerSubmitError && /1MB/.test(error.message))
  reply(500)
  await assert.rejects(career.submitCareerTemplate('V072', draft), { name: 'ApiError', status: 500 })
  assert.equal(localCareer.clearedDrafts.length, 1)
})

test('revision notices are the submissions the server still has as revision requested', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  const submissions = [submissionItem('sub-2', 'REVISION_REQUESTED', { revisionReason: '기간 확인' }), submissionItem('sub-1', 'APPROVED_TO_HR')]
  careerServer(server, careerTemplate, { submissions })
  const notices = await career.getRevisionNotices('V072')
  assert.deepEqual(plain(notices.map(item => [item.id, item.revisionReason])), [['sub-2', '기간 확인']])
  assert.deepEqual(server.calls.at(-1).query, { status: 'REVISION_REQUESTED', page: '0', size: '100' })
  assert.equal((await career.getRevisionNotices('V072')).length, 1)
  submissions[0] = submissionItem('sub-2', 'RESUBMITTED')
  assert.equal((await career.getRevisionNotices('V072')).length, 0)
})

test('an account without an employee link has no career instead of an error, and revision checks stop', async () => {
  const { server, career } = await loggedIn()
  server.route = ({ pathname }) => pathname.startsWith('/api/v1/profile')
    ? json(400, { status: 400, detail: '계정에 연결된 구성원 ID(employeeId)가 없습니다.', code: 'USER_EMPLOYEE_NOT_LINKED' }) : undefined
  const record = await career.getCareer('1')
  assert.equal(record.unlinked, true)
  assert.equal(record.submissions.length, 0)
  await assert.rejects(career.getRevisionNotices('1'), { name: 'CareerNotLinkedError' })
})

test('a submission the server accepted stays submitted even if the local draft cannot be cleared', async () => {
  const { server, career, domain, localCareer } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate)
  localCareer.clearCareerDraft = () => { throw new Error('Storage unavailable') }
  await career.submitCareerTemplate('V072', { entries: projectEntries('새 프로젝트') })
  assert.equal(server.callsTo('/api/v1/profile-submissions'), 1)
})

// 서버 팀장 검토 응답. 목록에는 md가 없고 상세에 제출 md와 승인된 md가 있다.
function leadItem(id, status, overrides = {}) {
  return { submissionId: id, employeeId: 'V010', employeeName: '민호도', teamName: '플랫폼팀', status, isNewProfile: false,
    submittedAt: '2026-12-05T01:00:00Z', reviewedAt: null, ...overrides }
}

function leadServer(server, template, items) {
  server.route = ({ method, pathname, query, data }) => {
    const base = '/api/v1/team-lead/profile-submissions'
    if (pathname === base) return pageOf(items.filter(item => !query.status || item.status === query.status), query)
    const [id, action] = pathname.slice(base.length + 1).split('/')
    const item = items.find(row => row.submissionId === id)
    if (!pathname.startsWith(base) || !item) return pathname.startsWith(base) ? json(404, { status: 404, detail: '없음', code: 'SUBMISSION_NOT_FOUND' }) : undefined
    if (method === 'GET') return json(200, { ...item, revisionReason: null, levelGrantReason: null,
      submittedMarkdown: template(projectEntries('제출 프로젝트')), approvedMarkdown: item.isNewProfile ? null : template(projectEntries('승인 프로젝트')), approvedFileId: null })
    if (item.status !== 'SUBMITTED') return json(409, { status: 409, detail: '검토 대기 상태만 처리할 수 있습니다.', code: 'SUBMISSION_INVALID_STATE' })
    if (server.lead) return server.lead(action, data)
    item.status = action === 'approve' ? 'APPROVED_TO_HR' : 'REVISION_REQUESTED'
    return json(action === 'approve' ? 202 : 200, { submissionId: id, status: item.status })
  }
}

test('the team lead queue lists waiting and revision-requested submissions of their team members', async () => {
  const { server, career } = await loggedIn()
  leadServer(server, () => '', [
    leadItem('sub-3', 'SUBMITTED', { submittedAt: '2026-12-06T01:00:00Z' }),
    leadItem('sub-2', 'REVISION_REQUESTED', { employeeId: 'V011', employeeName: '서지우', reviewedAt: '2026-12-04T01:00:00Z' }),
    leadItem('sub-1', 'RESUBMITTED'), leadItem('sub-0', 'APPROVED_TO_HR'),
  ])
  const queue = await career.getManagerQueue()
  assert.deepEqual(plain(queue.map(({ person, submission }) => [person.id, person.name, submission.id, submission.status, submission.revisionAt ?? null])), [
    ['V010', '민호도', 'sub-3', 'pending', null],
    ['V011', '서지우', 'sub-2', 'revision', '2026-12-04T01:00:00Z'],
  ])
  assert.deepEqual(plain(server.calls.filter(call => call.pathname === '/api/v1/team-lead/profile-submissions').map(call => call.query.status)), ['SUBMITTED', 'REVISION_REQUESTED'])
})

test('a chosen submission is compared with the approved md; a first submission has none', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  leadServer(server, careerTemplate, [leadItem('sub-1', 'SUBMITTED'), leadItem('sub-2', 'SUBMITTED', { isNewProfile: true })])
  const review = await career.getManagerReview('sub-1')
  assert.equal(review.person.name, '민호도')
  assert.equal(review.submission.entries.projects[0].values.프로젝트명, '제출 프로젝트')
  assert.match(review.approved, /승인 프로젝트/)
  const { submissionDiff } = domain('career')
  assert.equal(submissionDiff(review.submission, review.registered, review.approved).first, false)
  assert.equal((await career.getManagerReview('sub-2')).approved, null)
  assert.equal(await career.getManagerReview('missing'), null)
})

test('revision and HR send go to the server with their reasons; an already handled submission is reported as such', async () => {
  const { server, career, domain } = await loggedIn()
  const { CareerSubmitError } = domain('careerValidation')
  const items = [leadItem('sub-1', 'SUBMITTED'), leadItem('sub-2', 'SUBMITTED')]
  leadServer(server, () => '', items)
  assert.equal((await career.requestRevision('V010', 'sub-1', ' 기간 확인 ')).status, 'revision')
  assert.deepEqual(server.calls.at(-1).data, { reason: '기간 확인' })
  assert.equal((await career.sendToHr('V010', 'sub-2', ' 레벨 인정 ')).status, 'approved')
  assert.deepEqual(server.calls.at(-1).data, { levelGrantReason: '레벨 인정' })
  await assert.rejects(career.sendToHr('V010', 'sub-1', '사유'), { name: 'ReviewConflictError' })
  items.push(leadItem('sub-3', 'SUBMITTED'))
  server.lead = () => json(409, { status: 409, detail: '동일한 내용의 경력 파일이 이미 등록되어 있습니다.', code: 'CLIENT_DUPLICATE_FILE' })
  await assert.rejects(career.sendToHr('V010', 'sub-3', '사유'), error => error instanceof CareerSubmitError && /같은 내용/.test(error.message))
})
