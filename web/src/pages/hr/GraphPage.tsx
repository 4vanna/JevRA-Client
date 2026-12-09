import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import styles from './GraphPage.module.css'
import { RecCard, ScenarioAnswer, type Card } from './GraphScenario'
import { ReplyCard, type Option, type Reply } from './GraphView'
import { SCENARIO_Q, scenarioGraph } from './scenarioData'
import { LevelAnswer } from './SkillLevel'
import { LEVEL, LEVEL_Q, type LevelResult } from './skillLevelData'
import { askChat, newConversation, type ChatGraph } from '../../services/chat'
import { ApiError, NetworkError } from '../../services/api'
import { clientsOfProjects, domainNames, domainsOfProjects, hasRelations, loadClientRelations, loadDomainRelations, loadGraph, loadJobRelations, loadNode, loadPersonRelations, loadProjectRelations, loadRelations, loadTeamRelations, loadTechRelations, localNeighbors, RELATION_KINDS, techCategories, type Relations } from '../../services/graph'
import { FALLBACK_TECH_CATEGORY } from '../../config/techCategories'
import { USE_MOCK_AUTH } from '../../config/api'
import { Icon } from '../../components/Icon'
import { useServiceQuery } from '../../hooks/useServiceQuery'

/* 인재 그래프 + 챗봇 (발표 시연용 시안)
   그래프: final_front/talent.html 2D 그래프를 public/graph 에 두고 iframe 으로 띄움.
   목업: 고정 질문 2개(추천 시나리오, 스킬셋 평균 비교)는 고정 답변, 나머지는 그래프 iframe 의 챗봇 목업 API(public/graph/api.js)가 답함.
   ponytail: 실제 Jev·추천 API 붙일 때 ask() 의 답변 고르기만 교체 */

type Message = { role: 'user' | 'bot'; text?: string; scenario?: boolean; level?: LevelResult; reply?: Reply }
// 배경 노드를 눌러 불러온 관계. 관계 종류마다 LIMIT 개까지 모두 보여 준다 (서버에서 받은 것 + 배경 그래프에 있던 것)
type Item = { node: Relations['nodes'][number]; edge: Relations['edges'][number] }
type Kind = { name: string; total: number; items: Item[] }
type Rel = { id: string; type: string; label: string; kinds: Kind[]; loading: boolean; error?: boolean; chatGraph?: ChatGraph; parentId?: string; convId?: string }
// 대분류 하나: 그 분류의 기술·프로젝트. '그 외' 는 대신 나머지 대분류 노드들(subgroups)
type Group = { center: Item['node']; name: string; type: string; items: Item[]; subgroups?: Item[]; unit: string }
const LIMIT = 20, GROUP_MAX = 30, TOP_GROUPS = 8, HISTORY_MAX = 20, TRAIL = 5   // LIMIT: 종류당 보여 줄 이웃, GROUP_MAX: 대분류 하나에 펼칠 기술, TRAIL: 왼쪽에 보여 줄 최근 기록 수
const NODE_COLOR: Record<string, string> = {
  person: '#16a34a', proj: '#3f3f3f', tech: '#2f6fed', client: '#7c3aed',
  domain: '#db2777', job: '#0d9488', team: '#475569', role: '#b45309', tkind: '#1e3a8a', chat: '#0891b2',
}
const itemsOf = (r: Relations, center: string): Item[] => r.nodes.filter(n => n.id !== center).map(node => ({ node,
  edge: r.edges.find(e => (e.source === center && e.target === node.id) || (e.target === center && e.source === node.id)) ?? { source: center, target: node.id, type: '' } }))
const hasInGraph = (g: ChatGraph, id: string) => g.nodes.some(n => n.id === id) || Boolean(g.metrics && Object.hasOwn(g.metrics, id))
// 기록에서 앞뒤 두 항목이 서로 연결되어 있으면 선으로 잇는다 (산점도 회색·초록 점 클릭, 더블클릭 drill, 같은 대화 재질의 포함)
const related = (a: Rel, b: Rel) => {
  if (b.parentId === a.id || a.parentId === b.id) return true
  if (a.chatGraph && b.chatGraph && a.convId && a.convId === b.convId) {
    return b.chatGraph.nodes.some(n => n.role === 'result' && hasInGraph(a.chatGraph!, n.id))
  }
  return [a, b].some((x, i) => {
    const other = [b, a][i]
    if (x.chatGraph) return hasInGraph(x.chatGraph, other.id)
    return x.kinds.some(k => k.items.some(it => it.node.id === other.id))
  })
}

