import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'

function load(relative, globals = {}, requireModule = () => {}, extension = 'ts') {
  const exports = {}
  const fileName = `${relative}.${extension}`
  const source = readFileSync(new URL(`../src/${fileName}`, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023, jsx: ts.JsxEmit.ReactJSX },
  })
  vm.runInNewContext(outputText, { exports, URLSearchParams, ...globals, require: requireModule })
  return exports
}

const element = (type, props) => ({ type, props })
const jsxRuntime = { jsx: element, jsxs: element }

test('Escape closes the focused row menu without closing the profile menu or moving focus to it', () => {
  const document = new EventTarget()
  const closed = []
  const cleanups = []
  const open = (name, closeOnOutsideEscape) => {
    const anchor = new EventTarget()
    anchor.focus = () => { document.activeElement = anchor }
    const panel = new EventTarget()
    const item = { focus() { document.activeElement = this } }
    panel.querySelectorAll = () => [item]
    const react = {
      useRef: current => ({ current: current ?? panel }),
      useEffect: effect => cleanups.push(effect()),
      useLayoutEffect() {},
    }
    const { Menu } = load('components/Menu', { document }, module => ({
      react, 'react/jsx-runtime': jsxRuntime, './Menu.module.css': { default: {} },
    })[module], 'tsx')
    Menu({ anchor, onClose: () => closed.push(name), closeOnOutsideEscape })
    assert.equal(document.activeElement, item)
    return { anchor, panel }
  }
  const pressEscape = target => {
    const event = new Event('keydown', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'key', { value: 'Escape' })
    target.dispatchEvent(event)
    if (!event.cancelBubble) document.dispatchEvent(event)
    return event
  }

  const profile = open('profile', true)
  const row = open('row', false)
  assert.equal(pressEscape(row.panel).defaultPrevented, true)
  assert.deepEqual(closed, ['row'])
  assert.equal(document.activeElement, row.anchor)
  assert.equal(pressEscape(new EventTarget()).defaultPrevented, false)
  assert.deepEqual(closed, ['row', 'profile'])
  assert.equal(document.activeElement, profile.anchor)
  cleanups.forEach(cleanup => cleanup?.())
})

test('selecting the current pager number keeps the current item and navigation history', () => {
  const { Pager } = load('components/Pager', {}, module => ({
    './Icon': {}, 'react/jsx-runtime': jsxRuntime, './Pager.module.css': { default: {} },
  })[module], 'tsx')
  const changes = []
  const view = Pager({ page: 2, pages: 3, onPage: next => changes.push(next) })
  const [, numbered, next] = view.props.children[1].props.children
  numbered[1].props.onClick()
  assert.deepEqual(changes, [])
  numbered[0].props.onClick()
  next.props.onClick()
  assert.deepEqual(changes, [1, 3])
})

test('form-wide single flight skips competing actions and unlocks after success or rejection', async () => {
  const actions = []
  const react = { useRef: current => ({ current }), useState: value => [value, next => actions.push(next)] }
  const { useSingleFlight } = load('hooks/useSingleFlight', {}, () => react)
  const form = useSingleFlight()
  const detail = useSingleFlight()
  const { promise, resolve } = Promise.withResolvers()
  const download = form.run('download', () => promise)
  await form.run('import', () => assert.fail('overlapping import'))
  await form.run('submit', () => assert.fail('overlapping submit'), () => assert.fail('validation during download'))
  await detail.run('retry', async () => {})
  resolve()
  await download
  await form.run('submit', () => assert.fail('invalid submit'), () => false)
  await assert.rejects(form.run('save', async () => { throw new Error('fixture') }), /fixture/)
  await form.run('import', async () => {})
  assert.deepEqual(actions, ['download', 'retry', null, null, 'save', null, 'import', null])
})

test('search-param patches preserve unrelated and repeated keys and use the requested history mode', () => {
  const initial = new URLSearchParams('fileId=f1&tag=a&tag=b&scenario=retry-error&page=2')
  const writes = []
  const router = { useSearchParams: () => [initial, (update, options) => writes.push([update(initial).toString(), options.replace])] }
  const { useSearchParamPatch } = load('hooks/useSearchParamPatch', {}, () => router)
  const [params, patch] = useSearchParamPatch()
  patch({ scenario: null, page: '3' }, 'push')
  patch({ group: 'new', page: '1' }, 'replace')
  assert.deepEqual(writes, [
    ['fileId=f1&tag=a&tag=b&page=3', false],
    ['fileId=f1&tag=a&tag=b&scenario=retry-error&page=1&group=new', true],
  ])
  assert.equal(params.toString(), 'fileId=f1&tag=a&tag=b&scenario=retry-error&page=2')
})

