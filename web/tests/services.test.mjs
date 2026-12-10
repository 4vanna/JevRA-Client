import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src/', import.meta.url))

// Run the real local adapters/services with isolated browser storage. No server or test package is required.
function app() {
  const store = new Map()
  let failWrites = false
  const localStorage = {
    get length() { return store.size },
    key: index => [...store.keys()][index] ?? null,
    getItem: key => store.get(key) ?? null,
    setItem(key, value) {
      if (failWrites) throw new Error('Storage unavailable')
      store.set(key, value)
    },
    removeItem: key => store.delete(key),
  }
  // 서버 주소 설정은 import.meta를 읽어 여기서 불러올 수 없다. 이 파일은 서버 없는 목업 모드만 확인한다.
  const cache = new Map([[path.resolve(root, 'config/api.ts'), { API_BASE_URL: 'http://api.test', USE_MOCK_AUTH: true }]])
  const context = vm.createContext({ localStorage, structuredClone, crypto, console, URLSearchParams })
  function load(relative) {
    const filename = path.resolve(root, relative)
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    if (filename.endsWith('.json')) {
      const json = JSON.parse(fs.readFileSync(filename, 'utf8'))
      cache.set(filename, json)
      return json
    }
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    }).outputText
    const require = specifier => {
      const base = path.resolve(path.dirname(filename), specifier)
      const target = [base, `${base}.ts`, `${base}/index.ts`].find(file => fs.existsSync(file) && fs.statSync(file).isFile())
      if (!target) throw new Error(`Cannot resolve ${specifier} from ${filename}`)
      return load(target)
    }
    vm.runInContext(`(function(exports, require) {\n${code}\n})`, context, { filename })(exports, require)
    return exports
  }
  const services = Object.fromEntries(['users', 'career', 'standards', 'reviews', 'files']
    .map(name => [name, load(`services/${name}.ts`)]))
  // 로그인 정책은 서버 없이 쓰는 테스트 로그인으로 확인한다. 서버 로그인은 api.test.mjs에서 확인한다.
  return { ...services, auth: load('mock/auth.ts'), load, store, failWrites: () => { failWrites = true } }
}

const project = { projects: [{ id: 'entry', values: { 종료일: '2027-12-31', 프로젝트명: '테스트 프로젝트', 고객사: 'TEST', '수행 역할': '개발' } }] }

test('empty datasets stay empty, login remains available, reads return independent values', async () => {
  const a = app()
  assert.equal((await a.users.getUsers()).length, 0)
  assert.equal((await a.files.getFiles()).length, 0)
  assert.equal(await a.files.getMemberResult('missing'), null)
  assert.equal(await a.reviews.getReview('missing'), null)
  assert.equal((await a.reviews.getReviews()).length, 0)
  assert.equal((await a.auth.login(' PM ', 'anything')).role, 'pm')
  assert.equal(await a.auth.login('unknown', 'anything'), null)
  const users = [{ id: 'u1', name: '테스트', team: '팀', job: '직무', title: '팀원', pm: false }]
  a.store.set('jevra.hr.directory', JSON.stringify(users))
  const first = await a.users.getUsers()
  first[0].name = 'changed in view'
  assert.equal((await a.users.getUsers())[0].name, '테스트')
  await a.users.updateUser((await a.users.getUsers())[0], { ...(await a.users.getUsers())[0], role: 'pm' })
  assert.equal((await a.users.getUsers())[0].role, 'pm')
  await a.users.updateUser((await a.users.getUsers())[0], null)
  assert.equal((await a.users.getUsers()).length, 0)
})

test('legacy PM permissions migrate to roles without losing user fields; explicit roles take priority', async () => {
  const a = app()
  const base = { name: '호환성 테스트', team: '기존 팀', job: '개발', title: '팀원' }
  a.store.set('jevra.hr.directory', JSON.stringify([
    { ...base, id: 'V015', pm: false },
    { ...base, id: 'V023', pm: true },
    { ...base, id: 'other', pm: true, role: 'manager' },
  ]))
  const users = await a.users.getUsers()
  assert.deepEqual(users.map(row => row.role), ['employee', 'pm', 'manager'])
  for (const role of ['employee', 'manager', 'pm', 'hr']) {
    await a.users.updateUser(users[0], { ...users[0], role })
    const saved = (await a.users.getUsers())[0]
    assert.equal(saved.role, role)
    for (const [field, value] of Object.entries(base)) assert.equal(saved[field], value)
    assert.equal((await a.auth.login('employee', 'anything')).role, role)
  }
  const persisted = JSON.parse(a.store.get('jevra.hr.directory'))
  assert.equal(persisted.some(row => Object.hasOwn(row, 'pm')), false)
  assert.equal(persisted[1].role, 'pm')
  assert.equal(persisted[2].role, 'manager')
  await a.users.updateUser((await a.users.getUsers())[0], { ...(await a.users.getUsers())[0], team: '새 팀', job: '새 직무', title: '팀장' })
  assert.equal((await a.users.getUsers())[0].role, 'hr')
  assert.equal((await a.users.getUsers())[0].team, '새 팀')
})

test('directory roles apply on next login without mutating an existing session or unlinked test accounts', async () => {
  const a = app()
  const row = { id: 'V023', name: '권한 테스트', team: '팀', job: '직무', title: '팀원', role: 'pm' }
  a.store.set('jevra.hr.directory', JSON.stringify([row]))
  const session = await a.auth.login('pm', 'anything')
  await a.users.updateUser(row, { ...row, role: 'manager' })
  assert.equal(session.role, 'pm')
  assert.equal((await a.auth.login('pm', 'anything')).role, 'manager')
  assert.equal((await a.auth.login('hr', 'anything')).role, 'hr')
  assert.equal((await a.auth.login('manager', 'anything')).role, 'manager')
  // 기존 목업 정책: 사용자 목록이 있으면 연결 행이 삭제된 PM/구성원 계정은 로그인 불가.
  a.store.set('jevra.hr.directory', JSON.stringify([{ ...row, id: 'other' }]))
  assert.equal(await a.auth.login('pm', 'anything'), null)
})

test('invalid roles and failed directory writes preserve the last saved user', async () => {
  const a = app()
  const row = { id: 'V015', name: '오류 테스트', team: '팀', job: '직무', title: '팀원', role: 'employee' }
  const saved = JSON.stringify([row])
  a.store.set('jevra.hr.directory', saved)
  await assert.rejects(a.users.updateUser(row, { ...row, role: 'admin' }), /Invalid user role/)
  await assert.rejects(a.users.updateUser({ ...row, id: 'missing' }, row), /Missing user/)
  assert.equal(a.store.get('jevra.hr.directory'), saved)
  a.failWrites()
  await assert.rejects(a.users.updateUser(row, { ...row, role: 'hr' }), /Storage unavailable/)
  await assert.rejects(a.users.updateUser(row, null), /Storage unavailable/)
  assert.equal((await a.users.getUsers())[0].role, 'employee')
  assert.equal(a.store.get('jevra.hr.directory'), saved)
  a.store.set('jevra.hr.directory', JSON.stringify([{ ...row, role: 'admin', pm: true }]))
  await assert.rejects(a.users.getUsers(), /Invalid user role/)
})

