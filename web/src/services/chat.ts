// 챗봇 질문 → 서버 POST /api/v1/chat (공개 응답: answer · clarify · notice)
// → 안쪽 모양(Answer: ai · details · names)으로 옮긴 뒤 그래프 화면의 응답 모양(Reply)과 iframe 그래프(조건·결과·펼친 정보 노드)로 바꿈
import { apiFetch } from './api'
import { getStandards } from './standards'
import type { Reply } from '../pages/hr/GraphView'
import { metricsFor, recommend, type Metrics, type Person } from '../pages/hr/skillLevelData'

// vague: 모호한 조건을 AI가 관련 표준 ID로 푼 것 (여러 ID → 그래프 노드 하나)
type Resolved = { text: string; field: string; standardIds: string[]; status: string; name?: string; names?: string[]; vague?: boolean }
// AI: 질문 기준. via 스킬셋·직무 → 스킬셋 축, via 기술 → 기술 프로젝트 이력 축 먼저 (없으면 null → 주력 스킬셋)
type Focus = { skillsetIds: string[]; names: string[]; via: string; skillIds?: string[]; skillNames?: string[]; memberSkillIds?: string[] }
type Ai = { branch?: 'people' | 'similar' | 'aggregate' | 'growth'; scope?: string; type: 'query' | 'clarify' | 'notice'; reason?: string; filters?: Record<string, unknown>; question?: string; options?: Reply['options']; pending?: unknown; focus?: Focus | null; intent?: string; limit?: number; expand?: string[]; view?: string; resolved?: Resolved[] }
type Project = { projectId: string; name: string | null; roleIds: string[]; skillIds: string[]; start: string | null; end: string | null; clientIds?: string[]; domainIds?: string[] }
type Detail = { employeeId: string; name: string | null; careerYears: number | null; skills: { skillId: string; name: string | null }[]; projects: Project[] }
// AI 조건별 적합도 (local/ai/score.py). 화면은 이 값으로 순위·카드 근거·산점도 축·분석 로그를 그린다
export type ScoreCond = { key: string; field: string; ids: string[]; label: string; kind: string; method: 'rule' | 'jev' | 'filter'; criterion?: string }
export type ScoreCell = {
  value: number | null; formula?: string; choice?: string; confidence?: number; question?: string; probabilities?: Record<string, number>
  evidence?: { projectId?: string; name?: string; start?: string | null; end?: string | null; weight?: number; careerYears?: number | null; availableFrom?: string | null; memberSkillIds?: string[] }[]
}
// rank = 순위, recommend = 추천도 1 - dist/√축 수 (축 없으면 null), dist = (1,1)까지 거리, axis = 축 값 P(적합), failed = 문턱 못 넘은 조건
export type ScoreRow = { employeeId: string; rank: number; recommend: number | null; axis: Record<string, number>; dist: number | null; failed: string[]; unknown: string[]; axisRaw: Record<string, number | string | null>; scores: Record<string, ScoreCell & { pairs?: { vs: string; p: number }[] }> }
export type JevCall = { condition: string; label: string; state: string; questions: Record<string, { instructions: string; criteria: Record<string, string> }>; response?: unknown; ms?: number; error?: string }
export type Score = {
  aggregate: string; rule: Record<string, unknown>; conditions: ScoreCond[]; ranked: ScoreRow[]; error?: string
  axes: { key: string; label: string; unit?: '건' | '연월' | '점수'; split?: boolean; sd?: number; noise?: number; snr?: number | null }[]   // split: 조건 하나를 경험량(년)·최근성으로 나눈 축
  prompts: { step: string; model?: string; system: string; user: string; response?: unknown; error?: string; ms?: number }[]
  jev: { model: string; calls: JevCall[] }
}
type Answer = { ai: Ai; details?: Detail[]; names?: Record<string, string>; score?: Score }

