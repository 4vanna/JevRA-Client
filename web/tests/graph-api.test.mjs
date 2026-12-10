import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const dir = new URL('../public/graph/', import.meta.url)
const html = fs.readFileSync(new URL('index.html', dir), 'utf8')

function iframe() {
  const requests = []
  const messages = []
  const listeners = new Map()
  const frames = []
  const mediaListeners = new Map()
  let dark = false
  const parent = { postMessage: data => messages.push(data) }
  const context2d = new Proxy({ measureText: text => ({ width: text.length * 7 }) }, {
    get: (target, key) => target[key] ?? (() => {}),
  })
  const elements = new Map()
  const element = key => {
    if (!elements.has(key)) elements.set(key, {
      style: {}, dataset: { v: key.includes('"scatter"') ? 'scatter' : 'graph' },
      clientWidth: 960, clientHeight: 720, getContext: () => context2d, setAttribute() {},
    })
    return elements.get(key)
  }
  const context = vm.createContext({
    parent, devicePixelRatio: 1, performance, setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    ResizeObserver: class { observe() {} },
    getComputedStyle: () => ({
      getPropertyValue: name => {
        if (name === '--graph-node-proj-dark') return dark ? '#ffffff' : ''
        if (name.endsWith('-dark')) return ''
        if (name === '--graph-node-proj') return '#3f3f3f'
        return name === '--scatter-recommendation' && dark ? '#eeeeee' : '#112233'
      },
    }),
    matchMedia: () => ({ addEventListener: (type, listener) => mediaListeners.set(type, listener) }),
    addEventListener: (type, listener) => listeners.set(type, listener),
    requestAnimationFrame: listener => frames.push(listener),
    document: {
      querySelector: element, getElementById: id => element('#' + id),
      querySelectorAll: () => [element('#view button[data-v="graph"]'), element('#view button[data-v="scatter"]')],
      fonts: { load() {} },
    },
  })
  vm.runInContext('window = globalThis', context)
  const evaluate = code => vm.runInContext(code, context)
  for (const [, source, code] of html.matchAll(/<script(?: src="([^"]+)")?>([\s\S]*?)<\/script>/g)) {
    if (source) requests.push(source)
    evaluate(source ? fs.readFileSync(new URL(source, dir), 'utf8') : code)
  }
  return {
    requests, messages, element,
    send: (data, source = parent) => listeners.get('message')({ source, data }),
    read: expression => JSON.parse(evaluate(`JSON.stringify(${expression})`)),
    draw: () => frames.shift()(),
    setDark() { dark = true; mediaListeners.get('change')() },
  }
}

const background = {
  nodes: [
    { id: 'E01', l: 'Engineer A', t: 'person', g: [], m: { years: 2, level: 1 } },
    { id: 'E02', l: 'Engineer B', t: 'person', g: [], m: { years: 5, level: 2 } },
    { id: 'P01', l: 'Delivery Portal', t: 'proj', g: [] },
  ],
  links: [0, 2, 1],
  groups: [{ key: 'group', labels: [] }, { key: 'kind', labels: [] }],
}

test('iframe loads only packaged renderer scripts and becomes ready after parent init', () => {
  const a = iframe()
  assert.deepEqual(a.requests, ['d3.min.js', 'brand-icons.js'])
  assert.deepEqual(a.messages, [])
  a.send({ type: 'init', graph: background }, {})
  assert.deepEqual(a.messages, [])
  a.send({ type: 'init', graph: background })
  assert.deepEqual(a.messages.map(m => m.type), ['ready'])
  a.draw()
  assert.deepEqual(a.read('G.nodes.map(n => n.id)'), ['E01', 'E02', 'P01'])
  assert.deepEqual(a.read('G.adj.E01.map(n => n.id)'), ['P01'])
  assert.equal(a.read('themedColor(nodeColor(G.byId.P01))'), '#3f3f3f')
  a.setDark()
  a.draw()
  assert.equal(a.read('themedColor(nodeColor(G.byId.P01))'), '#ffffff')
})

test('server results, computed scatter metrics, relations and stale sequence handling work independently', () => {
  const a = iframe()
  a.send({ type: 'init', graph: background })
  const graph = {
    nodes: [
      { id: 'E01', type: 'person', label: 'Engineer A', role: 'result', rank: 1, rec: true },
      { id: 'P01', type: 'proj', label: 'Delivery Portal', role: 'condition' },
    ],
    edges: [{ source: 'E01', target: 'P01' }],
    metrics: { E01: { years: 4, level: 2 }, E03: { years: 8, level: 4 } },
    extraPoints: [{ id: 'E03', label: 'Engineer C' }],
  }
  a.send({ type: 'result', seq: 2, graph })
  a.draw()
  assert.equal(a.read('G.active.length'), 1)
  assert.equal(a.messages.at(-1).mode, 'graph')
  a.element('#view button[data-v="scatter"]').onclick()
  a.draw()
  assert.equal(a.messages.at(-1).mode, 'scatter')
  assert.deepEqual(a.read('G.sc.axes.recRaw'), [4, 2])
  assert.deepEqual(a.read('G.sc.axes.mean'), [6, 3])
  assert.equal(a.read('G.byId.E02.hidden'), true)
  assert.equal(a.read('nodeColor(G.byId.E01)'), '#112233')
  a.setDark()
  a.draw()
  assert.equal(a.read('nodeColor(G.byId.E01)'), '#eeeeee')
  a.send({ type: 'search', seq: 1, q: '' })
  assert.equal(a.messages.at(-1).mode, 'scatter')
  a.send({ type: 'relations', seq: 3, center: 'E01', show: ['S01'],
    nodes: [{ id: 'S01', type: 'tech', label: 'TypeScript' }], edges: [{ source: 'E01', target: 'S01' }] })
  a.draw()
  assert.equal(a.messages.at(-1).mode, 'graph')
  assert.equal(a.read('G.focusNode.id'), 'E01')
  assert.deepEqual(a.read('G.adj.E01.map(n => n.id)'), ['P01', 'S01'])
})