test('submit, revision, approval and application preserve the same submission and its normalized content', async () => {
  const a = app()
  await a.career.submitDirectCareer('employee', project)
  let item = (await a.career.getCareer('employee')).submissions[0]
  const id = item.id
  assert.equal(item.status, 'pending')
  assert.equal((await a.career.getManagerQueue()).length, 1)
  assert.equal((await a.career.getAppliedCandidates()).length, 0)
  await assert.rejects(a.career.requestRevision('employee', id, '  '), /보완 요청 사유/)
  await assert.rejects(a.career.sendToHr('employee', id, ''), /레벨 부여 사유/)
  await a.career.requestRevision('employee', id, '보완 필요')
  await assert.rejects(a.career.sendToHr('employee', id, '사유'), /transition/)
  await a.career.submitDirectCareer('employee', project, id)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 1)
  item = await a.career.sendToHr('employee', id, '레벨 인정')
  assert.equal(item.status, 'approved')
  assert.equal(item.normalized.projects[0].values.프로젝트명, '테스트 프로젝트')
  assert.equal((await a.career.getAppliedCandidates())[0].project, '테스트 프로젝트')
  item.normalized.projects[0].values.프로젝트명 = 'view edit'
  assert.equal((await a.career.getSubmission('employee', id)).normalized.projects[0].values.프로젝트명, '테스트 프로젝트')
})

test('standard registration and file submission survive subsequent reads', async () => {
  const a = app()
  const id = await a.standards.createStandard('company', ['테스트 회사', '테스트 법인', 'TEST', ''])
  assert.equal((await a.standards.getStandards('company'))[0][0], id)
  await assert.rejects(a.standards.createStandard('company', ['테스트 회사', '테스트 법인', '', '']))
  await a.career.submitFileCareer('employee', { name: 'test.md', size: 123 })
  assert.equal((await a.career.getCareer('employee')).submissions[0].name, 'test.md')
})

test('service failures reject and do not report successful writes', async () => {
  const a = app()
  a.failWrites()
  await assert.rejects(a.career.submitDirectCareer('employee', project), /Storage unavailable/)
  await assert.rejects(a.standards.createStandard('company', ['테스트 회사', '법인', '', '']), /Storage unavailable/)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 0)
  await assert.rejects(a.reviews.submitReview('missing', { decision: 'link', standardId: 'S1', note: '', actor: 'hr' }), /Missing review/)
})

test('superseded or unmounted query tasks cannot overwrite the current result; errors are observable', async () => {
  const { startQuery } = app().load('hooks/queryTask.ts')
  let resolveOld
  let resolveNew
  const old = new Promise(resolve => { resolveOld = resolve })
  const next = new Promise(resolve => { resolveNew = resolve })
  const results = []
  const cancelOld = startQuery(() => old, value => results.push(value))
  cancelOld()
  const cancelNew = startQuery(() => next, value => results.push(value))
  resolveNew('current')
  resolveOld('stale')
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(results.length, 1)
  assert.equal(results[0].data, 'current')
  cancelNew()
  startQuery(() => { throw new Error('query failed') }, value => results.push(value))
  await new Promise(resolve => setImmediate(resolve))
  assert.match(results[1].error.message, /query failed/)
})

test('screens and context do not depend on local storage adapters', () => {
  function inspect(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name)
      if (entry.isDirectory()) inspect(file)
      else if (/\.tsx?$/.test(file)) {
        const source = fs.readFileSync(file, 'utf8')
        assert.doesNotMatch(source, /from\s+['"][^'"]*\/mock(?:\/|['"])/, file)
        assert.doesNotMatch(source, /\blocalStorage\b/, file)
      }
    }
  }
  for (const directory of ['pages', 'components', 'contexts']) inspect(path.join(root, directory))
})

// Review fixtures live only in this isolated test VM, never in product data.
function seedReview(a, overrides = {}) {
  const item = {
    id: 'review-test', entityType: 'company', originalText: '검증용 표기', standardCandidate: '검증 표준 A',
    confidence: .54, status: 'pending', standardId: 'A', reviewReason: 'undecidable', correctedStandardId: null,
    occurrenceCount: 3, memberIds: ['test-member'],
    sources: [1, 2, 3].map(line => ({ fileId: `test-file-${line}`, line, rowId: `row-${line}`, decisionId: `decision-${line}` })),
    createdAt: '2026-11-01T00:00:00Z', reviewedAt: null, ...overrides,
  }
  const detail = { ...structuredClone(item), candidates: [{ standardId: 'A', name: '검증 표준 A', score: .54, attrs: {} }, { standardId: 'B', name: '검증 표준 B', score: .31, attrs: {} }],
    reason: '검증 근거', context: { fileId: 'test-file-1', fileName: 'test.md', previousRow: null, row: { rowId: 'row-1', line: 1, cells: { 고객사: '검증용 원문' } }, nextRow: null }, history: [],
  }
  const mock = a.load('mock/index.ts')
  mock.mockReviewItems.push(item)
  mock.mockReviewDetails[item.id] = detail
  return { item, detail }
}
const reviewInput = (standardId, note = '', decision = 'link') => ({ standardId, note, decision, actor: '검증 HR' })

test('review decisions distinguish approval, modified connection, registration and exclusion with immutable scope', async () => {
  const a = app()
  seedReview(a)
  await a.reviews.submitReview('review-test', reviewInput('A'))
  assert.equal((await a.reviews.getReview('review-test')).status, 'approved')
  await assert.rejects(a.reviews.submitReview('review-test', reviewInput('B', '  ')), /사유/)
  await assert.rejects(a.reviews.submitReview('review-test', reviewInput(null, '', 'exclude')), /사유/)
  await assert.rejects(a.reviews.submitReview('review-test', reviewInput('absent', '사유')), /표준/)
  await a.reviews.submitReview('review-test', reviewInput('B', '다른 법인으로 수정'))
  let detail = await a.reviews.getReview('review-test')
  assert.equal(detail.status, 'modified')
  assert.equal(detail.correctedStandardId, 'B')
  assert.equal(detail.history.at(-1).fromStandardId, 'A')
  assert.equal(detail.history.at(-1).action, 'modified')
  assert.equal(detail.history.at(-1).actor, '검증 HR')
  assert.deepEqual(detail.history.at(-1).scope.sources.map(source => source.decisionId), ['decision-1', 'decision-2', 'decision-3'])
  detail.history.at(-1).scope.memberIds.push('view mutation')
  assert.equal((await a.reviews.getReview('review-test')).history.at(-1).scope.memberIds.length, 1)
  await a.reviews.submitReview('review-test', reviewInput(null, '의미 있는 엔티티가 아님', 'exclude'))
  detail = await a.reviews.getReview('review-test')
  assert.equal(detail.status, 'excluded')
  assert.equal(detail.correctedStandardId, null)
  assert.equal(detail.originalText, '검증용 표기')
  assert.equal(detail.history.at(-1).toStandardId, null)
  const standardId = await a.standards.createStandard('company', ['검증 신규', '검증 법인', '', ''])
  await a.reviews.submitReview('review-test', reviewInput(standardId, '', 'register'))
  detail = await a.reviews.getReview('review-test')
  assert.equal(detail.history.at(-1).action, 'registered')
  assert.equal(detail.history.at(-1).fromStandardId, null)
  assert.equal(detail.history.at(-1).toStandardName, '검증 신규')
  assert.equal((await a.reviews.getReviews()).filter(item => item.status === 'pending').length, 0)
  assert.equal((await a.reviews.getReviewList())[0].correctedStandardName, '검증 신규')
  const history = await a.reviews.getReviewHistory()
  assert.equal(history.length, 4)
  assert.equal(history.filter(entry => entry.action === 'modified').length, 1)
  assert.equal(detail.history.length, 4) // Repeated reads never duplicate history.
})