test('polling is delayed, uses the requested timer mode and cancels that timer', () => {
  const timers = []
  const calls = []
  const set = mode => (check, delay) => { timers.push({ mode, check, delay }); return timers.length }
  const { startPolling } = load('domain/polling', {
    setTimeout: set('once'), setInterval: set('interval'),
    clearTimeout: id => calls.push(['clearTimeout', id]), clearInterval: id => calls.push(['clearInterval', id]),
  })
  const stopTimeout = startPolling(() => calls.push('file'), 10_000, 'once')
  const stopInterval = startPolling(() => calls.push('notice'), 30_000, 'interval')
  assert.deepEqual(timers.map(({ mode, delay }) => [mode, delay]), [['once', 10_000], ['interval', 30_000]])
  assert.deepEqual(calls, [])
  timers.forEach(({ check }) => check())
  stopTimeout()
  stopInterval()
  assert.deepEqual(calls, ['file', 'notice', ['clearTimeout', 1], ['clearInterval', 2]])
})

test('a notice response for a removed user cannot stop the next user’s checks', async () => {
  class CareerNotLinkedError extends Error {}
  const old = Promise.withResolvers()
  const calls = []
  const watchers = new Map()
  let currentUser = 'old'
  const ref = { current: () => {} }
  const cleanups = []
  const react = {
    useRef: () => ref,
    useState: value => [value, () => {}],
    useEffect: effect => cleanups.push(effect()),
  }
  const career = {
    CareerNotLinkedError,
    getRevisionNotices() {
      calls.push(currentUser)
      return currentUser === 'old' ? old.promise : Promise.resolve([])
    },
    watchRevisionNotices(callback) {
      const userId = currentUser
      watchers.set(userId, callback)
      return () => watchers.delete(userId)
    },
  }
  const { useRevisionNotices } = load('hooks/useRevisionNotices', {
    document: { addEventListener() {}, removeEventListener() {} },
  }, name => ({
    react,
    'react-router-dom': { useLocation: () => ({ pathname: '/' }) },
    '../services/career': career,
  })[name])

  useRevisionNotices('old')
  cleanups[0]()
  currentUser = 'new'
  useRevisionNotices('new')
  old.reject(new CareerNotLinkedError())
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(watchers.has('old'), false)
  watchers.get('new')()
  assert.deepEqual(calls, ['old', 'new', 'new'])
  cleanups[2]()
  assert.equal(watchers.size, 0)
})

test('particles retain the existing object and subject rules and level suffixes', () => {
  const { withObject, subjectParticle, directionParticle } = load('domain/koreanParticles')
  const samples = [
    ['', '를', '가'], ['한글', '한글을', '이'], ['하', '하를', '가'], ['하 ', '하 를', '가'],
    ['상 ', '상 를', '이'], ['Django', 'Django를', '가'], ['Python ', 'Python 를', '이'],
    ['1', '1를', '이'], ['2', '2를', '가'], ['9', '9를', '가'],
  ]
  for (const [input, object, subject] of samples) {
    assert.equal(withObject(input), object)
    assert.equal(subjectParticle(input), subject)
  }
  for (const [input, expected] of [['없음', '으로'], ['하', '로'], ['중', '으로'], ['상', '으로'], ['길', '로'], ['Lv.1', '로']]) {
    assert.equal(directionParticle(input), expected)
  }
  assert.equal(directionParticle('NaN', '으로'), '으로')
})

test('shared timestamp styles match the former local outputs and handle invalid values', () => {
  const { formatCareerDateTime } = load('domain/careerDates')
  const value = '2026-12-10T02:04:05Z'
  const date = new Date(value)
  assert.equal(formatCareerDateTime(value, 'medium'), new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(date))
  assert.equal(formatCareerDateTime(value, 'full'), date.toLocaleString('ko-KR'))
  assert.equal(formatCareerDateTime(value), date.toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }))
  for (const missing of ['bad', '', null, undefined]) {
    assert.equal(formatCareerDateTime(missing, 'medium', '저장 일시 없음'), '저장 일시 없음')
  }
  assert.equal(formatCareerDateTime('bad', 'full'), new Date('bad').toLocaleString('ko-KR'))
})

test('desktop detection recognizes the packaged Electron UA and rejects browser UAs', () => {
  const electron = userAgent => load('domain/desktop', { navigator: { userAgent } }).isElectron()
  assert.equal(electron('Mozilla/5.0 (Macintosh) Chrome/140.0 Electron/45.3.1 Safari/537.36'), true)
  assert.equal(electron('Mozilla/5.0 (Macintosh) Chrome/140.0 Safari/537.36'), false)
  assert.equal(electron('Mozilla/5.0 ElectronExample'), false)
  assert.equal(load('domain/desktop').isElectron(), false)
})