// ---- 서버 공개 응답 (Swagger ChatResponse) ----
type ServerProject = { projectId: string; name: string | null; start?: string | null; end?: string | null; roleIds?: string[]; skillIds?: string[]; clientIds?: string[]; domainIds?: string[] }
type ServerResult = {
  employeeId?: string; name?: string | null; careerYears?: number | null; memberSkillIds?: string[]; projects?: ServerProject[]   // 사람 찾기
  projectId?: string; domainIds?: string[]; requiredSkills?: { skillId: string; name: string }[]; participants?: { employeeId: string; name: string | null; roleIds?: string[] }[]   // 프로젝트 점검
}
type ServerResolved = { text: string; field: string; standardIds: string[]; status: string }
type ServerReply =
  | { type: 'answer'; status: 'OK' | 'PLANNED' | 'NO_TEAM'; message?: string | null; query?: { intent?: string; filters?: Record<string, unknown>; limit?: number; branch?: Ai['branch']; expand?: string[]; view?: string } | null
      resolved?: ServerResolved[]; results?: ServerResult[] | null; names?: Record<string, string> | null
      distribution?: { totalEmployees: number; skills: { id: string; name: string; count: number }[] } | null }
  | { type: 'clarify'; question: string; options: Reply['options']; pending: unknown }
  | { type: 'notice'; reason: string; message?: string }

/** 대화 하나. 서버가 대화 단위로 앞 질문을 이어서 해석하도록 같은 conversationId 와 지난 대화(history)를 보낸다. */
export type Conversation = { id: string; history: { role: 'user' | 'assistant'; text: string; query?: unknown }[] }
export const newConversation = (): Conversation => ({ id: crypto.randomUUID(), history: [] })
const HISTORY_MAX = 50, TEXT_MAX = 2000   // 서버 제한

// 사람 찾기 결과는 그대로, 프로젝트 점검 결과는 참여자마다 그 프로젝트를 이력으로 가진 사람으로 바꿈
function toDetails(results: ServerResult[], names: Record<string, string>): Detail[] {
  const people = new Map<string, Detail>()
  for (const r of results) {
    if (r.employeeId) {
      people.set(r.employeeId, { employeeId: r.employeeId, name: r.name ?? null, careerYears: r.careerYears ?? null,
        skills: (r.memberSkillIds ?? []).map(id => ({ skillId: id, name: names[id] ?? null })),
        projects: (r.projects ?? []).map(p => ({ projectId: p.projectId, name: p.name, roleIds: p.roleIds ?? [], skillIds: p.skillIds ?? [],
          start: p.start ?? null, end: p.end ?? null, clientIds: p.clientIds, domainIds: p.domainIds })) })
      continue
    }
    for (const who of r.participants ?? []) {
      const d = people.get(who.employeeId) ?? { employeeId: who.employeeId, name: who.name, careerYears: null, skills: [], projects: [] }
      d.projects.push({ projectId: r.projectId!, name: r.name ?? null, roleIds: who.roleIds ?? [], skillIds: (r.requiredSkills ?? []).map(s => s.skillId),
        start: null, end: null, domainIds: r.domainIds })
      people.set(who.employeeId, d)
    }
  }
  return [...people.values()]
}

function toAnswer(r: Extract<ServerReply, { type: 'answer' }>): Answer {
  const names = { ...r.names }
  for (const x of r.results ?? []) for (const s of x.requiredSkills ?? []) names[s.skillId] ??= s.name
  const filters = r.query?.filters ?? {}, ids = (k: string) => (filters[k] as string[] | undefined) ?? []
  const resolved = (r.resolved ?? []).map(x => {
    const list = x.standardIds.map(id => names[id] ?? id)
    return { ...x, name: list.join(', '), names: list }
  })
  return {
    // 분기·펼칠 것·보여 줄 방식: AI 가 query 안에 넣어 보낸다 (서버 Answer 에 따로 칸이 없어 query 로 중계됨)
    ai: { type: 'query', intent: r.query?.intent, filters, limit: r.query?.limit, resolved,
      branch: r.query?.branch, expand: r.query?.expand, view: r.query?.view,
      // 추천·산점도 기준: 물어본 기술이 있으면 기술 사용 이력, 아니면 스킬셋 (서버는 기준을 따로 주지 않음)
      focus: { skillsetIds: ids('skillsetIds'), skillIds: ids('skillIds'), memberSkillIds: ids('memberSkillIds'),
        names: resolved.filter(x => x.field === 'skillIds' || x.field === 'skillsetIds').map(x => x.text), via: ids('skillIds').length ? '기술' : '스킬셋' } },
    details: toDetails(r.results ?? [], names), names,
  }
}