test('saved review decisions replay after a fresh adapter load and preserve source contexts without invented content', async () => {
  const a = app()
  seedReview(a)
  await a.reviews.submitReview('review-test', reviewInput('B', '수정 근거'))
  const b = app()
  for (const [key, value] of a.store) b.store.set(key, value)
  seedReview(b)
  const detail = await b.reviews.getReview('review-test')
  assert.equal(detail.status, 'modified')
  assert.equal(detail.correctedStandardId, 'B')
  assert.equal(detail.history.length, 1)
  assert.equal((await b.reviews.getReviewHistory())[0].scope.occurrenceCount, 3)
  const contexts = await b.reviews.getReviewContexts('review-test')
  assert.equal(contexts.length, 3)
  assert.equal(contexts[0].row.cells.고객사, '검증용 원문')
  assert.equal(contexts[1].row, null)
  assert.equal(contexts[1].line, 2)
  assert.equal((await b.reviews.getReview('review-test')).history.length, 1)
})

test('legacy rejected corrections migrate to modified connections; exclusion stays distinct; failed writes remain atomic', async () => {
  const a = app()
  const { detail } = seedReview(a, { status: 'rejected', correctedStandardId: 'B' })
  detail.history.push({ action: 'rejected', actor: 'old-hr', at: '2026-11-01T00:00:00Z', fromStandardId: 'A', toStandardId: 'B', note: '이전 수정' })
  assert.equal((await a.reviews.getReview('review-test')).status, 'modified')
  assert.equal((await a.reviews.getReviewHistory())[0].action, 'modified')
  a.store.set('jevra.hr.reviews', JSON.stringify([{ id: 'review-test', standardId: 'B', note: '이전 저장', at: '2026-11-02 12:00' }]))
  assert.equal((await a.reviews.getReview('review-test')).history.at(-1).action, 'modified')
  const prior = JSON.stringify(await a.reviews.getReview('review-test'))
  const saved = a.store.get('jevra.hr.reviews')
  a.failWrites()
  await assert.rejects(a.reviews.submitReview('review-test', reviewInput(null, '제외 사유', 'exclude')), /Storage unavailable/)
  assert.equal(JSON.stringify(await a.reviews.getReview('review-test')), prior)
  assert.equal(a.store.get('jevra.hr.reviews'), saved)
})

test('review history orders legacy local timestamps and ISO timestamps by actual time', async () => {
  const a = app()
  const { detail } = seedReview(a)
  detail.history.push({ action: 'approved', actor: 'hr', at: '2026-11-02T00:30:00Z', fromStandardId: 'A', toStandardId: 'A', note: '' })
  a.store.set('jevra.hr.reviews', JSON.stringify([{ id: 'review-test', standardId: 'B', note: '이전 저장', at: '2026-11-02 23:00' }]))
  assert.equal(JSON.stringify((await a.reviews.getReviewHistory()).map(entry => entry.at)), JSON.stringify(['2026-11-02 23:00', '2026-11-02T00:30:00Z']))
})

test('career template draft is isolated from submissions and commits the whole Markdown atomically on submit', async () => {
  const a = app()
  const draft = { entries: project, importInfo: { name: 'career.md', size: 40 } }
  await a.career.saveCareerDraft('employee', draft)
  const loaded = await a.career.getCareerDraft('employee')
  assert.equal(loaded.entries.projects[0].values.프로젝트명, '테스트 프로젝트')
  loaded.entries.projects[0].values.프로젝트명 = 'view-only'
  assert.equal((await a.career.getCareerDraft('employee')).entries.projects[0].values.프로젝트명, '테스트 프로젝트')
  assert.equal((await a.career.getManagerQueue()).length, 0)
  await a.career.submitCareerTemplate('employee', draft)
  assert.equal(await a.career.getCareerDraft('employee'), null)
  const item = (await a.career.getCareer('employee')).submissions[0]
  assert.equal(item.template, true)
  assert.equal(item.status, 'pending')
  assert.equal(item.importInfo.name, 'career.md')
  assert.match(item.markdown, /\| 테스트 프로젝트 \|/)
  assert.equal(Object.keys((await a.career.getCareer('employee')).registered).length, 0)
})

test('failed template submit preserves the saved draft and does not create a queue item', async () => {
  const a = app()
  const draft = { entries: project }
  await a.career.saveCareerDraft('employee', draft)
  a.failWrites()
  await assert.rejects(a.career.submitCareerTemplate('employee', draft))
  assert.equal((await a.career.getCareerDraft('employee')).entries.projects.length, 1)
  assert.equal((await a.career.getManagerQueue()).length, 0)
})

test('uploaded Markdown only fills the form: no standard checks, escaped content round-trips', async () => {
  const a = app()
  const { careerTemplate, parseCareerTemplate } = a.load('domain/careerTemplate.ts')
  const entries = { projects: [{ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: 'A | B & C', '주요성과 및 수행 내용': '첫 줄\n다음 줄' } }], skills: [{ id: 's', values: { '보유 기술': '표준에 없는 기술', 숙련도: '상' } }] }
  const text = careerTemplate(entries)
  const parsed = parseCareerTemplate(text)
  assert.equal(parsed.projects[0].values.프로젝트명, 'A | B & C')
  assert.equal(parsed.projects[0].values['주요성과 및 수행 내용'], '첫 줄\n다음 줄')
  const file = { name: 'career.md', size: text.length, text: async () => text }
  const imported = await a.career.importCareerMarkdown(file)
  assert.deepEqual(Object.keys(imported).sort(), ['entries', 'importInfo'])
  assert.deepEqual(Object.keys(imported.entries).sort(), ['projects', 'skills'])
  assert.equal(imported.entries.skills[0].values['보유 기술'], '표준에 없는 기술')
  await assert.rejects(a.career.importCareerMarkdown({ ...file, text: async () => '# arbitrary markdown' }))
  await assert.rejects(a.career.importCareerMarkdown({ ...file, text: async () => text.replace('프로젝트명', '다른 열') }))
  await assert.rejects(a.career.importCareerMarkdown({ ...file, name: 'career.pdf' }))
})

test('the form is filled with the latest Markdown: approved by default, the submitted one while pending or in revision', async () => {
  const a = app()
  const { latestCareerEntries } = a.load('domain/career.ts')
  const latest = async () => plain(latestCareerEntries(await a.career.getCareer('employee'))).projects?.map(row => row.values.프로젝트명)
  assert.equal(await latest(), undefined)
  await applyTemplate(a, 'employee', { entries: project })
  assert.deepEqual(await latest(), ['테스트 프로젝트'])
  const next = { projects: [...project.projects, { id: 'n', values: { 종료일: '2027-12-31', 프로젝트명: '추가 프로젝트' } }] }
  await a.career.submitCareerTemplate('employee', { entries: next })
  assert.deepEqual(await latest(), ['테스트 프로젝트', '추가 프로젝트'])
  const { id } = (await a.career.getCareer('employee')).submissions[0]
  await a.career.requestRevision('employee', id, '보완')
  assert.deepEqual(await latest(), ['테스트 프로젝트', '추가 프로젝트'])
})