// 입력칸 placeholder 로 차례대로 타이핑되는 예시 질문 (그대로 입력하면 해당 기능이 동작)
// 지금 서버 챗봇이 답하는 질문만 (발표용 고정 질문 SCENARIO_Q·LEVEL_Q 는 예시에서 뺌, 입력하면 고정 답은 그대로)
const EXAMPLES = ['Java 쓰는 PL', '한국철도공사 프로젝트 해 본 사람', '5월에 투입 가능한 자바 개발자', '금융 도메인 인력 기술 구성']
const DEFAULT_PH = '찾는 인재 조건을 입력하세요'
// 입력이 비어 있는 동안 예시를 한 글자씩 쓰고, 잠시 보여준 뒤 다음 예시로
function useExamplePlaceholder(active: boolean) {
  const [ph, setPh] = useState(DEFAULT_PH)
  useEffect(() => {
    if (!active) return
    let n = 0, c = 0, t: number
    const tick = () => {
      const ex = EXAMPLES[n % EXAMPLES.length]
      if (c <= ex.length) { setPh(ex.slice(0, c++) || ' '); t = window.setTimeout(tick, 55) }
      else { t = window.setTimeout(() => { n++; c = 0; tick() }, 2200) }
    }
    t = window.setTimeout(tick, 600)
    return () => clearTimeout(t)
  }, [active])
  return active ? ph : DEFAULT_PH
}
// 고른 노드를 한 번 더 누르면 보내는 이어지는 질문 (사람은 프로젝트·기술·역할 이력, 프로젝트는 참여자, 나머지는 그 경험이 있는 사람)
const DRILL: Record<string, (n: { id: string; label: string }) => string> = {
  person: n => `${n.id} 참여 프로젝트와 보유 기술, 역할 이력 보여줘`,
  proj: n => `${n.label} 참여자들의 기술과 역할`,
}
export function GraphPage() {
  const frame = useRef<HTMLIFrameElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [waiting, setWaiting] = useState(false)
  const [sel, setSel] = useState<string | null>(null) // 시나리오에서 고른 사람 (그래프 ↔ 카드 공유)
  const [open, setOpen] = useState(false) // 처음엔 그래프만, 말풍선 버튼으로 채팅을 그래프 위에 띄움
  const [width, setWidth] = useState(400) // 왼쪽 손잡이로 넓혀 이력서 보기
  const [full, setFull] = useState<Card | null>(null) // 채팅창 전체로 크게 본 사람 카드
  const [customPending, setCustomPending] = useState<unknown>(null) // 되묻기 "기타 (직접 입력)" 선택 시 보관할 pending
  const [viewMode, setViewMode] = useState<'graph' | 'scatter'>('graph') // 산점도에서는 왼쪽 관계 히스토리를 숨겨 그래프와 엄격 구분
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const placeholder = useExamplePlaceholder(open && !input && !messages.length && !customPending) // 첫 질문 전까지만 예시
  // local: 배경 그래프는 Neo4j(서버). 받은 뒤 iframe 을 띄우고, iframe 은 parent.__JEVRA_GRAPH__ 를 읽음
  // 목업 모드는 data 가 null → iframe 이 자기 목업 데이터를 씀
  const graph = useServiceQuery(loadGraph)
  useEffect(() => { if (graph.data) Object.assign(window, { __JEVRA_GRAPH__: graph.data }) }, [graph.data])   // iframe 은 커밋 뒤에 불러오므로 그 전에 들어감
  const conversation = useRef(newConversation()) // 서버 챗봇 대화 (새 대화 버튼으로 새로)
  // 누른 노드 기록 (← → 로 다시 보기). 받은 이웃·보던 쪽까지 그대로 두어 서버를 다시 부르지 않음. open = 카드를 보이는지 (빈 곳 클릭·챗봇 질문 때 닫아도 기록은 남김)
  const [nav, setNav] = useState<{ list: Rel[]; at: number; open: boolean }>({ list: [], at: -1, open: false })
  const rel = nav.open ? nav.list[nav.at] ?? null : null
  const currentNavId = useRef<string | null>(null)
  useEffect(() => { currentNavId.current = nav.list[nav.at]?.id ?? null }, [nav])
  // 같은 노드면 그 기록을 갱신, 다른 노드면 지금 위치 뒤를 지우고 새로 더함 (최대 HISTORY_MAX)
  const setRel = (next: Rel | null | ((prev: Rel | null) => Rel | null)) => setNav(n => {
    const cur = n.open ? n.list[n.at] ?? null : null
    const r = typeof next === 'function' ? next(cur) : next
    if (!r) return { ...n, open: false }
    if (cur?.id === r.id) return { ...n, list: n.list.map((x, i) => i === n.at ? r : x) }
    const list = [...n.list.slice(0, n.at + 1), r].slice(-HISTORY_MAX)
    return { list, at: list.length - 1, open: true }
  })
  const relTurn = useRef(0) // 다른 노드를 누르면 이전 노드의 늦은 응답은 버림
  const answer = useRef<number | undefined>(undefined) // 답변 대기 타이머. 새 대화·화면 이탈 때 이전 답변이 끼어들지 않게 정리
  const turn = useRef(0) // 서버 챗봇 답도 같은 원칙: 새 대화·화면 이탈 뒤에 온 이전 답은 버림
  const frameReady = useRef(false) // iframe 준비 전(배경 그래프 로딩 중 포함) 온 결과 그래프는 보관했다가 준비되면 반영
  const pendingFrameMsg = useRef<Record<string, unknown> | null>(null)
  const graphSeq = useRef(0) // 새 대화·새 질문 이후 늦게 도착한 이전 관계 메시지는 iframe에서 무시
  const insetRef = useRef(0)
  useEffect(() => () => { clearTimeout(answer.current); turn.current++; relTurn.current++ }, [])
  useEffect(() => { if (graph.loading || graph.error) frameReady.current = false }, [graph.loading, graph.error])

  function sendGraph(msg: Record<string, unknown>, withSeq = true) {
    const payload = withSeq ? { ...msg, seq: ++graphSeq.current } : msg
    if (frameReady.current && frame.current?.contentWindow) {
      pendingFrameMsg.current = null
      frame.current.contentWindow.postMessage(payload, '*')
    } else {
      pendingFrameMsg.current = payload
    }
  }
  function flushFrame() {
    if (!frame.current?.contentWindow) return
    frameReady.current = true
    frame.current.contentWindow.postMessage({ type: 'inset', right: insetRef.current }, '*')
    if (pendingFrameMsg.current) {
      const next = pendingFrameMsg.current
      pendingFrameMsg.current = null
      frame.current.contentWindow.postMessage(next, '*')
    }
  }

  useEffect(() => { // 채팅창이 열리면 그래프를 살짝 왼쪽으로
    insetRef.current = open ? width : 0
    if (frameReady.current) frame.current?.contentWindow?.postMessage({ type: 'inset', right: insetRef.current }, '*')
  }, [open, width])
  const askRef = useRef<((text: string, chosen?: { option?: Option; pending?: unknown }, fromDrill?: boolean, drillPerson?: { id: string; label: string }) => void) | null>(null)   // 아래 ask 를 그래프 메시지 핸들러에서 최신으로 부름
  const flushRef = useRef(flushFrame)
  useEffect(() => { flushRef.current = flushFrame })
  useEffect(() => { // 그래프 → 챗봇: API 응답, 그래프에서 고른 노드, 고른 노드를 한 번 더 눌러 이어서 질문
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return
      if (e.data?.type === 'ready') { flushRef.current(); return }
      if (e.data?.type === 'reply') {
        setMessages(list => [...list, { role: 'bot', reply: e.data.reply as Reply }])
        setWaiting(false)
      }
      if (e.data?.type === 'pick') setSel(e.data.id)
      if (e.data?.type === 'view') setViewMode(e.data.mode === 'scatter' ? 'scatter' : 'graph')
      if (e.data?.type === 'expand') expandRef.current?.(e.data.id, e.data.nodeType, e.data.label)
      if (e.data?.type === 'drill') {
        setOpen(true)
        const drillPerson = e.data.nodeType === 'person' && e.data.id ? { id: String(e.data.id), label: String(e.data.label || e.data.id) } : undefined
        askRef.current?.(DRILL[e.data.nodeType]?.(e.data) ?? `${e.data.label} 경험 있는 사람`, undefined, true, drillPerson)
      }
    }
    addEventListener('message', on)
    return () => removeEventListener('message', on)
  }, [])
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight, behavior: 'smooth' }) }, [messages, waiting])

  function ask(text: string, chosen?: { option?: Option; pending?: unknown }, fromDrill = false, drillPerson?: { id: string; label: string }) {
    const q = text.trim()
    if (!q || waiting) return
    const nextChosen = chosen ?? (customPending ? { pending: customPending } : undefined)
    const parentId = fromDrill || nextChosen ? (currentNavId.current ?? undefined) : undefined
    const convId = conversation.current.id
    const explorePerson = drillPerson && !USE_MOCK_AUTH ? drillPerson : undefined
    setCustomPending(null)
    setMessages(list => [...list, { role: 'user', text: q }])
    setInput('')
    setWaiting(true)
    setSel(null)
    if (explorePerson) {
      // 사람 노드 더블 클릭: 챗봇 질의는 그대로 보내고, 그래프는 일반 노드 탐색(대분류 묶음)으로 펼친다
      void expandNode(explorePerson.id, 'person', explorePerson.label, true)
    } else {
      relTurn.current++   // 챗봇 결과가 그래프를 바꾸므로 노드 관계 표시는 닫음
      setRel(null)
    }
    const scenario = USE_MOCK_AUTH && q === SCENARIO_Q, level = USE_MOCK_AUTH && q === LEVEL_Q // 목업 모드에서만 고정 시연 답변
    if (!scenario && !level && USE_MOCK_AUTH) { // 목업 모드: iframe 의 목업 챗봇(api.js)이 답하고 'reply' 로 돌려줌
      sendGraph({ type: 'chat', question: q, ...nextChosen }, false)
      return
    }
    if (!scenario && !level) { // 서버 챗봇(AI 에이전트 → 백엔드 중계). 되묻기 보기·기타 직접 입력은 pending/option을 함께 보냄
      const people = (graph.data?.nodes ?? []).filter(n => n.m), mine = turn.current
      askChat(q, people, conversation.current, nextChosen).then(({ reply, graph }) => {
        if (mine !== turn.current) return
        if (!explorePerson || reply.compare) {
          sendGraph({ type: 'result', graph })   // 그래프는 iframe 이 그림 (로딩 중이면 준비되자마자 반영)
          if (graph.nodes.length) setRel({ id: `chat:${mine}:${Date.now()}`, type: 'chat', label: q, kinds: [], loading: false, chatGraph: graph, parentId, convId })
        }
        setMessages(list => [...list, { role: 'bot', reply }])
        if (reply.aggregates) widen()                 // 분포(트리맵)는 채팅창을 넓혀 크게
        else if (!full) restore()
      }, (error: unknown) => {
        if (mine !== turn.current) return
        let reply: Reply
        if (error instanceof ApiError) {
          if (error.status === 401) {
            reply = { type: 'notice', reason: 'UNAUTHORIZED' }
          } else if (error.code === 'CLIENT_RESOURCE_NOT_FOUND' || error.status === 404) {
            reply = { type: 'notice', reason: 'NOT_FOUND', message: error.message }
          } else if (error.code === 'CLIENT_VALIDATION_ERROR' || error.status === 400) {
            reply = { type: 'notice', reason: 'INVALID_INPUT', message: error.message }
          } else {
            reply = { type: 'notice', reason: error.code ?? 'TEMPORARY_ERROR', message: error.message }
          }
        } else if (error instanceof NetworkError) {
          reply = { type: 'notice', reason: error.timedOut ? 'TIMEOUT' : 'NETWORK_ERROR' }
        } else {
          console.error('챗봇 응답 처리 오류:', error)
          reply = { type: 'notice', reason: 'CLIENT_ERROR' }
        }
        setMessages(list => [...list, { role: 'bot', reply }])
      }).finally(() => { if (mine === turn.current) setWaiting(false) })
      return
    }
    answer.current = window.setTimeout(() => {
      if (scenario) sendGraph({ type: 'scenario', ...scenarioGraph }) // 그래프에 근거 줄기
      setMessages(list => [...list, scenario ? { role: 'bot', scenario: true } : { role: 'bot', level: LEVEL }])
      setWaiting(false)
    }, scenario ? 1800 : 1350)
  }
  function handleOption(option: Option, pending: unknown) {
    if (option.other) {
      setCustomPending(pending)
      requestAnimationFrame(() => inputRef.current?.focus())
      return
    }
    ask(option.label, { option, pending })
  }
  useEffect(() => { askRef.current = ask })

  // 배경 노드 클릭 → 관계 종류마다 이웃을 LIMIT 개까지 불러와 iframe 에 보냄. id 가 null 이면 선택 해제
  // 기술·프로젝트 이웃은 대분류·도메인·고객사 묶음 노드로 보여 준다 (누르면 그 묶음의 이웃만 펼침)
  const expandRef = useRef<((id: string | null, type: string, label: string) => void) | null>(null)
  const groups = useRef(new Map<string, Group>())   // 대분류 노드 ID → 누른 노드와 그 분류의 이웃 (서버를 다시 부르지 않고 펼침)
  function show(r: Rel) { // iframe: 그 노드를 가운데로, 주변에 보여 줄 이웃만
    const items = r.kinds.flatMap(k => k.items)
    sendGraph({
      type: 'relations', center: r.id, centerType: r.type, centerLabel: r.label,
      nodes: items.map(x => x.node), edges: items.map(x => x.edge), show: items.map(x => x.node.id),
    })
  }
  // 이웃 묶기 (묶음 노드를 누르면 그 묶음의 이웃만 펼침)
  // tech: 기술 분류 10개(+ '기타') · domain: 프로젝트 도메인 10개(다중 도메인 포함) · client: 고객사 (많은 TOP_GROUPS 곳 + '그 외')
  const projectClients = useMemo(() => graph.data ? clientsOfProjects(graph.data) : new Map<string, { id: string; label: string }>(), [graph.data])
  const projectDomains = useMemo(() => graph.data ? domainsOfProjects(graph.data) : new Map<string, string[]>(), [graph.data])
  type GroupMaps = { catMap?: Map<string, string>; domainMap?: Map<string, string> }
  function groupBy(center: Item['node'], list: Item[], how: 'tech' | 'domain' | 'client' | 'skillset' | 'role', { catMap, domainMap }: GroupMaps = {}): Kind {
    const keysOf = (it: Item): string[] => {
      if (how === 'tech') return [catMap?.get(it.node.id) ?? it.node.category ?? FALLBACK_TECH_CATEGORY]
      if (how === 'domain') {
        const ids = it.node.domainIds?.length ? it.node.domainIds : projectDomains.get(it.node.id) ?? []
        const names = [...new Set(ids.map(d => domainMap?.get(d) ?? it.node.domainLabels?.[d]).filter((x): x is string => Boolean(x)))]
        return names.length ? names : ['도메인 미상']
      }
      if (how === 'skillset') return it.node.skillsetNames?.length ? it.node.skillsetNames : ['스킬셋 미지정']
      if (how === 'role') return it.node.roleNames?.length ? it.node.roleNames : ['역할 미상']
      return [it.node.clientName ?? projectClients.get(it.node.id)?.label ?? '고객사 미상']
    }
    const by = new Map<string, Item[]>()
    for (const it of list) {
      for (const key of keysOf(it)) by.set(key, [...(by.get(key) ?? []), it])
    }
    const pf = graph.data?.nodes.find(n => n.id === center.id)?.pf ?? {}
    const order = (a: Item, b: Item) =>
      (how === 'tech' ? (b.node.proficiency ?? pf[b.node.id] ?? 0) - (a.node.proficiency ?? pf[a.node.id] ?? 0)
        : how === 'skillset' ? (b.node.level ?? 0) - (a.node.level ?? 0) : 0)
      || a.node.label.localeCompare(b.node.label)
    const prefix = { tech: 'tcat', domain: 'pcat', client: 'pcat', skillset: 'scat', role: 'rcat' }[how]
    const unit = { tech: '기술', domain: '프로젝트', client: '프로젝트', skillset: '구성원', role: '참여자' }[how]
    const type = { tech: 'tkind', domain: 'domain', client: 'client', skillset: 'job', role: 'role' }[how]
    const kindName = { tech: '기술 분류', domain: '도메인별 프로젝트', client: '고객사별 프로젝트', skillset: '스킬셋별 구성원', role: '역할별 참여자' }[how]
    const node = (id: string, label: string): Item => ({ node: { id, type, label }, edge: { source: center.id, target: id, type: 'GROUP' } })
    const all = [...by].sort((a, b) => b[1].length - a[1].length).map(([name, items]) => {
      const id = `${prefix}:${center.id}:${name}`
      groups.current.set(id, { center, name, type, items: [...items].sort(order), unit })
      return node(id, `${name} (${items.length})`)
    })
    // 분류·도메인·스킬셋·역할은 개수가 적당해 다 보여 주고, 고객사만 많으면 접음
    if (how !== 'client' || all.length <= TOP_GROUPS + 1) return { name: kindName, total: list.length, items: all }
    const rest = all.slice(TOP_GROUPS), restId = `${prefix}:${center.id}:__rest`
    const restItems = rest.flatMap(r => groups.current.get(r.node.id)!.items)
    groups.current.set(restId, { center, name: '그 외', type, items: restItems, subgroups: rest, unit })
    return { name: kindName, total: list.length, items: [...all.slice(0, TOP_GROUPS), node(restId, `그 외 ${rest.length}곳 (${restItems.length})`)] }
  }
  function openGroup(id: string) { // 대분류 노드: 그 분류의 이웃(GROUP_MAX 개까지) + 원래 노드
    const g = groups.current.get(id)
    if (!g) return false
    relTurn.current++
    const inner = g.subgroups ?? g.items.slice(0, GROUP_MAX)   // '그 외' 는 나머지 분류 노드, 나머지는 그 분류의 이웃
    const next: Rel = { id, type: g.type, label: `${g.center.label} › ${g.name}`, loading: false, kinds: [
      { name: `${g.name} ${g.unit}`, total: g.items.length, items: inner.map(it => ({ node: it.node, edge: { source: id, target: it.node.id, type: 'IN_CATEGORY' } })) },
      { name: g.center.label, total: 1, items: [{ node: g.center, edge: { source: id, target: g.center.id, type: 'HAS_CATEGORY' } }] },
    ] }
    setRel(next)
    show(next)
    return true
  }
  function mergeItems(primary: Item[], fallback: Item[]): Item[] {
    const seen = new Set(primary.map(it => it.node.id))
    return [...primary, ...fallback.filter(it => !seen.has(it.node.id))]
  }
  async function expandNode(id: string | null, type: string, label: string, focus = false) {
    if (id && openGroup(id)) return
    const mine = ++relTurn.current
    if (!id || USE_MOCK_AUTH || !hasRelations(type)) return setRel(null)
    const loading: Rel = { id, type, label, kinds: [], loading: true }
    setRel(loading)
    if (focus) show(loading)   // 기록에서 다시 불러올 때: 받기 전엔 그 노드만
    try {
      const center = { id, type, label }
      const list: Kind[] = []
      if (type === 'domain') {
        const { projects, people } = await loadDomainRelations(id)
        const projItems = itemsOf(projects, id)
        if (projItems.length) list.push(groupBy(center, projItems, 'client'))
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) list.push({ name: '참여 구성원', total: peopleItems.length, items: peopleItems.slice(0, LIMIT) })
      } else if (type === 'job') {
        const { people } = await loadJobRelations(id)
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) list.push(groupBy(center, peopleItems, 'skillset'))
      } else if (type === 'team') {
        const { people } = await loadTeamRelations(id)
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) list.push({ name: '소속 구성원', total: peopleItems.length, items: peopleItems.slice(0, LIMIT) })
      } else if (type === 'person') {
        // 직원 상세 API 1회 호출로 참여 프로젝트(다중 도메인·고객사), 통합 보유 기술(standardSkillId 우선), 직무, 소속 팀을 받는다.
        const [{ projects, skills, jobs, team }, catMap, domainMap] = await Promise.all([loadPersonRelations(id), techCategories(), domainNames()])
        const projItems = itemsOf(projects, id)
        if (projItems.length) list.push(groupBy(center, projItems, 'domain', { domainMap }))
        const skillItems = itemsOf(skills, id)
        if (skillItems.length) list.push(groupBy(center, skillItems, 'tech', { catMap }))
        const jobItems = itemsOf(jobs, id)
        if (jobItems.length) list.push({ name: '직무', total: jobItems.length, items: jobItems })
        const teamItems = itemsOf(team, id)
        if (teamItems.length) list.push({ name: '소속 팀', total: teamItems.length, items: teamItems })
      } else if (type === 'tech') {
        const [{ projects, people }, domainMap] = await Promise.all([loadTechRelations(id), domainNames()])
        const localProjs = graph.data ? itemsOf(localNeighbors(graph.data, id, 'proj'), id) : []
        const projItems = mergeItems(itemsOf(projects, id), localProjs)
        if (projItems.length) {
          const hasDomains = projItems.some(it => it.node.domainIds?.length || projectDomains.has(it.node.id))
          list.push(groupBy(center, projItems, hasDomains ? 'domain' : 'client', { domainMap }))
        }
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) list.push({ name: '보유·경험 구성원', total: peopleItems.length, items: peopleItems.slice(0, LIMIT) })
      } else if (type === 'client') {
        const [{ projects, people }, domainMap] = await Promise.all([loadClientRelations(id), domainNames()])
        const localProjs = graph.data ? itemsOf(localNeighbors(graph.data, id, 'proj'), id) : []
        const projItems = mergeItems(itemsOf(projects, id), localProjs)
        if (projItems.length) {
          const hasDomains = projItems.some(it => it.node.domainIds?.length || projectDomains.has(it.node.id))
          list.push(hasDomains ? groupBy(center, projItems, 'domain', { domainMap }) : { name: '프로젝트', total: projItems.length, items: projItems.slice(0, LIMIT) })
        }
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) list.push({ name: '참여 구성원', total: peopleItems.length, items: peopleItems.slice(0, LIMIT) })
      } else if (type === 'proj') {
        const [{ people, skills, clients, domains }, catMap, domainMap] = await Promise.all([loadProjectRelations(id), techCategories(), domainNames()])
        const localTechs = graph.data ? itemsOf(localNeighbors(graph.data, id, 'tech'), id) : []
        const skillItems = mergeItems(itemsOf(skills, id), localTechs)
        if (skillItems.length) list.push(groupBy(center, skillItems, 'tech', { catMap }))
        const peopleItems = itemsOf(people, id)
        if (peopleItems.length) {
          const hasRoles = peopleItems.some(it => it.node.roleNames?.length)
          list.push(hasRoles ? groupBy(center, peopleItems, 'role') : { name: '참여자', total: peopleItems.length, items: peopleItems.slice(0, LIMIT) })
        }
        const clientItems = itemsOf(clients, id)
        if (clientItems.length) list.push({ name: '고객사', total: clientItems.length, items: clientItems })
        const domainItems = itemsOf(domains, id)
        if (domainItems.length) list.push({ name: '도메인', total: domainItems.length, items: domainItems })
        // 참여 이력이 없는 프로젝트는 기존 그래프 노드 API로 보완
        if (!peopleItems.length && !clientItems.length && !domainItems.length) {
          const kinds = RELATION_KINDS.proj
          const [node, ...lists] = await Promise.all([loadNode(id, type), ...kinds.map(k => loadRelations(id, type, k, LIMIT))])
          for (let i = 0; i < kinds.length; i++) {
            const k = kinds[i]
            list.push({ name: k.name, total: node.counts[k.nodeType] ?? 0, items: itemsOf(lists[i], id).slice(0, LIMIT) })
          }
          const propDomains = Array.isArray(node.properties.domainIds) ? (node.properties.domainIds as string[]) : []
          const domainIds = propDomains.length ? propDomains : (projectDomains.get(id) ?? [])
          if (domainIds.length) {
            list.push({ name: '도메인', total: domainIds.length,
              items: domainIds.map(d => ({ node: { id: d, type: 'domain', label: domainMap?.get(d) ?? d }, edge: { source: id, target: d, type: 'IN_DOMAIN' } })) })
          }
        }
      }
      if (mine !== relTurn.current) return
      const next: Rel = { id, type, label, loading: false, kinds: list.filter(k => k.items.length) }
      setRel(next)
      show(next)
    } catch {
      if (mine === relTurn.current) setRel(prev => prev && { ...prev, loading: false, error: true })
    }
  }
  useEffect(() => { expandRef.current = expandNode })
  function goTo(at: number) { // 기록의 한 항목(노드·질문)으로. 다 받지 못한 노드 기록이면 다시 불러옴
    const r = nav.list[at]
    if (!r) return
    relTurn.current++
    setNav(n => ({ ...n, at, open: true }))
    if (r.chatGraph) {
      setSel(null)
      sendGraph({ type: 'result', graph: r.chatGraph })
      return
    }
    if (r.loading || r.error) return void expandNode(r.id, r.type, r.label, true)
    show(r)
  }
  function select(id: string) { // 카드 클릭 → 그래프에서 그 사람 근거 줄기 강조 (다시 누르면 해제)
    const next = sel === id ? null : id
    setSel(next)
    frame.current?.contentWindow?.postMessage({ type: 'scFocus', id: next }, '*')
  }
  const submit = (e: FormEvent) => { e.preventDefault(); ask(input) }
  // local: 크게 보기·분포 답 → 채팅창을 화면의 70%로 넓힘 (경력 기술서 MD·트리맵). 작게 보기·다른 답이면 원래 너비로
  const page = useRef<HTMLDivElement>(null), narrow = useRef<number | null>(null)
  function widen() { // 화면의 70%로 (원래 너비는 기억해 둠)
    if (narrow.current == null) narrow.current = width
    setWidth(w => Math.max(w, Math.round((page.current?.clientWidth ?? 0) * .7)))
  }
  function restore() {
    if (narrow.current != null) { setWidth(narrow.current); narrow.current = null }
  }
  function closeFull() {
    setFull(null)
    restore()
  }
  function expand(c: Card) { // 크게 보기: 그 사람 근거 줄기도 함께 강조
    widen()
    setFull(c)
    if (sel !== c.id) select(c.id)
  }
  function reset() {
    clearTimeout(answer.current)
    turn.current++
    relTurn.current++
    pendingFrameMsg.current = null
    setRel(null)
    setWaiting(false)
    setCustomPending(null)
    closeFull()
    setMessages([])
    setSel(null)
    setViewMode('graph')
    conversation.current = newConversation()
    sendGraph({ type: 'search', q: '' })
  }

  function drag(e: PointerEvent<HTMLDivElement>) { // 손잡이를 왼쪽으로 끌면 넓어짐 (포인터 캡처라 iframe 위에서도 이어짐)
    const h = e.currentTarget, page = h.closest(`.${styles.page}`)!.getBoundingClientRect()
    h.setPointerCapture(e.pointerId)
    h.onpointermove = ev => setWidth(Math.min(page.width - 24, Math.max(320, page.right - 12 - ev.clientX)))
    h.onpointerup = () => { h.onpointermove = null }
  }

  return (
    <div ref={page} className={styles.page}>
      {!graph.loading && !graph.error ? <iframe ref={frame} className={styles.graph} src="./graph/index.html" title="인재 관계 그래프" onLoad={flushFrame} />
        : <p className={styles.graph} role="status" style={{ display: 'grid', placeItems: 'center' }}>
          {graph.error ? '그래프를 불러오지 못했어요. 서버 연결을 확인해 주세요.' : '그래프를 불러오는 중…'}</p>}
      {viewMode !== 'scatter' && nav.list.length > 0 && (() => {
        // 최근 기록: 지금 보는 항목이 가운데쯤 오도록 TRAIL 개만 (위가 먼저 본 것)
        const from = Math.min(Math.max(0, nav.at - Math.floor(TRAIL / 2)), Math.max(0, nav.list.length - TRAIL))
        return (
          <div className={styles.side}>
            <div className={styles.navArrows}>
              <button type="button" aria-label="이전 기록" title="이전 기록" disabled={nav.at <= 0} onClick={() => goTo(nav.at - 1)}><Icon name="arrow-small-left" size={18} /></button>
              <button type="button" aria-label="다음 기록" title="다음 기록" disabled={nav.at >= nav.list.length - 1} onClick={() => goTo(nav.at + 1)}><Icon name="arrow-small-right" size={18} /></button>
            </div>
            <ol className={styles.trail} aria-label="최근 탐색 기록">
              {nav.list.slice(from, from + TRAIL).map((r, k) => {
                const at = from + k, on = !!rel && at === nav.at
                return (
                  <li key={at} className={k && related(nav.list[at - 1], r) ? styles.linked : ''}>
                    <button type="button" className={on ? styles.trailOn : ''} aria-current={on ? 'true' : undefined} onClick={() => goTo(at)}>
                      <i style={{ background: NODE_COLOR[r.type] }} title={`${r.label}(으)로 이동`} /><span>{r.label}</span>
                    </button>
                    {on && r.loading && <small>불러오는 중…</small>}
                    {on && r.error && <small>불러오지 못했어요 · <button type="button" className={styles.relRetry} onClick={() => expandNode(r.id, r.type, r.label, true)}>다시 시도</button></small>}
                  </li>
                )
              })}
            </ol>
          </div>
        )
      })()}
      <button className={`${styles.fab} ${open ? styles.fabHide : ''}`} onClick={() => setOpen(true)} aria-label="챗봇 열기" title="JevRA 어시스턴트">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12Z" /></svg>
      </button>
      <aside className={`${styles.chat} ${open ? styles.chatOpen : ''}`} style={{ width }} aria-label="인재 그래프 챗봇" aria-hidden={!open} inert={!open}>
        <div className={styles.handle} onPointerDown={drag} role="separator" aria-orientation="vertical" aria-label="채팅창 너비 조절" title="끌어서 너비 조절" />
        <header className={styles.chatHead}>
          <button className={styles.icon} onClick={reset} aria-label="새 대화" title="새 대화">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>
          </button>
          <button className={styles.icon} onClick={() => setOpen(false)} aria-label="챗봇 닫기" title="닫기">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </header>
        <div className={styles.log} ref={log} aria-live="polite">
          {!messages.length && (
            <div className={styles.empty}>
              <strong>어떤 인재를 찾고 있나요?</strong>
              <p>기술, 고객사, 프로젝트, 연차 조건으로 물어보세요.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? styles.user : styles.bot}>
              {m.text && <p>{m.text}</p>}
              {m.scenario ? <ScenarioAnswer sel={sel} onSelect={select} onExpand={expand} />
                : m.reply ? <ReplyCard r={m.reply} sel={i === messages.length - 1 ? sel : null} onSelect={select} onExpand={expand} onOption={handleOption} />
                : m.level && <LevelAnswer r={m.level} onExpand={expand} />}
            </div>
          ))}
          {waiting && <div className={`${styles.bot} ${styles.typing}`} role="status" aria-label="답변 작성 중"><i /><i /><i /></div>}
        </div>
        {full && (
          <div className={styles.fullView}>
            <button className={`${styles.icon} ${styles.shrink}`} onClick={closeFull} aria-label="작게 보기" title="작게 보기">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" /></svg>
            </button>
            <RecCard key={full.id} c={full} on={sel === full.id} onSelect={select} full />
          </div>
        )}
        {customPending != null && (
          <div className={styles.pendingBar} role="status">
            <span>되묻기에 직접 입력으로 답변 중</span>
            <button type="button" onClick={() => setCustomPending(null)}>취소</button>
          </div>
        )}
        <form className={styles.composer} onSubmit={submit}>
          <textarea ref={inputRef} rows={1} value={input} placeholder={customPending ? '원하는 조건이나 대상을 직접 입력해 주세요' : placeholder} aria-label="질문 입력"
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(input) } }} />
          <button className={styles.send} type="submit" disabled={!input.trim() || waiting} aria-label="전송" title="전송">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4Z" /></svg>
          </button>
        </form>
      </aside>
    </div>
  )
}