const summaryOf = (r: ServerReply) => r.type === 'clarify' ? r.question : r.type === 'notice' ? r.message ?? r.reason
  : r.message ?? `결과 ${r.results?.length ?? 0}건`
type Node = { id: string; type: string; label: string; role: 'condition' | 'result' | 'expand'; rank?: number; tip?: string; rec?: boolean }
// metrics·focus: 산점도가 그대로 씀 (추천과 같은 값). metrics 는 전체 구성원 (회색 점)
export type ChatGraph = { nodes: Node[]; edges: { source: string; target: string; type: string }[]; metrics?: Record<string, Metrics>; focus?: Focus | null; conds?: ScoreCond[]; axes?: string[]; axisLabels?: Record<string, string>; noScatter?: boolean
  axisDefs?: Record<string, Record<string, unknown>>; basis?: string; lockGraph?: boolean }   // 성장 확인: 비교 산점도 축·설명, 관계 그래프 잠금   // noScatter: 축이 하나뿐 → 목록만

const KIND: Record<string, string> = { skillIds: 'tech', clientIds: 'client', domainIds: 'domain', projectIds: 'proj', roleIds: 'role',
  jobIds: 'job', skillsetIds: 'job', certificationIds: 'tech', teamIds: 'team' }
const FIELD_NAME: Record<string, string> = { skillIds: '기술', clientIds: '고객사', domainIds: '도메인', projectIds: '프로젝트', roleIds: '역할',
  jobIds: '직무', skillsetIds: '스킬셋', certificationIds: '자격증', teamIds: '팀', employeeName: '구성원' }
// 칩 색 = 그래프 노드·범례 색 (public/graph/index.html --n-*, REL). 칩은 제목 없이 색으로만 종류를 구분
const CHIP_COLOR: Record<string, string> = { clientIds: '#7c3aed', skillIds: '#2f6fed', domainIds: '#db2777', projectIds: '#3f3f3f',
  roleIds: '#b45309', jobIds: '#0d9488', skillsetIds: '#0d9488', certificationIds: '#2f6fed', teamIds: '#475569', period: '#0891b2' }
const EXPAND: Record<string, string> = { skill: 'tech', project: 'proj', role: 'role', domain: 'domain', client: 'client' }   // AI → 화면
const VIEW: Record<string, string> = { graph: 'graph', average: 'compare', aggregate: 'aggregate' }
// 추천 기준 = 산점도에 처음 보이는 두 축 (전체 구성원 평균 대비 z 합): 기술 질문은 기술 사용 프로젝트 수·경력, 아니면 스킬셋 수준·경력
export const recKeys = (f?: Focus | null) => f?.via === '기술' && f.skillIds?.length ? ['techProjects', 'techYears'] : ['level', 'years']
const REVIEW = new Set(['project_review', 'skill_distribution'])
const NO_RANK = new Set([...REVIEW, 'growth_check'])   // 성장 확인: 한 명 + 평균 비교 (추천 없음)
const PER = 3, EXPAND_MAX = 15, TOP = 10, AGG_MAX = 30   // 사람마다 펼칠 정보 3개, 그래프에는 여러 사람이 공유하는 것부터 15개 (api.js와 같음)

const recent = (ps: Project[]) => [...ps].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
const uniq = <T,>(xs: T[]) => [...new Set(xs)]