test('one submission at a time: a pending submission locks submit; a revision is replaced in place', async () => {
  const a = app()
  const { CareerSubmitError } = a.load('domain/careerValidation.ts')
  await a.career.submitCareerTemplate('employee', { entries: project })
  const { id } = (await a.career.getCareer('employee')).submissions[0]
  const other = { projects: [{ id: 'o', values: { 종료일: '2027-12-31', 프로젝트명: '다른 프로젝트' } }] }
  const blocked = await a.career.submitCareerTemplate('employee', { entries: other }).then(() => null, reason => reason)
  assert.ok(blocked instanceof CareerSubmitError)
  assert.match(blocked.message, /승인 대기/)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 1)
  await a.career.requestRevision('employee', id, '보완')
  await a.career.submitCareerTemplate('employee', { entries: other })
  const record = await a.career.getCareer('employee')
  assert.equal(record.submissions.length, 1)
  assert.equal(record.submissions[0].id, id)
  assert.equal(record.submissions[0].status, 'pending')
  assert.equal(record.submissions[0].entries.projects[0].values.프로젝트명, '다른 프로젝트')
})

test('Markdown identical to the approved one is rejected before and after trimming blank rows and dates', async () => {
  const a = app()
  const { SameCareerError } = a.load('domain/careerValidation.ts')
  await applyTemplate(a, 'employee', { entries: project })
  const same = { projects: [{ id: 'other-id', values: { ...project.projects[0].values, 종료일: ' 2027-12-31 ' } }], skills: [{ id: 'blank', values: { '보유 기술': ' ' } }] }
  const error = await a.career.submitCareerTemplate('employee', { entries: same }).then(() => null, reason => reason)
  // 화면은 문구가 아니라 오류 종류로 '같은 내용' 토스트를 띄운다.
  assert.ok(error instanceof SameCareerError)
  assert.equal(error.message, a.career.sameMarkdownMessage)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 1)
  const changed = { projects: [{ id: 'entry', values: { ...project.projects[0].values, '수행 역할': 'PM' } }] }
  await a.career.submitCareerTemplate('employee', { entries: changed })
  assert.equal((await a.career.getCareer('employee')).submissions[0].status, 'pending')
})

test('an approved Markdown submission replaces the registered career as a whole', async () => {
  const a = app()
  await a.career.submitDirectCareer('employee', project)
  await a.career.sendToHr('employee', (await a.career.getCareer('employee')).submissions[0].id, '레벨 인정')
  const second = { projects: [{ id: 'second', values: { 종료일: '2027-12-31', 프로젝트명: '새 프로젝트' } }], skills: [{ id: 'skill', values: { '보유 기술': 'Java', 숙련도: '상' } }] }
  const id = await applyTemplate(a, 'employee', { entries: second })
  const record = await a.career.getCareer('employee')
  assert.deepEqual(record.registered.projects.map(row => row.id), ['second'])
  assert.equal(record.registered.skills[0].values.숙련도, '상')
  assert.equal(record.submissions.find(item => item.id === id).normalized.projects.length, 1)
  assert.equal(record.submissions.at(-1).entries.projects[0].id, 'entry')
})

test('template submit rejects invalid dates; a legacy file submission in revision keeps its identity', async () => {
  const a = app()
  await assert.rejects(a.career.submitCareerTemplate('employee', { entries: { projects: [{ id: 'bad', values: { 종료일: '2027-12-31', 프로젝트명: '날짜', 시작일: '2026-02-30' } }] } }))
  await a.career.submitFileCareer('employee', { name: 'old.md', size: 10 })
  const id = (await a.career.getCareer('employee')).submissions[0].id
  await a.career.requestRevision('employee', id, '보완')
  await a.career.submitCareerTemplate('employee', { entries: project })
  const record = await a.career.getCareer('employee')
  assert.equal(record.submissions.length, 1)
  assert.equal(record.submissions[0].id, id)
  assert.equal(record.submissions[0].kind, 'direct')
  assert.equal(record.submissions[0].status, 'pending')
})

