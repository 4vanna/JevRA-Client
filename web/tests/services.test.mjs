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
  const cache = new Map()
  const context = vm.createContext({ localStorage, structuredClone, crypto, console })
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
  const services = Object.fromEntries(['auth', 'users', 'career', 'standards', 'reviews', 'files', 'profile']
    .map(name => [name, load(`services/${name}.ts`)]))
  return { ...services, load, store, failWrites: () => { failWrites = true } }
}

const project = { projects: [{ id: 'entry', values: { 프로젝트명: '테스트 프로젝트', 고객사: 'TEST', '수행 역할': '개발' } }] }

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
  await a.users.updateUser('u1', { ...users[0], pm: true })
  assert.equal((await a.users.getUsers())[0].pm, true)
  await a.users.updateUser('u1', null)
  assert.equal((await a.users.getUsers()).length, 0)
})

test('submit, revision, approval and application preserve the same submission and its normalized content', async () => {
  const a = app()
  await a.career.submitDirectCareer('employee', project)
  let item = (await a.career.getCareer('employee')).submissions[0]
  const id = item.id
  assert.equal(item.status, 'pending')
  assert.equal((await a.career.getManagerQueue()).length, 1)
  assert.equal((await a.career.getAppliedCandidates()).length, 0)
  await assert.rejects(a.career.updateSubmission('employee', id, 'applied'))
  await a.career.updateSubmission('employee', id, 'revision', '보완 필요')
  await a.career.submitDirectCareer('employee', project, id)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 1)
  await a.career.updateSubmission('employee', id, 'approved')
  item = await a.career.updateSubmission('employee', id, 'applied')
  assert.equal(item.normalized.projects[0].values.프로젝트명, '테스트 프로젝트')
  assert.equal((await a.career.getAppliedCandidates())[0].project, '테스트 프로젝트')
  item.normalized.projects[0].values.프로젝트명 = 'view edit'
  assert.equal((await a.career.getSubmission('employee', id)).normalized.projects[0].values.프로젝트명, '테스트 프로젝트')
})

test('standard registration, profile changes and file submission survive subsequent reads', async () => {
  const a = app()
  const id = await a.standards.createStandard('company', ['테스트 회사', '테스트 법인', 'TEST', ''])
  assert.equal((await a.standards.getStandards('company'))[0][0], id)
  await assert.rejects(a.standards.createStandard('company', ['테스트 회사', '테스트 법인', '', '']))
  await a.profile.updateProfile('employee', ['테스트 팀'], '사유')
  assert.equal((await a.profile.getProfile('employee')).values[0], '테스트 팀')
  await a.career.submitFileCareer('employee', { name: 'test.md', size: 123 })
  assert.equal((await a.career.getCareer('employee')).submissions[0].name, 'test.md')
})

test('service failures reject and do not report successful writes', async () => {
  const a = app()
  a.failWrites()
  await assert.rejects(a.career.submitDirectCareer('employee', project), /Storage unavailable/)
  await assert.rejects(a.standards.createStandard('company', ['테스트 회사', '법인', '', '']), /Storage unavailable/)
  await assert.rejects(a.profile.updateProfile('employee', ['팀'], ''), /Storage unavailable/)
  assert.equal((await a.career.getCareer('employee')).submissions.length, 0)
  await assert.rejects(a.reviews.submitReview('missing', 'S1', ''), /Missing review/)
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