// people: 배경 그래프의 사람(지표·스킬셋별 수준). 질문 기준 스킬셋으로 지표를 계산해 추천 1명을 맨 앞으로, 산점도에도 같은 값
// chosen: 되묻기에서 고른 보기와 이어받을 상태 (AI가 다시 해석하지 않고 이어서 검색)
// conversation: 이 대화의 ID와 지난 대화. 답을 받으면 이번 질문·답을 history 에 더한다
export async function askChat(question: string, people: Person[], conversation: Conversation, chosen?: { option: unknown; pending: unknown }): Promise<{ reply: Reply; graph: ChatGraph }> {
  const r = await apiFetch<ServerReply>('/api/v1/chat', { method: 'POST',
    body: { conversationId: conversation.id, question, history: conversation.history.slice(-HISTORY_MAX), ...chosen } })
  conversation.history.push({ role: 'user', text: question.slice(0, TEXT_MAX) },
    { role: 'assistant', text: summaryOf(r).slice(0, TEXT_MAX), ...(r.type === 'answer' && r.query ? { query: r.query } : {}) })
  const none: ChatGraph = { nodes: [], edges: [] }
  if (r.type === 'clarify') return { reply: { type: 'clarify', question: r.question, options: r.options, pending: r.pending }, graph: none }
  if (r.type === 'notice') return { reply: { type: 'notice', reason: r.reason, message: r.message }, graph: none }
  if (r.status !== 'OK') return { reply: { type: 'notice', reason: r.status, message: r.message ?? undefined }, graph: none }
  if (r.distribution) {   // 전사 기술 분포: 서버가 센 그대로 막대(트리맵)로
    const total = r.distribution.totalEmployees
    return { reply: { type: 'query', label: '기술 분포', total, query: { searchType: r.query?.intent ?? 'skill_distribution', expand: ['tech'], view: 'aggregate', limit: r.query?.limit ?? 20 },
      resolved: [], results: [],
      aggregates: [{ kind: 'tech', field: '', name: '기술', items: r.distribution.skills.map(x => ({ id: x.id, label: x.name, n: x.count, pct: x.count / (total || 1) })) }] }, graph: none }
  }
  return fromAnswer(toAnswer(r), people)
}

