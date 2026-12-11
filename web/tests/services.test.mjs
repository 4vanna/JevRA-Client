import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src/', import.meta.url))

// Run the real local adapters/services with isolated browser storage.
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
  const cache = new Map([[path.resolve(root, 'config/api.ts'), { API_BASE_URL: 'http://api.test' }]])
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
  return { career: load('services/career.ts'), load, store, failWrites: () => { failWrites = true } }
}

const project = { projects: [{ id: 'entry', values: { 종료일: '2027-12-31', 프로젝트명: '테스트 프로젝트', 고객사: 'TEST', '수행 역할': '개발' } }] }

const plain = value => JSON.parse(JSON.stringify(value))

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

test('the review diff lists every row in input order and pairs a changed skill level with the row it replaces', async () => {
  const a = app()
  const { submissionDiff } = a.load('domain/career.ts')
  const job = (id, skill, level) => ({ id, values: { 직무: 'Software Development', 직무등급: 'Pro', 스킬셋: skill, '스킬셋 수준': level } })
  const registered = { jobs: [job('be', 'Backend', 'Lv.2'), job('de', 'Data', 'Lv.2')], projects: project.projects }
  const first = submissionDiff({ id: 'first', kind: 'direct', createdAt: null, template: true, entries: registered }, {})
  assert.equal(first.first, true)
  assert.equal(first.added + first.deleted, 0)
  const submission = { id: 'revision', kind: 'direct', createdAt: null, template: true,
    deletedRows: [{ group: 'jobs', id: 'be' }],
    entries: { jobs: [job('be3', 'Backend', 'Lv.3')], projects: [{ id: 'new', values: { 종료일: '2027-12-31', 프로젝트명: '새 프로젝트' } }] } }
  const diff = plain(submissionDiff(submission, registered))
  assert.equal(diff.first, false)
  assert.deepEqual([diff.added, diff.deleted, diff.levelChanges], [2, 1, 1])
  assert.deepEqual(diff.groups.map(({ group }) => group), ['jobs', 'projects'])
  assert.deepEqual(diff.groups[0].rows.map(row => [row.kind, row.id, row.levelFrom ?? null]),
    [['deleted', 'be', null], ['added', 'be3', 'Lv.2'], ['same', 'de', null]])
  assert.deepEqual(diff.groups[1].rows.map(row => [row.kind, row.id]), [['same', 'entry'], ['added', 'new']])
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

test('existing drafts at the career storage key reopen and save per user', async () => {
  const { career, store, failWrites } = app()
  const key = 'jevra.career.direct.E01'
  const previous = { version: 1, entries: {}, registered: {}, submissions: [{ id: 'old' }],
    draft: { entries: project, revisionId: 'rev-1', importInfo: { name: 'career.md', size: 12 }, deletedRows: [] } }
  store.set(key, JSON.stringify(previous))
  const draft = plain(await career.getCareerDraft('E01'))
  assert.deepEqual(draft, { entries: project, revisionId: 'rev-1', importInfo: { name: 'career.md', size: 12 } })
  assert.equal(await career.getCareerDraft('E02'), null)
  await career.saveCareerDraft('E01', { entries: {} })
  assert.deepEqual(JSON.parse(store.get(key)), { ...previous, draft: { entries: {} } })
  failWrites()
  await assert.rejects(career.saveCareerDraft('E01', draft), /Storage unavailable/)
  assert.deepEqual(plain(await career.getCareerDraft('E01')), { entries: {} })
})

test('an unreadable draft opens as no draft without overwriting the stored career', async () => {
  const { career, store } = app()
  const key = 'jevra.career.direct.E01'
  const stored = JSON.stringify({ draft: { entries: { projects: [{ id: 42 }] } } })
  store.set(key, stored)
  assert.equal(await career.getCareerDraft('E01'), null)
  assert.equal(store.get(key), stored)
  store.set(key, '{"draft":')
  assert.equal(await career.getCareerDraft('E01'), null)
  await career.saveCareerDraft('E01', { entries: {} })
  assert.deepEqual(JSON.parse(store.get(key)).draft, { entries: {} })
})

test('sidebar preferences use the existing key and tolerate failed writes', () => {
  const { load, store, failWrites } = app()
  const { readSidebarClosed, saveSidebarClosed } = load('services/preferences.ts')
  assert.equal(readSidebarClosed(), false)
  store.set('jevra.sidebar.closed', '1')
  assert.equal(readSidebarClosed(), true)
  saveSidebarClosed(false)
  assert.equal(store.get('jevra.sidebar.closed'), '0')
  failWrites()
  assert.doesNotThrow(() => saveSidebarClosed(true))
  assert.equal(readSidebarClosed(), false)
})