test('Markdown rejects incomplete middle sections and multiple summary profiles', async () => {
  const a = app()
  const { careerTemplate, parseCareerTemplate } = a.load('domain/careerTemplate.ts')
  const text = await a.career.getCareerTemplate()
  const incomplete = text.replace(/(## 프로필 \[profile\]\n)[\s\S]*?(?=\n## )/, '$1')
  assert.throws(() => parseCareerTemplate(incomplete))
  const multiple = { profile: [{ id: 'p1', values: { '전체 경력': '1년' } }, { id: 'p2', values: { '전체 경력': '2년' } }] }
  assert.throws(() => parseCareerTemplate(careerTemplate(multiple)))
  await assert.rejects(a.career.submitCareerTemplate('employee', { entries: multiple }))
})


test('current/ongoing is allowed only for non-project end dates; project end dates are required dates', async () => {
  const a = app()
  for (const entries of [
    { projects: [{ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: '날짜 검증', 시작일: '현재' } }] },
    { certificates: [{ id: 'c', values: { 자격증명: '검증 자격', 취득일: '진행 중' } }] },
    { jobs: [{ id: 'j', values: { 직무: '검증 직무', '스킬셋 부여일': '현재' } }] },
  ]) await assert.rejects(a.career.submitCareerTemplate('employee', { entries }), /날짜/)
  await assert.rejects(a.career.submitCareerTemplate('employee', { entries: { projects: [{ id: 'p', values: { 프로젝트명: '진행 프로젝트', 시작일: '2026-01-01', 종료일: '진행 중' } }] } }), /예정 종료일/)
  await a.career.submitCareerTemplate('employee', { entries: { assignments: [{ id: 'a', values: { '팀 이름': '진행 팀', 시작일: '2026-01-01', 종료일: '진행 중' } }] } })
  assert.equal((await a.career.getCareer('employee')).submissions[0].entries.assignments[0].values.종료일, '진행 중')
})

async function applyTemplate(a, userId, draft) {
  await a.career.submitCareerTemplate(userId, draft)
  const { id } = (await a.career.getCareer(userId)).submissions[0]
  await a.career.sendToHr(userId, id, '레벨 인정')
  return id
}
const plain = value => JSON.parse(JSON.stringify(value))

test('the latest approved Markdown is the baseline even while graph sync is running or failed', async () => {
  const a = app()
  const { approvedMarkdown, latestCareerEntries } = a.load('domain/career.ts')
  const { SameCareerError } = a.load('domain/careerValidation.ts')
  await applyTemplate(a, 'employee', { entries: project })
  const changed = { projects: [{ id: 'entry', values: { ...project.projects[0].values, '수행 역할': 'PM' } }] }
  await applyTemplate(a, 'employee', { entries: changed })
  const key = 'jevra.career.direct.employee'
  const stored = JSON.parse(a.store.get(key))
  stored.submissions[0].processing = { stages: { normalize: 'done', hrReview: 'skipped', store: 'done', graph: 'failed' }, retries: 3,
    failure: { stage: 'graph', reason: '그래프 연결 실패' } }
  a.store.set(key, JSON.stringify(stored))
  const record = await a.career.getCareer('employee')
  assert.equal(approvedMarkdown(record), record.submissions[0].markdown)
  assert.equal(latestCareerEntries(record).projects[0].values['수행 역할'], 'PM')
  const error = await a.career.submitCareerTemplate('employee', { entries: changed }).then(() => null, reason => reason)
  assert.ok(error instanceof SameCareerError)
})

test('talent search uses the current registered projects: A → A+B → B leaves only B once', async () => {
  const a = app()
  const projectRow = (id, name) => ({ id, values: { 종료일: '2027-12-31', 프로젝트명: `프로젝트 ${name}`, 고객사: `고객 ${name}` } })
  await applyTemplate(a, 'employee', { entries: { projects: [projectRow('a', 'A')] } })
  await applyTemplate(a, 'employee', { entries: { projects: [projectRow('a', 'A'), projectRow('b', 'B')] } })
  assert.deepEqual(Array.from(await a.career.getAppliedCandidates(), row => row.project).sort(), ['프로젝트 A', '프로젝트 B'])
  await applyTemplate(a, 'employee', { entries: { projects: [projectRow('b', 'B')] } })
  const candidates = plain(await a.career.getAppliedCandidates())
  assert.deepEqual(candidates.map(row => row.project), ['프로젝트 B'])
  assert.equal(candidates[0].id, 'employee:projects:b')
  // 승인 전 제출은 검색 후보가 되지 않는다.
  await a.career.submitCareerTemplate('pm', { entries: { projects: [{ id: 'c', values: { 종료일: '2027-12-31', 프로젝트명: '미승인' } }] } })
  assert.equal((await a.career.getAppliedCandidates()).length, 1)
})

test('shared date validation trims values, rejects reversed or impossible dates and reports the field location', async () => {
  const a = app()
  const { validateCareerRow, CareerValidationError } = a.load('domain/careerValidation.ts')
  const row = values => ({ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: '기간 검증', ...values } })
  assert.deepEqual(plain(validateCareerRow('projects', row({ 시작일: ' 2026-12-01', 종료일: '2026-01-01' }))),
    { group: 'projects', entryId: 'p', field: '종료일', message: '종료일은 시작일 이후여야 해요.' })
  assert.equal(validateCareerRow('projects', row({ 시작일: '2026-02-30' })).field, '시작일')
  assert.equal(validateCareerRow('projects', row({ 종료일: '2026-13-01 ' })).field, '종료일')
  assert.equal(validateCareerRow('projects', row({ 시작일: ' 2026-01-01 ', 종료일: ' 2030-12-31 ' })), null)
  // 프로젝트 종료일은 필수이며 "현재"·"진행 중" 대신 예정 종료일을 적는다. 발령 이력은 기존 허용을 유지한다.
  assert.match(validateCareerRow('projects', row({ 종료일: '' })).message, /종료일을 입력/)
  assert.match(validateCareerRow('projects', row({ 종료일: ' 진행 중 ' })).message, /예정 종료일/)
  assert.equal(validateCareerRow('projects', row({ 종료일: '현재' })).field, '종료일')
  assert.equal(validateCareerRow('assignments', { id: 'a', values: { '팀 이름': '팀', 시작일: '2026-01-01', 종료일: '현재' } }), null)
  assert.equal(validateCareerRow('assignments', { id: 'a', values: { '팀 이름': '팀', 시작일: '2026-01-01' } }), null)
  assert.equal(validateCareerRow('projects', { id: 'p', values: { 고객사: '이름 없음' } }).field, '프로젝트명')
  const error = await a.career.submitCareerTemplate('employee', { entries: { projects: [row({ 시작일: ' 2026-12-01', 종료일: '2026-01-01' })] } })
    .then(() => null, reason => reason)
  assert.ok(error instanceof CareerValidationError)
  assert.equal(error.issue.field, '종료일')
  assert.equal(error.issue.entryId, 'p')
  assert.equal((await a.career.getCareer('employee')).submissions.length, 0)
})

test('the form draft check uses the same rules, ignores blank rows and blocks the approved Markdown', async () => {
  const a = app()
  const { checkDraft } = a.load('pages/career/careerDraft.ts')
  const { submissionMarkdown } = a.load('domain/careerTemplate.ts')
  const reversed = { projects: [{ id: 'p', values: { 프로젝트명: '역전', 시작일: ' 2026-12-01', 종료일: '2026-01-01' } }] }
  const problem = checkDraft({ entries: reversed })
  assert.equal(problem.kind, 'field')
  assert.equal(problem.error.field, '종료일')
  assert.equal(checkDraft({ entries: { projects: [{ id: 'blank', values: { 프로젝트명: ' ' } }] } }).kind, 'empty')
  assert.equal(checkDraft({ entries: project }), null)
  assert.equal(checkDraft({ entries: project }, submissionMarkdown(project)).kind, 'same')
  // E-05: 필수 항목이 빈 행은 required로 표시하고 전체 개수를 센다.
  const { countMissingRequired } = a.load('domain/careerValidation.ts')
  const missing = { projects: [{ id: 'p1', values: { 고객사: 'A' } }, { id: 'p2', values: { 고객사: 'B' } }], certificates: [{ id: 'c', values: { 취득일: '2020-01-01' } }] }
  const required = checkDraft({ entries: missing })
  assert.equal(required.error.required, true)
  assert.equal(required.error.field, '프로젝트명')
  assert.equal(countMissingRequired(missing), 3)
  assert.equal(checkDraft({ entries: reversed }).error.required, undefined)
})

test('held skills come from registered skills (with legacy expertise), not from unapproved submissions', async () => {
  const a = app()
  const { registeredSkillNames } = a.load('domain/career.ts')
  const skills = [{ id: 's1', values: { '보유 기술': 'Java', 숙련도: '상' } }, { id: 's2', values: { '보유 기술': ' React ', 숙련도: '중' } }]
  await applyTemplate(a, 'employee', { entries: { skills } })
  await a.career.submitCareerTemplate('employee', { entries: { skills: [...skills, { id: 's3', values: { '보유 기술': 'Kotlin', 숙련도: '하' } }] } })
  const record = await a.career.getCareer('employee')
  assert.deepEqual(Array.from(registeredSkillNames(record.registered)), ['Java', 'React'])
  assert.deepEqual(Array.from(registeredSkillNames({ skills: [{ id: 'n', values: { '보유 기술': 'Java' } }], expertise: [{ id: 'old', values: { '보유 기술': 'SQL' } }, { id: 'dup', values: { '보유 기술': 'Java' } }] })), ['Java', 'SQL'])
  assert.deepEqual(Array.from(registeredSkillNames(undefined)), [])
})

test('malformed stored career data fails the read explicitly and is left untouched', async () => {
  const a = app()
  const key = 'jevra.career.direct.employee'
  const valid = { version: 1, entries: {}, registered: {}, submissions: [] }
  for (const stored of [
    '{broken json',
    JSON.stringify({ ...valid, submissions: [null] }),
    JSON.stringify({ ...valid, submissions: [{ id: 's', kind: 'direct', createdAt: null }] }),
    JSON.stringify({ ...valid, submissions: [{ id: 's', kind: 'direct', createdAt: null, entries: { projects: [{ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: 1 } }] } }] }),
    JSON.stringify({ ...valid, submissions: [{ id: 's', kind: 'file', createdAt: null, name: 'a.md', size: 1, status: 'unknown' }] }),
    JSON.stringify({ ...valid, submissions: [{ id: 's', kind: 'direct', createdAt: null, entries: {}, markdown: 1 }] }),
    JSON.stringify({ ...valid, registered: { projects: 'not rows' } }),
  ]) {
    a.store.set(key, stored)
    await assert.rejects(a.career.getCareer('employee'), /형식/)
    await assert.rejects(a.career.getManagerQueue(), /형식/)
    await assert.rejects(a.career.getAppliedCandidates(), /형식/)
    assert.equal(a.store.get(key), stored)
  }
  a.store.set(key, JSON.stringify({ ...valid, draft: { entries: { projects: [{ id: 'p' }] } } }))
  await assert.rejects(a.career.getCareerDraft('employee'), /형식/)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 0)
  // 12/1 이전 초안의 삭제 요청·확인 필요·이미 등록됨 값은 읽을 때 버린다.
  a.store.set(key, JSON.stringify({ ...valid, draft: { entries: project, deletedRows: [{ group: 'unknown', id: 'x' }], issues: [{}], duplicateRows: [] } }))
  assert.deepEqual(Object.keys(await a.career.getCareerDraft('employee')), ['entries'])
})