// 안쪽 모양(Answer) → 화면 응답과 iframe 그래프
async function fromAnswer(a: Answer, people: Person[]): Promise<{ reply: Reply; graph: ChatGraph }> {
  const none: ChatGraph = { nodes: [], edges: [] }

  const names = a.names ?? {}, name = (id: string) => names[id] ?? id
  const conds = (a.ai.resolved ?? []).filter(r => r.status === 'linked' && KIND[r.field])
  let details = a.details ?? []
  const total = details.length
  const review = a.ai.branch ? a.ai.branch === 'aggregate' : REVIEW.has(a.ai.intent ?? '')   // 집계 목적: 순위·추천 없이 조건에 맞는 프로젝트에서 쓴 기술·역할을 셈
  const scores = metricsFor(people, a.ai.focus)
  // 순위: 조건별 Jev 적합도(차이가 큰 두 조건 축의 우상단 층 순서, 축이 하나면 그 적합 확률 순)가 있으면 그 순서, 없으면(AI 실패) 예전처럼 지표 z 합으로 추천 1명만
  const sc = a.score?.ranked?.length ? a.score : undefined
  let rec: string | null
  if (review || NO_RANK.has(a.ai.intent ?? '')) rec = null
  else if (sc) {
    const order = new Map(sc.ranked.map(r => [r.employeeId, r.rank]))
    details.sort((x, y) => (order.get(x.employeeId) ?? 1e9) - (order.get(y.employeeId) ?? 1e9))
    rec = sc.ranked[0].failed.length || sc.ranked[0].unknown.length ? null : sc.ranked[0].employeeId
    for (const r of sc.ranked) {   // 산점도 축 = 조건별 점수 (c0, c1 …)
      const vals = Object.entries(r.scores).filter((e): e is [string, ScoreCell & { value: number }] => e[1].value != null).map(([k, v]) => [k, v.value])
      scores[r.employeeId] = { ...scores[r.employeeId], ...Object.fromEntries(vals) }   // 축 값 = Jev P(적합) 원래 값 (카드 숫자와 같음)
    }
  } else {
    rec = recommend(details.map(d => d.employeeId), scores, recKeys(a.ai.focus))
    details.sort((x, y) => Number(y.employeeId === rec) - Number(x.employeeId === rec))   // 추천을 1순위로 (나머지는 검색 순서 그대로)
  }
  if (!review) details = details.slice(0, TOP)   // 추천은 상위 10명만 (카드·관계 그래프). 나머지 후보는 산점도 회색 점 (metrics 에 축 값은 있음)
  const today = new Date().toISOString().slice(0, 10)
  // 집계 범위 = 질문의 프로젝트·고객사·도메인 조건에 맞는 참여 (서버 상세에 고객사·도메인이 없으면 그 조건은 건너뜀 — 서버 변경 요청 대상) (끝난 프로젝트면 종료일이 지난 것만). 조건이 없으면 전부
  const f = a.ai.filters ?? {}, asked = (k: string) => (f[k] as string[] | undefined) ?? []
  const inScope = (p: Project) => (!asked('projectIds').length || asked('projectIds').includes(p.projectId))
    && (!asked('clientIds').length || !p.clientIds || p.clientIds.some(c => asked('clientIds').includes(c)))
    && (!asked('domainIds').length || !p.domainIds || p.domainIds.some(c => asked('domainIds').includes(c)))
    && (f.projectStatus === 'ended' ? !!p.end && p.end < today : f.projectStatus === 'ongoing' ? !p.end || p.end >= today : true)
  if (review) details = details.filter(d => d.projects.some(inScope)).map(d => ({ ...d, projects: d.projects.filter(inScope) }))
  const expand = uniq((a.ai.expand ?? (review ? ['skill', 'role'] : [])).map(e => EXPAND[e]).filter(Boolean))   // 펼칠 것: AI가 말한 것 또는 분기 기본값
  const view = review ? 'aggregate' : VIEW[a.ai.view ?? ''] ?? 'graph'

  // 조건 ID 하나를 사람 하나가 만족한 근거 프로젝트 (기술·역할·프로젝트만 상세에서 보임)
  const basis = (d: Detail, field: string, id: string) => d.projects.filter(p =>
    field === 'skillIds' ? p.skillIds.includes(id) : field === 'roleIds' ? p.roleIds.includes(id) : field === 'projectIds' && p.projectId === id)
  // 조건 노드: 표준 ID마다 하나. 단, 여러 ID로 풀린 기술(Spring 계열)은 질문 표현 하나로 (all = 그 노드가 대표하는 ID들)
  const condIds = conds.flatMap(c => {
    if (c.vague) {   // 모호한 조건: 가상 노드 없이, 그 조건으로 찾은 실제 노드 중 후보와 이어진 것만 (프로젝트 이름 그대로)
      const used = ['projectIds', 'skillIds'].includes(c.field) ? c.standardIds.filter(id => details.some(d => basis(d, c.field, id).length)) : c.standardIds
      const label = (id: string) => details.flatMap(d => d.projects).find(p => p.projectId === id)?.name ?? name(id)
      return used.map(id => ({ field: c.field, id, label: label(id), all: [id], family: false }))
    }
    if (c.field === 'skillIds' && c.standardIds.length > 1) return [{ field: c.field, id: c.standardIds[0], label: c.text, all: c.standardIds, family: true }]   // 기술 계열: 노드 하나
    const labels = c.names ?? (c.name ?? '').split(', ')   // 프로젝트는 ID마다 이름(names), 나머지는 이름을 쉼표로
    return c.standardIds.map((id, i) => ({ field: c.field, id, label: labels[i] || id, all: [id], family: false }))
  })
  // 기술은 보유기술(HAS_SKILL)로만 가진 사람도 검색됨(사람 단위) → 보유기술 이름도 근거로. 계열은 이름이 그 말로 시작하면
  const holds = (d: Detail, c: (typeof condIds)[number]) => c.field === 'skillIds' && d.skills.some(s => {
    const n = (s.name ?? '').toLowerCase(), l = c.label.toLowerCase()
    return c.family ? n.startsWith(l) : n === l
  })
  const linked = (d: Detail, c: (typeof condIds)[number]) =>
    !['skillIds', 'roleIds', 'projectIds'].includes(c.field) || c.all.some(id => basis(d, c.field, id).length) || holds(d, c)
  const condLabels = new Set(condIds.map(c => c.label.toLowerCase()))
  // 사람의 펼칠 정보 [노드 ID, 이름] (조건과 같은 이름은 빼서 같은 노드가 두 번 안 생기게)
  const related = (d: Detail, kind: string): [string, string][] => {
    const list: [string, string][] = kind === 'proj' ? recent(d.projects).map(p => [p.projectId, p.name ?? p.projectId])
      : kind === 'tech' && review ? uniq(d.projects.flatMap(p => p.skillIds)).map(s => [s, name(s)])   // 집계: 그 프로젝트에서 쓴 기술
      : kind === 'tech' ? d.skills.map(s => [s.skillId, s.name ?? s.skillId])   // 보유기술(MS…)은 배경에서 같은 이름의 기술 노드로 붙음
      : kind === 'role' ? uniq(recent(d.projects).flatMap(p => p.roleIds)).map(r => [`role:${r}`, name(r)])
      : kind === 'domain' || kind === 'client' ? uniq(recent(d.projects).flatMap(p => (kind === 'domain' ? p.domainIds : p.clientIds) ?? [])).map(x => [x, name(x)])
      : []
    return list.filter(([, label]) => !condLabels.has(label.toLowerCase()))
  }

  // 칩·근거 제목: 여러 표준으로 풀린 조건(프로젝트 11건, 금융 → 제1·제2금융)은 질문에 쓴 표현으로 짧게. 실제 근거는 basis.projects
  const short = (c: Resolved) => c.standardIds.length > 1 ? c.text : c.name ?? c.text
  const results = details.map(d => {
    const now = d.projects.find(p => p.start && p.start <= today && (!p.end || p.end >= today))
    return {
      employeeId: d.employeeId, label: d.name ?? d.employeeId, sub: d.careerYears != null ? `경력 ${d.careerYears}년` : '',
      reasons: conds.map(c => `${FIELD_NAME[c.field]} ${short(c)}`),
      chips: [],   // 조건은 모든 카드가 같아서 맨 위 "이렇게 이해했어요"에 한 번만 (색으로 종류 구분)
      basis: conds.map(c => {
        const ps = uniq(c.standardIds.flatMap(id => basis(d, c.field, id)))
        return { kind: FIELD_NAME[c.field], name: short(c), n: ps.length, projects: ps.slice(0, 3).map(p => p.name ?? p.projectId) }
      }),
      state: now ? `투입 중 · ${now.end ?? '종료일 미정'} 종료` : '대기 중',
      career: {
        projects: recent(d.projects).map((p, i) => ({ id: `${d.employeeId}-proj-${i}`, values: {
          프로젝트명: p.name ?? p.projectId, '수행 역할': p.roleIds.map(name).join(', '), 시작일: p.start ?? '', 종료일: p.end ?? '',
          '프로젝트 사용 기술': p.skillIds.map(name).join(', ') } })),
        skills: d.skills.map((s, i) => ({ id: `${d.employeeId}-skill-${i}`, values: { '보유 기술': s.name ?? s.skillId, 숙련도: '' } })),
      },
    }
  })
  const reply: Reply = {
    type: 'query', label: '사람 찾기', total,
    query: { searchType: a.ai.intent ?? 'employee_search', expand, view, limit: a.ai.limit ?? 10 },
    // 이렇게 이해했어요: 연결된 조건은 제목 없이 색으로 종류 구분 (그래프 노드 색과 같게), 못 찾은 건 회색 "확인 못 함"
    resolved: (a.ai.resolved ?? []).map(r => ({ text: r.text, field: r.field, status: r.status,
      name: r.status === 'linked' && r.standardIds.length > 1 ? r.text : r.name, color: CHIP_COLOR[r.field],
      kind: r.field === 'period' ? '기간' : FIELD_NAME[r.field] })),
    results, recommend: rec ?? undefined, score: sc,
  }

  if (view === 'compare') {   // 성장 확인: 관계 그래프 없이, 채팅의 평균 비교 차트와 같은 값으로 산점도 (회색 = 같은 기술·스킬셋 보유자, ◆ = 그 사람)
    const c = details[0] && compareOf(details[0], people, a.ai.focus, name)
    if (!c) return { reply, graph: none }
    reply.compare = c
    const skill = c.skillset.job === '보유기술'
    const metrics = Object.fromEntries([...c.holders, c.target].map(h => [h.id, { cmpX: h.years, cmpY: h.level }]))
    return { reply, graph: {
      nodes: [{ id: c.target.id, type: 'person', label: c.target.name ?? c.target.id, role: 'result', rank: 1, rec: true }], edges: [], metrics, axes: ['cmpY', 'cmpX'],
      axisDefs: { cmpX: { label: skill ? '총 경력(년)' : '직무별 경력(년)', step: 'auto' },
        cmpY: skill ? { label: c.skillset.name, grades: ['없음', '하', '중', '상'], from: 0, jitter: true }
          : { label: `${c.skillset.name} 수준`, grades: ['Lv.1', 'Lv.2', 'Lv.3', 'Lv.4', 'Lv.5'], from: 1, jitter: true } },
      basis: `비교 · ${c.target.name ?? c.target.id} (◆) vs ${c.skillset.name.replace(/ 숙련도$/, '')} 보유 구성원 ${c.holders.length}명 (회색)`, lockGraph: true } }
  }

  if (view === 'aggregate') {   // ponytail: 검색 결과(최대 20명) 안에서만 셈. 전사 집계는 BE 집계 쿼리가 생기면 교체
    // 기술은 표준 표의 종류(프로그래밍 언어·클라우드 …)로 묶음. 보유기술(MS…)은 ID가 달라 이름으로 찾음
    const kinds = new Map((await getStandards('skill').catch(() => [] as string[][])).flatMap(r => [[r[0], r[2]], [(r[1] ?? '').toLowerCase(), r[2]]]))
    reply.total = details.length
    reply.aggregates = (review ? expand : [expand[0] ?? 'tech']).map(kind => {   // 사람 수 = 그 기술·역할을 쓴 사람
      const count = new Map<string, { label: string; n: number }>()
      details.forEach(d => uniq(related(d, kind).map(x => x.join('\u0000'))).forEach(k => {
        const [id, label] = k.split('\u0000')
        count.set(id, { label, n: (count.get(id)?.n ?? 0) + 1 })
      }))
      return { kind, field: '', name: { tech: review ? '기술' : '보유 기술', proj: '프로젝트', role: '역할', domain: '도메인', client: '고객사' }[kind] ?? kind,
        items: [...count].sort((x, y) => y[1].n - x[1].n).slice(0, AGG_MAX).map(([id, c]) => ({ id, label: c.label, n: c.n, pct: c.n / (details.length || 1),
          group: kind === 'tech' ? kinds.get(id) ?? kinds.get(c.label.toLowerCase()) : undefined })) }
    })
    if (!review || details.length > TOP) return { reply, graph: none }   // 점검은 그래프도 (사람 ─ 그 프로젝트에서 쓴 기술·역할). 10명 넘으면(전사 분포) 막대만
  }

  const nodes = new Map<string, Node>(), edges: ChatGraph['edges'] = []
  const put = (n: Node) => { if (!nodes.has(n.id)) nodes.set(n.id, n) }
  // 노드 ID = 표준 ID (배경 그래프 services/graph.ts 와 같게 → iframe 이 같은 노드를 재사용). 역할은 배경에 없어 접두어
  const nid = (field: string, id: string) => field === 'roleIds' ? `role:${id}` : id
  condIds.forEach(c => put({ id: nid(c.field, c.id), type: KIND[c.field], label: c.label, role: 'condition' }))
  details.forEach((d, i) => {
    const pid = d.employeeId   // 카드 클릭(scFocus)이 employeeId로 노드를 찾음
    put({ id: pid, type: 'person', label: d.name ?? d.employeeId, role: 'result', rank: i + 1, tip: results[i].sub, rec: pid === rec })
    // 조건 ↔ 사람: 근거가 보이는 조건(기술·역할·프로젝트)은 근거가 있을 때만, 나머지(고객사·도메인 등)는 검색 조건이라 모두
    condIds.filter(c => linked(d, c))
      .forEach(c => edges.push({ source: pid, target: nid(c.field, c.id), type: c.field }))
  })
  const want = details.flatMap(d => expand.flatMap(kind => related(d, kind).slice(0, PER).map(([id, label]) => ({ pid: d.employeeId, id, label, kind }))))
  const shared = new Map<string, number>()
  want.forEach(w => shared.set(w.id, (shared.get(w.id) ?? 0) + 1))
  const keep = new Set([...shared].sort((x, y) => y[1] - x[1]).slice(0, EXPAND_MAX).map(([id]) => id))
  want.filter(w => keep.has(w.id)).forEach(w => {
    put({ id: w.id, type: w.kind, label: w.label, role: 'expand' })
    edges.push({ source: w.pid, target: w.id, type: w.kind })
  })
  return { reply, graph: { nodes: [...nodes.values()], edges, metrics: scores, focus: a.ai.focus, conds: sc?.conditions, axes: sc?.axes.map(x => x.key), axisLabels: sc && Object.fromEntries(sc.axes.map(x => [x.key, x.label])), noScatter: review || (!!sc && sc.axes.length < 2) } }
}

// 성장 확인: 그 사람의 기술 숙련도(보유기술 1~3) 또는 스킬셋 수준을 같은 것을 가진 구성원 전원과 비교 (x = 경력·직무별 경력)
// 기술을 안 물었으면 그 사람의 주력 스킬셋(직무별 경력이 가장 긴 것). ponytail: 비교 집단 = 전사 (팀·직무 기준은 미정)
function compareOf(d: Detail, people: Person[], f: Focus | null | undefined, name: (id: string) => string): Reply['compare'] | null {
  const me = people.find(p => p.id === d.employeeId)
  if (!me) return null
  const years = (p: Person) => p.m?.career ?? 0
  const ms = f?.memberSkillIds?.find(id => people.some(p => p.pf?.[id] != null))
  if (ms) {
    const holders = people.filter(p => p.pf?.[ms] != null).map(p => ({ id: p.id, years: years(p), level: p.pf![ms], grade: '' }))
    return { skillset: { id: ms, name: `${f?.names?.[0] ?? name(ms)} 숙련도`, job: '보유기술' },
      target: { id: me.id, name: d.name ?? me.id, years: years(me), level: me.pf?.[ms] ?? 0, grade: '' }, holders }
  }
  const ss = f?.skillsetIds?.find(id => me.ss?.[id]) ?? Object.entries(me.ss ?? {}).sort((x, y) => y[1][1] - x[1][1])[0]?.[0]
  if (!ss || !me.ss?.[ss]) return null
  const holders = people.filter(p => p.ss?.[ss]).map(p => ({ id: p.id, years: p.ss![ss][1], level: p.ss![ss][0], grade: '' }))
  return { skillset: { id: ss, name: name(ss), job: '스킬셋' }, target: { id: me.id, name: d.name ?? me.id, years: me.ss[ss][1], level: me.ss[ss][0], grade: '' }, holders }
}