test('submitted dates are stored trimmed; user-fixable submit failures are typed apart from connection failures', async () => {
  const a = app()
  const { CareerSubmitError, CareerValidationError } = a.load('domain/careerValidation.ts')
  const empty = await a.career.submitCareerTemplate('employee', { entries: { projects: [{ id: 'blank', values: { 프로젝트명: '' } }] } }).then(() => null, reason => reason)
  assert.ok(empty instanceof CareerSubmitError)
  assert.ok(!(empty instanceof CareerValidationError))
  await a.career.submitCareerTemplate('employee', { entries: { projects: [{ id: 'p', values: { 프로젝트명: ' 공백 유지 ', 시작일: ' 2026-01-01 ', 종료일: ' 2027-06-30' } }] } })
  const { values } = (await a.career.getCareer('employee')).submissions[0].entries.projects[0]
  assert.deepEqual(plain(values), { 프로젝트명: ' 공백 유지 ', 시작일: '2026-01-01', 종료일: '2027-06-30' })
})

test('unresolved revisions keep being announced until they are resubmitted', async () => {
  const a = app()
  await a.career.submitDirectCareer('employee', project)
  const { id } = (await a.career.getCareer('employee')).submissions[0]
  await a.career.requestRevision('employee', id, '보완 요청')
  // 확인했다고 사라지지 않는다. 다시 접속할 때마다 모달로 알린다.
  assert.deepEqual(Array.from(await a.career.getRevisionNotices('employee'), row => row.id), [id])
  assert.deepEqual(Array.from(await a.career.getRevisionNotices('employee'), row => row.id), [id])
  await a.career.submitDirectCareer('employee', project, id)
  assert.equal((await a.career.getRevisionNotices('employee')).length, 0)
})

test('revision and HR send keep their reasons apart; approval leaves the review queue', async () => {
  const a = app()
  await a.career.submitDirectCareer('employee', project)
  const { id } = (await a.career.getCareer('employee')).submissions[0]
  assert.equal((await a.career.getRevisionNotices('employee')).length, 0)
  await a.career.requestRevision('employee', id, ' 종료일 확인 ')
  let item = await a.career.getSubmission('employee', id)
  assert.equal(item.revisionReason, '종료일 확인')
  assert.equal(typeof item.revisionAt, 'string')
  assert.equal(item.levelReason, undefined)
  assert.deepEqual(Array.from(await a.career.getRevisionNotices('employee'), row => row.id), [id])
  assert.equal((await a.career.getManagerQueue()).length, 1)
  await a.career.submitDirectCareer('employee', project, id)
  item = await a.career.sendToHr('employee', id, '레벨 인정 사유')
  assert.equal(item.levelReason, '레벨 인정 사유')
  assert.equal(item.revisionReason, undefined)
  assert.equal(typeof item.approvedAt, 'string')
  assert.equal((await a.career.getManagerQueue()).length, 0)
  assert.deepEqual(plain(item.processing.stages), { normalize: 'done', hrReview: 'skipped', store: 'done', graph: 'done' })
})

test('stored legacy applied and graph-error statuses read as approved with separate processing stages', async () => {
  const a = app()
  const entries = { projects: [{ id: 'p', values: { 프로젝트명: '이전 프로젝트' } }] }
  a.store.set('jevra.career.direct.employee', JSON.stringify({ version: 1, entries: {}, submissions: [
    { id: 'failed', kind: 'direct', createdAt: null, status: 'graph-error', entries },
    { id: 'done', kind: 'direct', createdAt: null, status: 'applied', entries, normalized: entries },
  ] }))
  const { processingState } = a.load('domain/career.ts')
  const [failed, done] = (await a.career.getCareer('employee')).submissions
  assert.equal(failed.status, 'approved')
  assert.equal(processingState(failed.processing), 'failed')
  assert.equal(failed.processing.failure.stage, 'graph')
  assert.equal(done.status, 'approved')
  assert.equal(processingState(done.processing), 'applied')
  assert.equal((await a.career.getCareer('employee')).registered.projects[0].values.프로젝트명, '이전 프로젝트')
  assert.equal((await a.career.getManagerQueue()).length, 0)
})

test('the review diff lists every row in input order and pairs a changed skill level with the row it replaces', async () => {
  const a = app()
  const { submissionDiff } = a.load('domain/career.ts')
  const job = (id, skill, level) => ({ id, values: { 직무: 'Software Development', 직무등급: 'Pro', 스킬셋: skill, '스킬셋 수준': level } })
  await applyTemplate(a, 'employee', { entries: { jobs: [job('be', 'Backend', 'Lv.2'), job('de', 'Data', 'Lv.2')], projects: project.projects } })
  const first = submissionDiff((await a.career.getCareer('employee')).submissions[0], {})
  assert.equal(first.first, true)
  assert.equal(first.added + first.deleted, 0)
  // 12/1 이전 형식의 행 단위 제출(추가 행 + 삭제 요청). 새 비교 기준은 #47에서 바꾼다.
  const key = 'jevra.career.direct.employee'
  const stored = JSON.parse(a.store.get(key))
  stored.submissions.unshift({ id: 'legacy', kind: 'direct', createdAt: null, status: 'pending', template: true, deletedRows: [{ group: 'jobs', id: 'be' }],
    entries: { jobs: [job('be3', 'Backend', 'Lv.3')], projects: [{ id: 'new', values: { 종료일: '2027-12-31', 프로젝트명: '새 프로젝트' } }] } })
  a.store.set(key, JSON.stringify(stored))
  const [queued] = await a.career.getManagerQueue()
  const diff = plain(submissionDiff(queued.submission, queued.registered))
  assert.equal(diff.first, false)
  assert.deepEqual([diff.added, diff.deleted, diff.levelChanges], [2, 1, 1])
  assert.deepEqual(diff.groups.map(({ group }) => group), ['jobs', 'projects'])
  assert.deepEqual(diff.groups[0].rows.map(row => [row.kind, row.id, row.levelFrom ?? null]),
    [['deleted', 'be', null], ['added', 'be3', 'Lv.2'], ['same', 'de', null]])
  assert.deepEqual(diff.groups[1].rows.map(row => [row.kind, row.id]), [['same', 'entry'], ['added', 'new']])
})

test('the review compares the submitted Markdown with the approved Markdown and marks only changed rows', async () => {
  const a = app()
  const job = (id, skill, level) => ({ id, values: { 직무: 'Software Development', 직무등급: 'Pro', 스킬셋: skill, '스킬셋 수준': level } })
  const projectRow = (id, name) => ({ id, values: { 종료일: '2027-12-31', 프로젝트명: name } })
  // 첫 제출: 승인된 md가 없어 강조 없이 전체를 보여 준다.
  await a.career.submitCareerTemplate('employee', { entries: { jobs: [job('be', 'Backend', 'Lv.2'), job('de', 'Data', 'Lv.2')], projects: [projectRow('p1', 'A'), projectRow('p2', 'B')] } })
  let [queued] = await a.career.getManagerQueue()
  assert.equal(queued.approved, null)
  const { submissionDiff } = a.load('domain/career.ts')
  const first = plain(submissionDiff(queued.submission, queued.registered, queued.approved))
  assert.equal(first.first, true)
  assert.deepEqual([first.added, first.deleted, first.levelChanges], [0, 0, 0])
  assert.ok(first.groups.every(({ rows }) => rows.every(row => row.kind === 'same')))
  await a.career.sendToHr('employee', queued.submission.id, '레벨 인정')
  // 레벨 하나 변경, 프로젝트 B 삭제, 프로젝트 C 추가. 행 id가 달라도 내용이 같으면 유지로 본다.
  await a.career.submitCareerTemplate('employee', { entries: { jobs: [job('x1', 'Backend', 'Lv.3'), job('x2', 'Data', 'Lv.2')], projects: [projectRow('x3', 'A'), projectRow('x4', 'C')] } })
  ;[queued] = await a.career.getManagerQueue()
  assert.match(queued.approved, /\| B \|/)
  const diff = plain(submissionDiff(queued.submission, queued.registered, queued.approved))
  assert.equal(diff.first, false)
  assert.deepEqual([diff.added, diff.deleted, diff.levelChanges], [2, 2, 1])
  assert.deepEqual(diff.groups[0].rows.map(row => [row.kind, row.values.스킬셋, row.levelFrom ?? null]),
    [['deleted', 'Backend', null], ['added', 'Backend', 'Lv.2'], ['same', 'Data', null]])
  assert.deepEqual(diff.groups[1].rows.map(row => [row.kind, row.values.프로젝트명]), [['same', 'A'], ['deleted', 'B'], ['added', 'C']])
})

test('undoing removed rows in any order puts each row back in its original place', async () => {
  const a = app()
  const { restoreRow } = a.load('pages/career/careerDraft.ts')
  const row = id => ({ id, values: { 프로젝트명: id } })
  const all = ['A', 'B', 'C', 'D'].map(row)
  const ids = rows => rows.map(item => item.id).join('')
  // B를 지우고 이어서 C를 지운 상태 (지울 때 뒤에 있던 행을 기억한다)
  const removedB = { row: all[1], following: ['C', 'D'] }
  const removedC = { row: all[2], following: ['D'] }
  let rows = [all[0], all[3]]
  rows = restoreRow(rows, removedB.row, removedB.following) // 먼저 지운 B부터 되돌린다
  assert.equal(ids(rows), 'ABD')
  rows = restoreRow(rows, removedC.row, removedC.following)
  assert.equal(ids(rows), 'ABCD')
  // 뒤 행이 모두 지워졌으면 맨 끝에 넣는다
  assert.equal(ids(restoreRow([all[0]], all[3], [])), 'AD')
  assert.equal(ids(restoreRow([all[0]], all[2], ['D'])), 'AC')
})

test('undoing rows removed back to front keeps the original order (C then B removed, C then B restored)', async () => {
  const a = app()
  const { removedRow, restoreRow } = a.load('pages/career/careerDraft.ts')
  const row = id => ({ id, values: { 프로젝트명: id } })
  const ids = rows => rows.map(item => item.id).join('')
  const undo = (removals, order) => order.reduce((rows, id) => {
    const item = removals.find(removal => removal.row.id === id)
    return restoreRow(rows, item.row, item.following)
  }, removals.rows)
  const remove = order => {
    let rows = ['A', 'B', 'C', 'D'].map(row)
    const removals = []
    for (const id of order) {
      removals.push(removedRow(rows, rows.findIndex(item => item.id === id), removals))
      rows = rows.filter(item => item.id !== id)
    }
    return Object.assign(removals, { rows })
  }
  for (const removeOrder of [['C', 'B'], ['B', 'C']]) {
    for (const restoreOrder of [['C', 'B'], ['B', 'C']]) {
      assert.equal(ids(undo(remove(removeOrder), restoreOrder)), 'ABCD', `remove ${removeOrder} → restore ${restoreOrder}`)
    }
  }
  // 지운 뒤 새로 추가한 행은 맨 끝에 남는다
  const removals = remove(['B'])
  const added = [...removals.rows, row('E')]
  assert.equal(ids(restoreRow(added, removals[0].row, removals[0].following)), 'ABCDE')
})

test('processing unifies approved submissions and imported files; summaries and pages use the same records', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const { fileSummary, selectFilePage, fileState, fileContext } = a.load('domain/profileFiles.ts')
  const files = await a.files.getProfileFiles()
  const summary = fileSummary(files)
  assert.equal(summary.total, 7)
  assert.equal(summary.submission, 1)
  assert.equal(summary.bulk, 6)
  assert.equal(summary.failed, 4)
  assert.equal(summary.total, summary.applied + summary.running + summary.hrReview + summary.failed)
  const bulk = selectFilePage(files, 'bulk', 1, files.find(f => f.source === 'submission').id, 2)
  assert.equal(bulk.items.length, 2)
  assert.equal(bulk.pages, 3)
  assert.equal(bulk.selected.source, 'bulk')
  assert.equal(selectFilePage(files, 'bulk', 999, 'missing', 2).page, 3)
  assert.equal(selectFilePage([], '', 1, null).selected, null)
  const encoded = fileContext('submission:employee:id with space')
  assert.equal(new URLSearchParams(encoded).get('fileId'), 'submission:employee:id with space')
  files[0].title = 'view mutation'
  assert.notEqual((await a.files.getProfileFiles())[0].title, 'view mutation')
  assert.equal((await a.files.getFiles()).filter(file => file.status === 'error').length, summary.failed)
  assert.equal(fileState(await a.files.getProfileFile('sample-import-review')), 'hrReview')
})

test('graph retry preserves approval, Markdown, prior stages and automatic retry count; the profile reads the same result', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const { fileState } = a.load('domain/profileFiles.ts')
  const file = (await a.files.getProfileFiles()).find(file => file.source === 'submission')
  const before = await a.career.getSubmission(file.memberId, file.submissionId)
  const result = await a.files.retryFileProcessing(file.id)
  const after = await a.career.getSubmission(file.memberId, file.submissionId)
  assert.equal(fileState(result), 'applied')
  assert.equal(after.status, 'approved')
  assert.equal(after.approvedAt, before.approvedAt)
  assert.equal(after.markdown, before.markdown)
  assert.equal(after.processing.retries, before.processing.retries)
  assert.equal(after.processing.manualRetries, 1)
  assert.equal(after.processing.stages.hrReview, 'skipped')
  assert.equal(after.processing.failure, undefined)
  assert.equal(a.load('domain/career.ts').isApplied(after), true)
  await assert.rejects(a.files.retryFileProcessing(file.id), /상태/)
})

test('retry rejects duplicates and parse failures, keeps repeated failures visible, and preserves data on write failure', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const { fileState } = a.load('domain/profileFiles.ts')
  await assert.rejects(a.files.retryFileProcessing('sample-import-parse-error'), /상태/)
  await assert.rejects(a.files.retryFileProcessing('sample-import-running'), /상태/)
  const first = a.files.retryFileProcessing('sample-import-ai-error')
  await assert.rejects(a.files.retryFileProcessing('sample-import-ai-error'), /이미/)
  assert.equal(fileState(await first), 'applied')
  const failed = await a.files.retryFileProcessing('sample-import-retry-error')
  assert.equal(fileState(failed), 'failed')
  assert.equal(failed.manualRetries, 1)
  assert.equal(failed.retries, 3)
  const previous = a.store.get('jevra.hr.profile-files.v1')
  a.failWrites()
  await assert.rejects(a.files.retryFileProcessing('sample-import-retry-error'), /Storage/)
  assert.equal(a.store.get('jevra.hr.profile-files.v1'), previous)
})

test('file context isolates review results and extraction preserves the original Markdown, line numbers and all rows', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const extraction = await a.files.getFileExtraction('sample-import-review')
  assert.equal(extraction.rows.length, 24)
  assert.match(extraction.markdown, /처리 확인 프로젝트 24/)
  assert.ok(extraction.markdown.split('\n')[extraction.rows[23].line - 1].includes('처리 확인 프로젝트 24'))
  assert.equal((await a.reviews.getReviewList('sample-import-review')).length, 1)
  assert.equal((await a.reviews.getReviewList('sample-import-done')).length, 0)
  assert.equal(await a.files.getFileExtraction('missing'), null)
  const [context] = await a.reviews.getReviewContexts('sample-processing-review')
  assert.equal(context.fileId, 'sample-import-review')
  assert.equal(context.row.rowId, extraction.rows[0].rowId)
  assert.equal(context.nextRow.rowId, extraction.rows[1].rowId)
})

test('resolving the last review updates processing summaries without changing unrelated files', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const { fileState } = a.load('domain/profileFiles.ts')
  const unchanged = await a.files.getProfileFile('sample-import-running')
  await a.reviews.submitReview('sample-processing-review', { decision: 'exclude', standardId: null, actor: 'HR', note: '검증용 고객사 제외' })
  const resolved = await a.files.getProfileFile('sample-import-review')
  assert.equal(fileState(resolved), 'applied')
  assert.equal(resolved.pendingReviewCount, 0)
  assert.deepEqual(await a.files.getProfileFile('sample-import-running'), unchanged)
  // 새로 읽어도 완료 상태와 판정 이력이 유지된다.
  assert.equal(fileState(await a.files.getProfileFile('sample-import-review')), 'applied')
  // 완료 상태는 판정을 저장할 때 저장소에도 남는다.
  const stored = JSON.parse(a.store.get('jevra.hr.profile-files.v1')).find(file => file.id === 'sample-import-review')
  assert.equal(fileState(stored), 'applied')
})

test('reading processing files never writes to storage', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  // 검토 대기 항목이 모두 끝난 것처럼 보이게 해도, 읽기만으로는 처리 상태를 저장하지 않는다.
  a.load('mock/index.ts').mockReviewItems.find(item => item.id === 'sample-processing-review').status = 'resolved'
  const snapshot = new Map(a.store)
  const { fileState } = a.load('domain/profileFiles.ts')
  assert.equal(fileState(await a.files.getProfileFile('sample-import-review')), 'applied')
  await a.files.getProfileFiles()
  await a.files.getFiles()
  await a.files.getProfileFile('sample-import-review')
  await a.files.getFileExtraction('sample-import-review')
  assert.deepEqual(new Map(a.store), snapshot)
})

test('retrying an older approved submission cannot replace a newer registered career', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const failed = (await a.files.getProfileFiles()).find(file => file.source === 'submission')
  await applyTemplate(a, 'employee', { entries: project })
  const before = await a.career.getCareer('employee')
  await a.files.retryFileProcessing(failed.id)
  assert.deepEqual((await a.career.getCareer('employee')).registered, before.registered)
})

test('AI retry waits for existing HR review instead of silently approving unresolved items', async () => {
  const a = app()
  a.load('mock/processingSamples.ts').seedProcessingSamples()
  const key = 'jevra.hr.profile-files.v1'
  const files = JSON.parse(a.store.get(key))
  const file = files.find(file => file.id === 'sample-import-review')
  file.failure = { stage: 'normalize', reason: '정규화 시간 초과' }
  file.retryAllowed = true
  file.stages.find(stage => stage.key === 'normalize').status = 'failed'
  file.stages.find(stage => stage.key === 'hrReview').status = 'waiting'
  a.store.set(key, JSON.stringify(files))
  const result = await a.files.retryFileProcessing(file.id)
  assert.equal(result.stages.find(stage => stage.key === 'normalize').status, 'done')
  assert.equal(result.stages.find(stage => stage.key === 'hrReview').status, 'running')
  assert.equal(result.stages.find(stage => stage.key === 'graph').status, 'waiting')
  assert.equal((await a.reviews.getReviewList(file.id))[0].status, 'pending')
})

test('processing samples are idempotent and preserve existing drafts, submissions and registered career', async () => {
  const a = app()
  await applyTemplate(a, 'employee', { entries: project })
  await a.career.saveCareerDraft('employee', { entries: project })
  const before = plain(await a.career.getCareer('employee'))
  const { seedProcessingSamples } = a.load('mock/processingSamples.ts')
  seedProcessingSamples()
  seedProcessingSamples()
  const after = plain(await a.career.getCareer('employee'))
  assert.deepEqual(after.entries, before.entries)
  assert.deepEqual(after.registered, before.registered)
  assert.deepEqual(after.submissions.filter(item => item.id !== 'sample-processing-failed'), before.submissions)
  assert.deepEqual(plain((await a.career.getCareerDraft('employee')).entries), project)
  assert.equal((await a.files.getProfileFiles()).filter(file => file.source === 'bulk').length, 6)
})

test('malformed profile file data rejects the service read and remains untouched', async () => {
  const a = app()
  const key = 'jevra.hr.profile-files.v1'
  for (const raw of ['{broken', '{}', '[null]', '[{"id":"broken","source":"bulk"}]']) {
    a.store.set(key, raw)
    await assert.rejects(a.files.getProfileFiles())
    assert.equal(a.store.get(key), raw)
  }
})

test('employee and HR Markdown entry points accept exactly 1 MiB and reject invalid files before reading', async () => {
  const { career, files, load } = app()
  const { careerTemplate } = load('domain/careerTemplate.ts')
  const template = careerTemplate(project)
  const limit = 1024 * 1024
  const text = template + '\n'.repeat(limit - Buffer.byteLength(template))
  const exact = new File([text], 'career.MD')
  assert.equal(exact.size, limit)
  assert.equal((await career.importCareerMarkdown(exact)).entries.projects[0].values.프로젝트명, '테스트 프로젝트')
  assert.ok((await files.uploadProfileFile(exact, 'employee')).fileId)

  for (const [name, size, message] of [
    ['career.md', limit + 1, '1MB보다 큰 파일은 올릴 수 없어요.'],
    ['career.md.txt', limit, 'md 파일만 올릴 수 있어요.'],
    ['empty.md', 0, '빈 파일이에요.'],
  ]) {
    const file = { name, size, text: async () => assert.fail('Invalid file was read') }
    await assert.rejects(career.importCareerMarkdown(file), { name: 'CareerFileError', message })
    await assert.rejects(files.uploadProfileFile(file, 'employee'), { message })
    assert.equal(files.checkUpload(name, size, text), message)
  }
})
