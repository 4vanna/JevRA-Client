import { koreaToday } from '../domain/koreaDate'
import { graphNodeColor } from '../domain/graphNodeColor'
// 챗봇 질문 → 서버 POST /api/v1/chat (공개 응답: answer · clarify · notice)
// → 안쪽 모양(Answer: ai · details · names · score · evidence · compare · distribution)으로 옮긴 뒤
//   그래프 화면의 응답 모양(Reply)과 iframe 그래프(조건·결과·펼친 정보 노드·산점도)로 바꿈
import { apiFetch } from './api'
import { loadPersonRelations, memberSkillStandards } from './graph'
import { getStandards } from './standards'
import type { Reply } from '../pages/hr/GraphView'
import type { CompareAverage, CompareBasis, Holder, Metrics, Person } from '../pages/hr/skillLevelData'

// vague: 모호한 조건을 AI가 관련 표준 ID로 푼 것 (여러 ID → 그래프 노드 하나)
type Resolved = { text: string; field: string | null; standardIds: string[]; status: string; name?: string; names?: string[]; vague?: boolean }
// AI: 질문 기준. via 스킬셋·직무 → 스킬셋 축, via 기술 → 기술 프로젝트 이력 축 먼저 (없으면 null → 주력 스킬셋)
type Focus = { skillsetIds: string[]; names: string[]; via: string; skillIds?: string[]; skillNames?: string[]; memberSkillIds?: string[] }
type Ai = {
  branch?: 'people' | 'similar' | 'aggregate' | 'growth'; scope?: string; type: 'query' | 'clarify' | 'notice'
  reason?: string; filters?: Record<string, unknown>; target?: Record<string, unknown>
  question?: string; options?: Reply['options']; pending?: unknown; focus?: Focus | null
  intent?: string; limit?: number; expand?: string[]; view?: string; resolved?: Resolved[]
}
type Project = { projectId: string; name: string | null; roleIds: string[]; skillIds: string[]; start: string | null; end: string | null; clientIds?: string[]; domainIds?: string[] }
type Detail = {
  employeeId: string; name: string | null; careerYears: number | null; availableFrom?: string | null
  jobIds?: string[]; skillsetIds?: string[]; skills: { skillId: string; name: string | null }[]; projects: Project[]
}

// AI 조건별 평가 (JevRA-AI evaluate.py, 룰베이스 #173). 화면은 이 값으로 순위·카드 근거·산점도 축을 그린다
// scores: 조건마다 0~1 축 값. 일반 조건 = 등급(하 0~⅓·중 ⅓~⅔·상 ⅔~1) + 같은 등급 안 관련 프로젝트 수, 경력 = 후보 중 최대 대비, 투입 가능 = 1·0
// detail: 조건마다 등급·관련 프로젝트 수 (경력·투입 가능 조건에는 없음)
export type ScoreCond = { key: string; field?: string; ids?: string[]; label: string; kind: string; method?: 'rule' | 'jev' | 'filter'; criterion?: string }
export type ScoreRow = {
  employeeId: string; rank: number | null; recommended?: boolean; recommend?: number | null
  scores: Record<string, number | null>
  detail?: Record<string, ScoreDetail>
}
export type ScoreDetail = { grade: string; rows: number }
export type ScoreAxisStat = { key: string; sd: number; snr: number | null; axis: boolean }
export type Score = {
  conditions: ScoreCond[]
  rows: ScoreRow[]
  axes: string[]
  axisStats?: ScoreAxisStat[]
  notes?: string[]
}

type ServerEvidenceNode = { type: string; id: string; name: string; source?: string }
type ServerEvidence = { employeeId: string; profileStatus?: 'available' | 'missing'; nodes?: ServerEvidenceNode[]; notes?: string[] }
type ServerUnapplied = { field: string; reason: string }
type ServerCompareHolder = { id?: string | null; name?: string | null; years?: number | null; level?: number | null; grade?: string | null }
type ServerCompare = {
  status?: 'OK' | 'NOT_ENOUGH'; message?: string | null; basis?: CompareBasis
  skillset?: { id: string; jobId?: string | null; name?: string | null } | null
  target?: ServerCompareHolder | null; holders?: ServerCompareHolder[] | null
  average?: { level?: number | null; years?: number | null } | null
}
type ServerDistItem = { id: string; name: string; count: number; group?: string | null }
type ServerDistribution = {
  totalEmployees: number
  skills?: ServerDistItem[]; roles?: ServerDistItem[]; domains?: ServerDistItem[]
  clients?: ServerDistItem[]; projects?: ServerDistItem[]; jobs?: ServerDistItem[]
}

type ServerGraph = {
  nodes?: { id?: string; type?: string; label?: string }[]
  edges?: { source?: string; target?: string; type?: string }[]
}

type Answer = {
  ai: Ai; message?: string | null; details?: Detail[]; names?: Record<string, string>
  score?: Score; unapplied?: ServerUnapplied[]; evidence?: ServerEvidence[]
  compare?: ServerCompare | null; distribution?: ServerDistribution | null; serverGraph?: ServerGraph | null
}

// ---- 서버 공개 응답 (Swagger ChatResponse, JevRA-Server PR #155 · JevRA-AI PR #157) ----
type ServerProject = { projectId: string; name: string | null; start?: string | null; end?: string | null; roleIds?: string[]; skillIds?: string[]; clientIds?: string[]; domainIds?: string[] }
type ServerResult = {
  employeeId?: string; name?: string | null; careerYears?: number | null; availableFrom?: string | null
  jobIds?: string[]; skillsetIds?: string[]; memberSkillIds?: string[]; projects?: ServerProject[]   // 사람 찾기
  projectId?: string; domainIds?: string[]; requiredSkills?: { skillId: string; name: string }[]; participants?: { employeeId: string; name: string | null; roleIds?: string[] }[]   // 프로젝트 점검 (레거시)
}
type ServerResolved = { text: string; field: string | null; standardIds?: string[]; status: string; name?: string; names?: string[]; vague?: boolean }
type ServerQuery = {
  intent?: string; branch?: 'people' | 'similar' | 'aggregate' | 'growth'
  find?: string; view?: string; expand?: string[]; focus?: Focus | null
  filters?: Record<string, unknown>; target?: Record<string, unknown>; limit?: number
}
type ServerReply =
  | {
      type: 'answer'; status: 'OK' | 'PLANNED' | 'NO_TEAM'; message?: string | null; query?: ServerQuery | null
      resolved?: ServerResolved[] | null; results?: ServerResult[] | null; names?: Record<string, string> | null
      compare?: ServerCompare | null; distribution?: ServerDistribution | null; graph?: ServerGraph | null
      score?: Record<string, unknown> | null; unapplied?: ServerUnapplied[] | null
      evidence?: ServerEvidence[] | null; agent?: Record<string, unknown> | null
    }
  | { type: 'clarify'; about?: string; question: string; options: Reply['options']; resolved?: ServerResolved[]; pending: unknown }
  | { type: 'notice'; reason: string; message?: string }

/** 대화 하나. 서버가 대화 단위로 앞 질문을 이어서 해석하도록 같은 conversationId 와 지난 대화(history)를 보낸다. */
export type Conversation = { id: string; history: { role: 'user' | 'assistant'; text: string; query?: unknown }[] }
export const newConversation = (): Conversation => ({ id: crypto.randomUUID(), history: [] })
const HISTORY_MAX = 50, TEXT_MAX = 2000, QUESTION_MAX = 500   // 서버 제한 (ChatRequest)
// AI 에이전트(검색·평가·근거·재시도) 대기 시간. 서버보다 앱이 먼저 끊지 않도록 앱 > Ingress(120s) > BE ai.chat.read-timeout(90s) 순서로 둔다 (#157)
const CHAT_TIMEOUT_MS = 125_000

function numericScore(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (v && typeof v === 'object' && 'value' in v) {
    const inner = (v as { value: unknown }).value
    return typeof inner === 'number' && Number.isFinite(inner) ? inner : null
  }
  return null
}

/** AI evaluate_candidates 응답(conditions · rows · axes: string[]) 및 구형 프로토타입 모양을 공통 Score로 정규화 */
function normalizeScore(raw: Record<string, unknown> | null | undefined): Score | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const rawConditions = Array.isArray(raw.conditions) ? raw.conditions : []
  const rawRows = Array.isArray(raw.rows) ? raw.rows : Array.isArray(raw.ranked) ? raw.ranked : []
  if (!rawConditions.length && !rawRows.length) return undefined
  const conditions: ScoreCond[] = rawConditions
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && typeof (c as { key?: unknown }).key === 'string')
    .map(c => ({
      key: String(c.key),
      label: typeof c.label === 'string' ? c.label : String(c.key),
      kind: typeof c.kind === 'string' ? c.kind : '조건',
      field: typeof c.field === 'string' ? c.field : undefined,
      ids: Array.isArray(c.ids) ? c.ids.filter((x): x is string => typeof x === 'string') : undefined,
      method: c.method === 'rule' || c.method === 'jev' || c.method === 'filter' ? c.method : undefined,
      criterion: typeof c.criterion === 'string' ? c.criterion : undefined,
    }))
  const rows: ScoreRow[] = rawRows
    .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && typeof (r as { employeeId?: unknown }).employeeId === 'string')
    .map(r => {
      const scores: Record<string, number | null> = {}
      if (r.scores && typeof r.scores === 'object') {
        for (const [k, v] of Object.entries(r.scores as Record<string, unknown>)) scores[k] = numericScore(v)
      }
      return {
        employeeId: String(r.employeeId),
        rank: typeof r.rank === 'number' && Number.isFinite(r.rank) ? r.rank : null,
        recommended: typeof r.recommended === 'boolean' ? r.recommended : undefined,
        recommend: typeof r.recommend === 'number' && Number.isFinite(r.recommend) ? r.recommend : null,
        scores,
        detail: r.detail && typeof r.detail === 'object' ? Object.fromEntries(Object.entries(r.detail as Record<string, Partial<ScoreDetail>>)
          .filter(([, d]) => typeof d?.grade === 'string' && typeof d.rows === 'number').map(([k, d]) => [k, { grade: d.grade!, rows: d.rows! }])) : undefined,
      }
    })
  const rawAxes = Array.isArray(raw.axes) ? raw.axes : []
  const axes = rawAxes
    .map(a => typeof a === 'string' ? a : (a && typeof a === 'object' && typeof (a as { key?: unknown }).key === 'string' ? String((a as { key: string }).key) : null))
    .filter((k): k is string => !!k)
  const axisStats = Array.isArray(raw.axisStats)
    ? (raw.axisStats as ScoreAxisStat[])
    : undefined
  const notes = Array.isArray(raw.notes)
    ? raw.notes.filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : undefined
  return { conditions, rows, axes, axisStats, notes }
}

// 사람 찾기 결과는 그대로, 프로젝트 점검 결과(레거시)는 참여자마다 그 프로젝트를 이력으로 가진 사람으로 바꿈
function toDetails(results: ServerResult[], names: Record<string, string>): Detail[] {
  const people = new Map<string, Detail>()
  for (const r of results) {
    if (r.employeeId) {
      people.set(r.employeeId, {
        employeeId: r.employeeId, name: r.name ?? null, careerYears: r.careerYears ?? null,
        availableFrom: r.availableFrom ?? null, jobIds: r.jobIds ?? [], skillsetIds: r.skillsetIds ?? [],
        skills: (r.memberSkillIds ?? []).map(id => ({ skillId: id, name: names[id] ?? null })),
        projects: (r.projects ?? []).map(p => ({
          projectId: p.projectId, name: p.name ?? names[p.projectId] ?? null, roleIds: p.roleIds ?? [], skillIds: p.skillIds ?? [],
          start: p.start ?? null, end: p.end ?? null, clientIds: p.clientIds, domainIds: p.domainIds,
        })),
      })
      continue
    }
    for (const who of r.participants ?? []) {
      const d = people.get(who.employeeId) ?? { employeeId: who.employeeId, name: who.name, careerYears: null, skills: [], projects: [] }
      d.projects.push({
        projectId: r.projectId!, name: r.name ?? null, roleIds: who.roleIds ?? [], skillIds: (r.requiredSkills ?? []).map(s => s.skillId),
        start: null, end: null, domainIds: r.domainIds,
      })
      people.set(who.employeeId, d)
    }
  }
  return [...people.values()]
}

function mapResolved(raw: ServerResolved[] | null | undefined, names: Record<string, string>): Resolved[] {
  return (raw ?? []).map(x => {
    const standardIds = x.standardIds ?? []
    const list = x.names?.length ? x.names : standardIds.map(id => names[id] ?? id)
    return {
      text: x.text, field: x.field ?? null, standardIds, status: x.status,
      name: x.name ?? (list.length ? list.join(', ') : x.text),
      names: list, vague: x.vague,
    }
  })
}

function toAnswer(r: Extract<ServerReply, { type: 'answer' }>): Answer {
  const names = { ...r.names }
  for (const x of r.results ?? []) for (const s of x.requiredSkills ?? []) names[s.skillId] ??= s.name
  const q = r.query ?? {}
  const filters = q.filters ?? {}, ids = (k: string) => (filters[k] as string[] | undefined) ?? []
  const refProj = typeof q.target?.similarToProjectId === 'string' && q.target.similarToProjectId ? q.target.similarToProjectId : null
  const resolved = mapResolved(r.resolved, names).map(x => (
    refProj && x.field === 'projectIds' && x.standardIds.includes(refProj)
      ? { ...x, field: 'similarToProjectId', vague: false }
      : x
  ))
  if (refProj && !resolved.some(x => x.field === 'similarToProjectId' && x.standardIds.includes(refProj))) {
    const label = names[refProj] ?? refProj
    resolved.unshift({ text: label, field: 'similarToProjectId', standardIds: [refProj], status: 'linked', name: label, names: [label] })
  }
  const fallbackFocus: Focus = {
    skillsetIds: ids('skillsetIds'), skillIds: ids('skillIds'), memberSkillIds: ids('memberSkillIds'),
    names: resolved.filter(x => x.field === 'skillIds' || x.field === 'skillsetIds').map(x => x.text),
    skillNames: resolved.filter(x => x.field === 'skillIds').map(x => x.text),
    via: ids('skillIds').length ? '기술' : '스킬셋',
  }
  return {
    ai: {
      type: 'query', branch: q.branch, intent: q.intent, filters, target: q.target,
      limit: q.limit, expand: q.expand, view: q.view, resolved,
      focus: q.focus ?? fallbackFocus,
    },
    message: r.message ?? null,
    details: toDetails(r.results ?? [], names),
    names,
    score: normalizeScore(r.score),
    unapplied: r.unapplied ?? undefined,
    evidence: r.evidence ?? undefined,
    compare: r.compare ?? null,
    distribution: r.distribution ?? null,
    serverGraph: r.graph ?? null,
  }
}

const summaryOf = (r: ServerReply) => (r.type === 'clarify' ? (r.question ?? '') : r.type === 'notice' ? (r.message ?? r.reason ?? '')
  : (r.message ?? `결과 ${r.results?.length ?? 0}건`))
type Node = { id: string; type: string; label: string; role: 'condition' | 'result' | 'expand'; rank?: number; tip?: string; rec?: boolean }
// metrics·focus: 산점도가 그대로 씀 (추천과 같은 값). metrics 는 전체 구성원 (회색 점)
export type ChatGraph = {
  nodes: Node[]; edges: { source: string; target: string; type: string }[]
  metrics?: Record<string, Metrics>; extraPoints?: { id: string; label: string }[]
  focus?: Focus | null; conds?: ScoreCond[]; axes?: string[]; axisLabels?: Record<string, string>; noScatter?: boolean
  axisDefs?: Record<string, Record<string, unknown>>; basis?: string; lockGraph?: boolean   // 성장 확인: 비교 산점도 축·설명, 관계 그래프 잠금
  mean?: [number, number]   // 서버가 계산한 비교 평균 [x, y]
  noMean?: boolean          // 서버 compare.average가 없으면 평균선 숨김
}

const KIND: Record<string, string> = {
  skillIds: 'tech', clientIds: 'client', domainIds: 'domain', projectIds: 'proj', similarToProjectId: 'proj',
  roleIds: 'role', jobIds: 'job', skillsetIds: 'job', certificationIds: 'tech', teamIds: 'team',
}
const FIELD_NAME: Record<string, string> = {
  skillIds: '기술', clientIds: '고객사', domainIds: '도메인', projectIds: '프로젝트', similarToProjectId: '기준 프로젝트',
  roleIds: '역할', jobIds: '직무', skillsetIds: '스킬셋', certificationIds: '자격증', teamIds: '팀', employeeName: '구성원',
  period: '기간', availability: '투입 시기', minCareerYears: '경력', maxCareerYears: '경력', projectStatus: '프로젝트 상태',
}
// 칩 색 = 그래프 노드·범례 색 (public/graph/index.html --n-*, REL). 칩은 제목 없이 색으로만 종류를 구분
const CHIP_COLOR: Record<string, string> = {
  clientIds: graphNodeColor('client'), skillIds: graphNodeColor('tech'), domainIds: graphNodeColor('domain'), projectIds: graphNodeColor('proj'), similarToProjectId: graphNodeColor('proj'),
  roleIds: graphNodeColor('role'), jobIds: graphNodeColor('job'), skillsetIds: graphNodeColor('job'), certificationIds: graphNodeColor('tech'), teamIds: graphNodeColor('team'),
  period: graphNodeColor('time'), availability: graphNodeColor('time'), minCareerYears: graphNodeColor('time'), maxCareerYears: graphNodeColor('time'), projectStatus: graphNodeColor('team'),
}
const EXPAND: Record<string, string> = { skill: 'tech', project: 'proj', role: 'role', domain: 'domain', client: 'client', job: 'job' }   // AI → 화면
const VIEW: Record<string, string> = { graph: 'graph', average: 'compare', aggregate: 'aggregate' }
const DIST_META: { key: keyof Omit<ServerDistribution, 'totalEmployees'>; kind: string; name: string }[] = [
  { key: 'skills', kind: 'tech', name: '기술' },
  { key: 'roles', kind: 'role', name: '역할' },
  { key: 'domains', kind: 'domain', name: '도메인' },
  { key: 'clients', kind: 'client', name: '고객사' },
  { key: 'projects', kind: 'proj', name: '프로젝트' },
  { key: 'jobs', kind: 'job', name: '직무' },
]

const REVIEW = new Set(['project_review', 'skill_distribution'])
const NO_RANK = new Set([...REVIEW, 'growth_check'])   // 성장 확인: 한 명 + 평균 비교 (추천 없음)
const PER = 3, EXPAND_MAX = 15, TOP = 10, AGG_MAX = 30   // 사람마다 펼칠 정보 3개, 그래프에는 여러 사람이 공유하는 것부터 15개 (api.js와 같음)

const recent = (ps: Project[]) => [...ps].sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))
const uniq = <T,>(xs: T[]) => [...new Set(xs)]

const EXTRA_CHIP_FIELDS = new Set(['minCareerYears', 'maxCareerYears', 'availability', 'period', 'projectStatus'])

function formatFilterChip(field: string, value: unknown): string | null {
  if (value == null) return null
  if (field === 'minCareerYears' && typeof value === 'number' && Number.isFinite(value)) return `경력 ${value}년 이상`
  if (field === 'maxCareerYears' && typeof value === 'number' && Number.isFinite(value)) return `경력 ${value}년 이하`
  if (field === 'projectStatus') {
    if (value === 'ongoing') return '진행 중 프로젝트'
    if (value === 'ended') return '종료 프로젝트'
    return typeof value === 'string' && value.trim() ? value.trim() : null
  }
  if (field === 'availability' || field === 'period') {
    if (typeof value === 'string' && value.trim()) return field === 'availability' ? `${value.trim()} 투입 가능` : value.trim()
    if (typeof value === 'object') {
      const { from, to } = value as { from?: unknown; to?: unknown }
      const f = typeof from === 'string' ? from.trim() : ''
      const t = typeof to === 'string' ? to.trim() : ''
      const range = f && t && f !== t ? `${f}~${t}` : (f || t)
      if (!range) return null
      return field === 'availability' ? `${range} 투입 가능` : range
    }
  }
  return null
}

/**
 * 이어 묻기에서 앞 질문의 조건이 resolved에서 빠져도, 실제 검색에 적용된 score.conditions · query.filters로 복원한다.
 * 화면 조건 태그(reply.resolved)와 관계 그래프 조건 노드(conds)·근거 하이라이트가 같은 전체 조건을 쓰도록 맞춘다.
 */
function restoreResolved(
  resolved: Resolved[],
  filters: Record<string, unknown> | undefined,
  score: Score | undefined,
  names: Record<string, string>,
  details: Detail[] | undefined,
  refProj: string | null,
): Resolved[] {
  const out: Resolved[] = [...resolved]
  const covered = new Set<string>()
  const seenExtra = new Set<string>()
  for (const r of resolved) {
    if (!r.field) continue
    if (EXTRA_CHIP_FIELDS.has(r.field)) seenExtra.add(r.field)
    if (r.status === 'linked') {
      for (const id of r.standardIds) covered.add(`${r.field}:${id}`)
    }
  }
  const labelOf = (id: string) =>
    names[id]
    ?? details?.flatMap(d => d.projects).find(p => p.projectId === id)?.name
    ?? details?.flatMap(d => d.skills).find(s => s.skillId === id)?.name
    ?? id

  // 1) score.conditions에 있는 표준 ID 조건 복원 (여러 ID가 하나의 조건으로 묶인 경우 label을 유지)
  for (const c of score?.conditions ?? []) {
    if (!c.field || !(c.field in KIND) || !c.ids?.length) continue
    const missing = c.ids.filter(id => !(c.field === 'projectIds' && refProj && id === refProj) && !covered.has(`${c.field}:${id}`))
    if (!missing.length) continue
    for (const id of missing) covered.add(`${c.field}:${id}`)
    const itemNames = missing.map(id => names[id] ?? (missing.length === 1 && c.label ? c.label : labelOf(id)))
    out.push({
      text: c.label || itemNames[0],
      field: c.field,
      standardIds: missing,
      status: 'linked',
      name: missing.length > 1 ? itemNames.join(', ') : itemNames[0],
      names: itemNames,
    })
  }

  // 2) query.filters에 남아 있는 표준 ID 조건 복원 (기술·고객사·도메인·역할·직무·스킬셋·프로젝트·팀 등)
  const f = filters ?? {}
  for (const field of Object.keys(KIND)) {
    if (field === 'similarToProjectId') continue
    const raw = f[field]
    if (!Array.isArray(raw)) continue
    const ids = raw.filter((x): x is string => typeof x === 'string' && x.length > 0)
    for (const id of ids) {
      if (field === 'projectIds' && refProj && id === refProj) continue
      if (covered.has(`${field}:${id}`)) continue
      covered.add(`${field}:${id}`)
      const label = labelOf(id)
      out.push({ text: label, field, standardIds: [id], status: 'linked', name: label, names: [label] })
    }
  }

  // 3) 비-ID 조건(경력·투입 시기·기간·프로젝트 상태): score.conditions 우선, 없으면 query.filters로 보충
  for (const c of score?.conditions ?? []) {
    if (c.field && EXTRA_CHIP_FIELDS.has(c.field) && !seenExtra.has(c.field)) {
      seenExtra.add(c.field)
      out.push({ text: c.label, field: c.field, standardIds: [], status: 'linked', name: c.label })
    }
  }
  for (const field of EXTRA_CHIP_FIELDS) {
    if (seenExtra.has(field) || !(field in f)) continue
    const label = formatFilterChip(field, f[field])
    if (!label) continue
    seenExtra.add(field)
    out.push({ text: label, field, standardIds: [], status: 'linked', name: label })
  }
  return out
}

function toReplyResolved(resolved: Resolved[], score?: Score): NonNullable<Reply['resolved']> {
  const base = resolved.map(r => ({
    text: r.text, field: r.field, status: r.status,
    name: r.status === 'linked' && r.standardIds.length > 1 ? r.text : (r.name || r.text),
    color: r.field ? CHIP_COLOR[r.field] : undefined,
    kind: r.field ? (FIELD_NAME[r.field] ?? r.field) : undefined,
  }))
  const seenFields = new Set(resolved.map(r => r.field).filter(Boolean))
  for (const c of score?.conditions ?? []) {
    if (c.field && EXTRA_CHIP_FIELDS.has(c.field) && !seenFields.has(c.field)) {
      seenFields.add(c.field)
      base.push({ text: c.label, field: c.field, status: 'linked', name: c.label, color: CHIP_COLOR[c.field], kind: FIELD_NAME[c.field] ?? c.kind })
    }
  }
  return base
}

/** 보유기술 이름이 표준 기술 이름과 다를 때("Linux 운영" vs "Linux") 단어 경계 기준으로 일치 여부를 판단한다. */
function skillNameMatches(skillName: string, condLabel: string, family: boolean): boolean {
  const n = skillName.toLowerCase().trim(), l = condLabel.toLowerCase().trim()
  if (!n || !l) return false
  if (family) return n.startsWith(l)
  if (n === l) return true
  if (n.startsWith(l) && /[\s/·(\-_,]/.test(n[l.length] ?? '')) return true
  return n.split(/[\s/·(),_-]+/).includes(l)
}

function buildCompareFromServer(
  raw: ServerCompare,
  names: Record<string, string>,
  fallbackPerson?: Detail,
  resolved: Resolved[] = [],
): { compare?: NonNullable<Reply['compare']>; notice?: string; graph: ChatGraph } {
  const none: ChatGraph = { nodes: [], edges: [] }
  if (raw.status === 'NOT_ENOUGH' || !raw.target || raw.target.years == null || raw.target.level == null) {
    return { notice: raw.message ?? '비교할 자료가 충분하지 않아요.', graph: none }
  }
  const basis: CompareBasis = raw.basis === 'MEMBER_SKILL' ? 'MEMBER_SKILL' : 'SKILLSET'
  const isSkill = basis === 'MEMBER_SKILL'
  const ssId = raw.skillset?.id ?? ''
  const ssName = raw.skillset?.name ?? (names[ssId] || ssId || (isSkill ? '보유기술' : '스킬셋'))
  const jobId = raw.skillset?.jobId ?? ''
  const jobName = isSkill ? '보유기술' : (jobId ? (names[jobId] ?? jobId) : '스킬셋')
  const gradeOf = (g?: string | null) => g ? (names[g] ?? g) : ''
  const target: Holder = {
    id: raw.target.id ?? fallbackPerson?.employeeId ?? 'target',
    name: raw.target.name ?? fallbackPerson?.name ?? raw.target.id ?? undefined,
    years: raw.target.years,
    level: raw.target.level,
    grade: gradeOf(raw.target.grade),
    anonymous: false,
  }
  const others: Holder[] = (raw.holders ?? [])
    .filter((h): h is ServerCompareHolder & { years: number; level: number } => h.years != null && h.level != null)
    .map((h, i) => h.id
      ? { id: h.id, name: h.name ?? undefined, years: h.years, level: h.level, grade: gradeOf(h.grade), anonymous: false }
      : { id: `anon:${i}`, years: h.years, level: h.level, grade: '', anonymous: true })
    .filter(h => h.id !== target.id)
  if (!others.length) {
    return { notice: raw.message ?? '비교할 보유자가 충분하지 않아요.', graph: none }
  }
  const allHolders = [...others, target]
  const metrics = Object.fromEntries(allHolders.map(h => [h.id, { cmpX: h.years, cmpY: h.level }]))
  const extraPoints = allHolders.map(h => ({ id: h.id, label: h.anonymous ? '' : (h.name ?? h.id) }))
  const cleanName = ssName.replace(/ 숙련도$/, '')
  const evidenceNames = uniq([
    cleanName,
    ssName,
    ...resolved
      .filter(r => r.field === (isSkill ? 'skillIds' : 'skillsetIds'))
      .flatMap(r => [r.text, r.name ?? '', ...(r.names ?? [])]),
    ...(isSkill ? (fallbackPerson?.skills ?? []).map(s => s.name ?? '').filter(n => skillNameMatches(n, cleanName, false)) : []),
  ].map(s => s.trim()).filter(Boolean))
  const average: CompareAverage | undefined = raw.average && (raw.average.level != null || raw.average.years != null)
    ? { level: raw.average.level ?? null, years: raw.average.years ?? null }
    : undefined
  const hasMean = average?.years != null && average?.level != null
  return {
    compare: { basis, skillset: { id: ssId, name: ssName, job: jobName }, target, holders: allHolders, average, evidenceNames },
    graph: {
      nodes: [{ id: target.id, type: 'person', label: target.name ?? target.id, role: 'result', rank: 1, rec: true }],
      edges: [], metrics, extraPoints, axes: ['cmpY', 'cmpX'],
      axisDefs: {
        cmpX: { label: isSkill ? '총 경력(년)' : '직무별 경력(년)', step: 'auto' },
        cmpY: isSkill
          ? { label: `${cleanName} 숙련도`, grades: ['없음', '하', '중', '상'], from: 0, jitter: true }
          : { label: `${ssName} 수준`, grades: ['Lv.1', 'Lv.2', 'Lv.3', 'Lv.4', 'Lv.5'], from: 1, jitter: true },
      },
      basis: `비교 · ${target.name ?? target.id} (◆) vs ${cleanName} 보유 구성원 ${others.length}명 (회색)`,
      lockGraph: true,
      mean: hasMean ? [average.years!, average.level!] : undefined,
      noMean: !hasMean,
    },
  }
}

// people: 배경 그래프의 사람(지표·스킬셋별 수준). 질문 기준 스킬셋으로 지표를 계산해 추천 1명을 맨 앞으로, 산점도에도 같은 값
// chosen: 되묻기에서 고른 보기와 이어받을 상태 (AI가 다시 해석하지 않고 이어서 검색). 직접 입력(기타)일 때는 pending만 전달
// conversation: 이 대화의 ID와 지난 대화. 답을 받으면 이번 질문·답을 history 에 더한다
export async function askChat(
  question: string,
  people: Person[],
  conversation: Conversation,
  chosen?: { option?: unknown; pending?: unknown },
): Promise<{ reply: Reply; graph: ChatGraph }> {
  const body: Record<string, unknown> = {
    conversationId: conversation.id,
    question: question.slice(0, QUESTION_MAX),
    history: conversation.history.slice(-HISTORY_MAX),
  }
  if (chosen?.pending !== undefined) body.pending = chosen.pending
  if (chosen?.option !== undefined) body.option = chosen.option

  const r = await apiFetch<ServerReply>('/api/v1/chat', { method: 'POST', body, timeoutMs: CHAT_TIMEOUT_MS })
  conversation.history.push(
    { role: 'user', text: question.slice(0, TEXT_MAX) },
    { role: 'assistant', text: summaryOf(r).slice(0, TEXT_MAX), ...(r.type === 'answer' && r.query ? { query: r.query } : {}) },
  )
  const none: ChatGraph = { nodes: [], edges: [] }
  if (r.type === 'clarify') return { reply: { type: 'clarify', question: r.question, options: r.options, pending: r.pending }, graph: none }
  if (r.type === 'notice') return { reply: { type: 'notice', reason: r.reason, message: r.message }, graph: none }
  if (r.status !== 'OK') return { reply: { type: 'notice', reason: r.status, message: r.message ?? undefined }, graph: none }
  return fromAnswer(toAnswer(r), people)
}

// 안쪽 모양(Answer) → 화면 응답과 iframe 그래프
function skillGroups(rows: string[][]): Map<string, string> {
  return new Map(rows.flatMap(r => [[r[0], r[2]], [(r[1] ?? '').toLowerCase(), r[2]]]))
}

async function fromAnswer(a: Answer, people: Person[]): Promise<{ reply: Reply; graph: ChatGraph }> {
  const none: ChatGraph = { nodes: [], edges: [] }
  const names = a.names ?? {}, name = (id: string) => names[id] ?? id
  const refProj = typeof a.ai.target?.similarToProjectId === 'string' && a.ai.target.similarToProjectId ? a.ai.target.similarToProjectId : null
  const resolvedList = restoreResolved(a.ai.resolved ?? [], a.ai.filters, a.score, names, a.details, refProj)
  const conds = resolvedList.filter(r => r.status === 'linked' && r.field && KIND[r.field] && r.standardIds.length > 0)
  const review = a.ai.branch ? a.ai.branch === 'aggregate' : REVIEW.has(a.ai.intent ?? '') || !!a.distribution
  const expand = uniq((a.ai.expand ?? (review ? ['skill', 'role'] : [])).map(e => EXPAND[e]).filter(Boolean))
  const view = a.compare ? 'compare' : (review ? 'aggregate' : VIEW[a.ai.view ?? ''] ?? 'graph')

  // 1) 서버 분포 집계(distribution: skills·roles·domains·clients·projects·jobs)가 온 경우
  if (a.distribution) {
    const dist = a.distribution
    const total = dist.totalEmployees
    const needSkillGroups = (dist.skills?.length ?? 0) > 0 && dist.skills!.some(x => !x.group)
    const kinds = needSkillGroups
      ? skillGroups(await getStandards('skill').catch(() => [] as string[][]))
      : new Map<string, string>()
    const aggregates = DIST_META
      .map(meta => {
        const items = dist[meta.key]
        if (!items?.length) return null
        return {
          kind: meta.kind, field: '', name: meta.name,
          items: items.slice(0, AGG_MAX).map(x => ({
            id: x.id, label: x.name || name(x.id), n: x.count,
            pct: x.count / (total || 1),
            group: x.group ?? (meta.kind === 'tech' ? kinds.get(x.id) ?? kinds.get((x.name ?? '').toLowerCase()) : undefined),
          })),
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
    const reply: Reply = {
      type: 'query', label: '분포 집계', total, message: a.message ?? undefined, unapplied: a.unapplied,
      query: { searchType: a.ai.intent ?? 'skill_distribution', expand: expand.length ? expand : aggregates.map(g => g.kind), view: 'aggregate', limit: a.ai.limit ?? 20 },
      resolved: toReplyResolved(resolvedList), results: [],
      aggregates: aggregates.length ? aggregates : undefined,
    }
    return { reply, graph: none }
  }

  // 2) 서버 성장 비교(compare)가 온 경우 (OK · NOT_ENOUGH · 익명 보유자 포함)
  if (a.compare) {
    const built = buildCompareFromServer(a.compare, names, a.details?.[0], resolvedList)
    const reply: Reply = {
      type: 'query', label: '성장 확인', total: a.details?.length ?? 0, message: a.message ?? undefined, unapplied: a.unapplied,
      query: { searchType: a.ai.intent ?? 'growth_check', expand, view: 'compare', limit: a.ai.limit ?? 10 },
      resolved: toReplyResolved(resolvedList), results: [],
      compare: built.compare, compareNotice: built.notice,
    }
    return { reply, graph: built.graph }
  }

  let details = a.details ?? []
  const sc = a.score?.rows?.length ? a.score : undefined
  const total = Math.max(details.length, sc?.rows.length ?? 0)
  const scores: Record<string, Metrics> = {}
  const extraPoints: { id: string; label: string }[] = []
  const knownPeople = new Set(people.map(p => p.id))

  // 순위·추천·산점도 점수는 모두 서버 응답 그대로 사용 (프론트 자체 점수·순위 계산 없음)
  let rec: string | null = null
  const scoreById = new Map((sc?.rows ?? []).map(r => [r.employeeId, r]))
  if (!review && !NO_RANK.has(a.ai.intent ?? '') && sc) {
    const order = new Map(sc.rows.map((r, idx) => [r.employeeId, r.rank ?? 1e6 + idx]))
    details.sort((x, y) => (order.get(x.employeeId) ?? 1e9) - (order.get(y.employeeId) ?? 1e9))
    const top = details[0] ? scoreById.get(details[0].employeeId) : undefined
    rec = top?.rank === 1 && top.recommend != null ? top.employeeId : null
    const detailNames = new Map(details.map(d => [d.employeeId, d.name ?? d.employeeId]))
    for (const r of sc.rows) {
      const vals: Record<string, number> = {}
      for (const [k, v] of Object.entries(r.scores)) {
        if (typeof v === 'number' && Number.isFinite(v)) vals[k] = v
      }
      if (Object.keys(vals).length) {
        scores[r.employeeId] = vals
        if (!knownPeople.has(r.employeeId)) {
          extraPoints.push({ id: r.employeeId, label: detailNames.get(r.employeeId) ?? r.employeeId })
        }
      }
    }
  }
  if (!review) details = details.slice(0, TOP)   // 추천은 상위 10명만 (카드·관계 그래프). 나머지 후보는 산점도 회색 점 (metrics 에 축 값은 있음)

  const today = koreaToday()
  const thisMonth = today.slice(0, 7)
  // 집계 범위(레거시 project_review 폴백): 질문의 프로젝트·고객사·도메인 조건에 맞는 참여
  const f = a.ai.filters ?? {}, asked = (k: string) => (f[k] as string[] | undefined) ?? []
  const inScope = (p: Project) => (!asked('projectIds').length || asked('projectIds').includes(p.projectId))
    && (!asked('clientIds').length || !p.clientIds || p.clientIds.some(c => asked('clientIds').includes(c)))
    && (!asked('domainIds').length || !p.domainIds || p.domainIds.some(c => asked('domainIds').includes(c)))
    && (f.projectStatus === 'ended' ? !!p.end && p.end < today : f.projectStatus === 'ongoing' ? !p.end || p.end >= today : true)
  if (review) details = details.filter(d => d.projects.some(inScope)).map(d => ({ ...d, projects: d.projects.filter(inScope) }))

  // 조건 ID 하나를 사람 하나가 만족한 근거 프로젝트 (기술·역할·프로젝트만 상세에서 보임)
  const basis = (d: Detail, field: string, id: string) => d.projects.filter(p =>
    field === 'skillIds' ? p.skillIds.includes(id) : field === 'roleIds' ? p.roleIds.includes(id) : field === 'projectIds' && p.projectId === id)
  // 서버가 직접 내려준 그래프 선이 있으면 표준 기술 연결 판단에도 함께 참고한다
  const bare = (id: string) => id.includes(':') ? id.slice(id.indexOf(':') + 1) : id
  const serverEdgePairs = new Set<string>()
  for (const se of a.serverGraph?.edges ?? []) {
    if (!se.source || !se.target) continue
    const s = bare(se.source), t = bare(se.target)
    serverEdgePairs.add(`${s}->${t}`)
    serverEdgePairs.add(`${t}->${s}`)
  }
  const unappliedFields = new Set((a.unapplied ?? []).map(u => u.field))
  // 보유기술(MS…)만으로 검색된 구성원이 있을 때만 MEMBER_SKILL → standardSkillId 매핑을 지연 조회한다
  const skillCondItems = conds.filter(c => c.field === 'skillIds')
  const needMemberSkillMap = skillCondItems.some(c =>
    details.some(d => d.skills.length > 0 && !c.standardIds.some(id => basis(d, 'skillIds', id).length) && !d.skills.some(s => c.standardIds.includes(s.skillId))),
  )
  const memberSkillToStd = needMemberSkillMap ? await memberSkillStandards().catch(() => new Map<string, string>()) : new Map<string, string>()

  const holdsSkill = (d: Detail, ids: string[], labels: string[], family: boolean) => d.skills.some(s => {
    if (ids.includes(s.skillId)) return true
    const stdId = memberSkillToStd.get(s.skillId)
    if (stdId) return ids.includes(stdId)
    return labels.some(l => skillNameMatches(s.name ?? '', l, family))
  })
  // 원문 근거 프로젝트: 위 basis 에 고객사·도메인 조건도 더한다 (그 고객사·도메인 프로젝트에 참여한 행)
  const evidenceOf = (p: Project, field: string, id: string) =>
    field === 'skillIds' ? p.skillIds.includes(id) : field === 'roleIds' ? p.roleIds.includes(id) : field === 'projectIds' ? p.projectId === id
      : field === 'clientIds' ? !!p.clientIds?.includes(id) : field === 'domainIds' && !!p.domainIds?.includes(id)
  // 원문 근거 보유기술 이름: 조건의 표준 이름 + 같은 표준 기술(standardSkillId)에 연결되었거나 이름이 일치하는 보유기술
  const skillNames = (d: Detail, c: Resolved) => {
    const condNames = (c.names?.length ? c.names : c.name ? c.name.split(', ') : [c.text]).filter(Boolean)
    const asked = condNames.map(n => n.toLowerCase()), family = c.standardIds.length > 1 ? c.text.toLowerCase() : null
    const held = d.skills
      .filter(s => {
        if (c.standardIds.includes(s.skillId)) return true
        const stdId = memberSkillToStd.get(s.skillId)
        if (stdId) return c.standardIds.includes(stdId)
        const n = (s.name ?? '').toLowerCase()
        return asked.includes(n) || (!!family && n.startsWith(family))
      })
      .map(s => s.name ?? '')
      .filter(Boolean)
    return uniq([...condNames, ...held])
  }
  // 조건 노드: 표준 ID마다 하나. 단, 여러 ID로 풀린 기술(Spring 계열)은 질문 표현 하나로 (all = 그 노드가 대표하는 ID들)
  const condIds = conds.flatMap(c => {
    const field = c.field!
    if (c.vague) {   // 모호한 조건: 가상 노드 없이, 그 조건으로 찾은 실제 노드 중 후보와 이어진 것만 (프로젝트 이름 그대로)
      const used = ['projectIds', 'skillIds'].includes(field)
        ? c.standardIds.filter(id => details.some(d => basis(d, field, id).length || (field === 'skillIds' && holdsSkill(d, [id], [name(id)], false))))
        : c.standardIds
      const label = (id: string) => details.flatMap(d => d.projects).find(p => p.projectId === id)?.name ?? name(id)
      return used.map(id => ({ field, id, label: label(id), labels: [label(id)], all: [id], family: false, vague: true }))
    }
    if (field === 'skillIds' && c.standardIds.length > 1) {
      const labels = uniq([c.text, ...(c.names ?? []), ...c.standardIds.map(name)].filter(Boolean))
      return [{ field, id: c.standardIds[0], label: c.text, labels, all: c.standardIds, family: true, vague: false }]   // 기술 계열: 노드 하나
    }
    const labels = c.names?.length ? c.names : (c.name ?? '').split(', ')   // 프로젝트는 ID마다 이름(names), 나머지는 이름을 쉼표로
    return c.standardIds.map((id, i) => ({ field, id, label: labels[i] || id, labels: uniq([labels[i] || id, name(id)].filter(Boolean)), all: [id], family: false, vague: false }))
  })
  const skillCondCount = condIds.filter(c => c.field === 'skillIds').length
  const askedSkillIds = asked('skillIds')
  // 기술은 표준 매핑(standardSkillId)·보유기술 이름·서버 그래프 선·단일 적용 기술 조건으로 근거를 판단한다
  const holds = (d: Detail, c: (typeof condIds)[number]) => c.field === 'skillIds' && (
    holdsSkill(d, c.all, c.labels, c.family)
    || c.all.some(id => serverEdgePairs.has(`${d.employeeId}->${id}`))
    || (!c.vague && skillCondCount === 1 && !unappliedFields.has('skillIds') && c.all.some(id => askedSkillIds.includes(id)))
  )
  const linked = (d: Detail, c: (typeof condIds)[number]) =>
    !['skillIds', 'roleIds', 'projectIds'].includes(c.field) || c.all.some(id => basis(d, c.field, id).length) || holds(d, c)
  const condLabels = new Set(condIds.map(c => c.label.toLowerCase()))

  // AI evidence 도구 결과(사람별 펼칠 노드·원문 상태)
  const evMap = new Map((a.evidence ?? []).map(e => [e.employeeId, e]))

  // 사람의 펼칠 정보 [노드 ID, 이름] (조건과 같은 이름은 빼서 같은 노드가 두 번 안 생기게)
  const related = (d: Detail, kind: string, skipCondFilter = false): [string, string][] => {
    const ev = evMap.get(d.employeeId)
    const keepLabel = ([, label]: [string, string]) => skipCondFilter || !condLabels.has(label.toLowerCase())
    if (ev?.nodes?.length) {
      const fromEv: [string, string][] = ev.nodes
        .filter(n => EXPAND[n.type] === kind)
        .map(n => [kind === 'role' ? `role:${n.id}` : n.id, n.name || name(n.id)])
      const filtered = fromEv.filter(keepLabel)
      if (filtered.length) return filtered
    }
    const techList = (): [string, string][] => {
      if (review) return uniq(d.projects.flatMap(p => p.skillIds)).map(s => [s, name(s)])
      const held = d.skills.map((s): [string, string] => [s.skillId, s.name ?? s.skillId]).filter(keepLabel)
      if (held.length) return held
      return uniq(recent(d.projects).flatMap(p => p.skillIds)).map((s): [string, string] => [s, name(s)])
    }
    const list: [string, string][] = kind === 'proj' ? recent(d.projects).map(p => [p.projectId, p.name ?? p.projectId])
      : kind === 'tech' ? techList()
      : kind === 'role' ? uniq(recent(d.projects).flatMap(p => p.roleIds)).map(r => [`role:${r}`, name(r)])
      : kind === 'job' ? uniq(d.jobIds ?? []).map(j => [j, name(j)])
      : kind === 'domain' || kind === 'client' ? uniq(recent(d.projects).flatMap(p => (kind === 'domain' ? p.domainIds : p.clientIds) ?? [])).map(x => [x, name(x)])
      : []
    return list.filter(keepLabel)
  }

  // 칩·근거 제목: 여러 표준으로 풀린 조건(프로젝트 11건, 금융 → 제1·제2금융)은 질문에 쓴 표현으로 짧게. 실제 근거는 basis.projects
  const short = (c: Resolved) => c.standardIds.length > 1 ? c.text : c.name ?? c.text
  const results = details.map(d => {
    const now = d.projects.find(p => p.start && p.start <= today && (!p.end || p.end >= today))
    const state = d.availableFrom
      ? (d.availableFrom <= thisMonth ? '지금 투입 가능' : `투입 가능 · ${d.availableFrom}`)
      : (now ? (now.end ? `투입 중 · ${now.end} 종료` : '투입 중 · 종료일 미정') : '대기 중')
    const ev = evMap.get(d.employeeId)
    return {
      employeeId: d.employeeId, label: d.name ?? d.employeeId, sub: d.careerYears != null ? `경력 ${d.careerYears}년` : '',
      reasons: conds.map(c => c.field === 'similarToProjectId' ? `비슷한 경험 · ${short(c)}` : `${FIELD_NAME[c.field!] ?? c.field} ${short(c)}`),
      chips: [],   // 조건은 모든 카드가 같아서 맨 위 "핵심 태그"에 한 번만 (색으로 종류 구분)
      basis: conds.map(c => {
        if (c.field === 'similarToProjectId') {
          return { kind: '기준 프로젝트', name: short(c), n: 0, projects: [] }
        }
        const ps = uniq(c.standardIds.flatMap(id => basis(d, c.field!, id)))
        return { kind: FIELD_NAME[c.field!] ?? c.field!, name: short(c), n: ps.length, projects: ps.slice(0, 3).map(p => p.name ?? p.projectId) }
      }),
      // 원문 하이라이트용 근거: 조건마다 근거 프로젝트(원문 행으로 찾음)와 보유기술 이름(원문 표에서 이름으로 찾음)
      evidence: conds.filter(c => c.field !== 'similarToProjectId').map(c => ({
        kind: FIELD_NAME[c.field!] ?? c.field!, label: short(c), color: CHIP_COLOR[c.field!],
        projectIds: uniq(d.projects.filter(p => c.standardIds.some(id => evidenceOf(p, c.field!, id))).map(p => p.projectId)),
        names: c.field === 'skillIds' ? skillNames(d, c) : [],
      })),
      state,
      profileAvailable: ev ? ev.profileStatus !== 'missing' : true,
      career: {
        projects: recent(d.projects).map((p, i) => ({
          id: `${d.employeeId}-proj-${i}`, values: {
            프로젝트명: p.name ?? p.projectId, '수행 역할': p.roleIds.map(name).join(', '), 시작일: p.start ?? '', 종료일: p.end ?? '',
            '프로젝트 사용 기술': p.skillIds.map(name).join(', '),
          },
        })),
        skills: d.skills.map((s, i) => ({ id: `${d.employeeId}-skill-${i}`, values: { '보유 기술': s.name ?? s.skillId, 숙련도: '' } })),
      },
    }
  })

  const reply: Reply = {
    type: 'query', label: '사람 찾기', total, message: a.message ?? undefined, unapplied: a.unapplied,
    query: { searchType: a.ai.intent ?? 'employee_search', expand, view, limit: a.ai.limit ?? 10 },
    resolved: toReplyResolved(resolvedList, sc),
    results, recommend: rec ?? undefined, score: sc,
  }

  if (view === 'compare') {   // 서버가 compare를 내려주지 않았으면 배경 데이터로 임의 비교하지 않고 안내만 표시 (#92)
    reply.compareNotice = a.message ?? '비교할 자료가 충분하지 않아요.'
    return { reply, graph: none }
  }

  if (view === 'aggregate') {   // 레거시 폴백(서버가 distribution을 안 준 경우)
    const kinds = skillGroups(await getStandards('skill').catch(() => [] as string[][]))
    reply.total = details.length
    reply.aggregates = (review ? expand : [expand[0] ?? 'tech']).map(kind => {
      const count = new Map<string, { label: string; n: number }>()
      details.forEach(d => uniq(related(d, kind).map(x => x.join('\u0000'))).forEach(k => {
        const [id, label] = k.split('\u0000')
        count.set(id, { label, n: (count.get(id)?.n ?? 0) + 1 })
      }))
      return {
        kind, field: '', name: { tech: review ? '기술' : '보유 기술', proj: '프로젝트', role: '역할', domain: '도메인', client: '고객사' }[kind] ?? kind,
        items: [...count].sort((x, y) => y[1].n - x[1].n).slice(0, AGG_MAX).map(([id, c]) => ({
          id, label: c.label, n: c.n, pct: c.n / (details.length || 1),
          group: kind === 'tech' ? kinds.get(id) ?? kinds.get(c.label.toLowerCase()) : undefined,
        })),
      }
    })
    if (!review || details.length > TOP) return { reply, graph: none }
  }

  const nodes = new Map<string, Node>(), edges: ChatGraph['edges'] = []
  const put = (n: Node) => { if (!nodes.has(n.id)) nodes.set(n.id, n) }
  // 노드 ID = 표준 ID (배경 그래프 services/graph.ts 와 같게 → iframe 이 같은 노드를 재사용). 역할은 배경에 없어 접두어
  const nid = (field: string, id: string) => field === 'roleIds' ? `role:${id}` : id
  condIds.forEach(c => put({ id: nid(c.field, c.id), type: KIND[c.field], label: c.label, role: 'condition' }))
  details.forEach((d, i) => {
    const pid = d.employeeId   // 카드 클릭(scFocus)이 employeeId로 노드를 찾음
    const row = scoreById.get(pid)
    const rank = row ? (row.rank ?? undefined) : i + 1
    put({ id: pid, type: 'person', label: d.name ?? d.employeeId, role: 'result', rank, tip: results[i].sub, rec: pid === rec })
    // 조건 ↔ 사람: 근거가 보이는 조건(기술·역할·프로젝트)은 근거가 있을 때만, 나머지(고객사·도메인·기준 프로젝트 등)는 검색 조건이라 모두
    condIds.filter(c => linked(d, c))
      .forEach(c => edges.push({ source: pid, target: nid(c.field, c.id), type: c.field }))
  })
  // 조건 노드와 펼칠 정보가 모두 비어 있으면 최근 프로젝트·기술을 기본 펼쳐 구성원 노드가 고립되지 않게 한다
  const graphExpand = expand.length || condIds.length || details.length === 0 ? expand : ['proj', 'tech']
  const want = details.flatMap(d => graphExpand.flatMap(kind => related(d, kind).slice(0, PER).map(([id, label]) => ({ pid: d.employeeId, id, label, kind }))))
  const shared = new Map<string, number>()
  want.forEach(w => shared.set(w.id, (shared.get(w.id) ?? 0) + 1))
  const keep = new Set([...shared].sort((x, y) => y[1] - x[1]).slice(0, EXPAND_MAX).map(([id]) => id))
  want.filter(w => keep.has(w.id)).forEach(w => {
    put({ id: w.id, type: w.kind, label: w.label, role: 'expand' })
    edges.push({ source: w.pid, target: w.id, type: w.kind })
  })
  // 결과가 없거나 노드·엣지가 비었는데 서버가 직접 만든 graph가 있으면 폴백으로 사용
  if (edges.length === 0 && a.serverGraph?.nodes?.length) {
    const SERVER_KIND: Record<string, string> = { EMPLOYEE: 'person', PROJECT: 'proj', SKILL: 'tech', CLIENT: 'client', DOMAIN: 'domain', ROLE: 'role', JOB: 'job', TEAM: 'team' }
    for (const sn of a.serverGraph.nodes) {
      if (!sn.id) continue
      const id = bare(sn.id), type = SERVER_KIND[sn.type ?? ''] ?? 'tech'
      put({ id, type, label: sn.label || name(id), role: type === 'person' ? 'result' : 'expand' })
    }
    for (const se of a.serverGraph.edges ?? []) {
      if (!se.source || !se.target) continue
      const source = bare(se.source), target = bare(se.target)
      if (nodes.has(source) && nodes.has(target)) edges.push({ source, target, type: se.type ?? 'REL' })
    }
  }
  // 검색·더블클릭 후 구성원 노드가 선 없이 혼자 남는 경우: 응답 상세 → 구성원 관계 API 순으로 펼칠 노드를 보충한다
  const hasEdge = (pid: string) => edges.some(e => e.source === pid || e.target === pid)
  const addExpandEdge = (pid: string, id: string, type: string, label: string) => {
    if (id === pid) return
    put({ id, type, label, role: 'expand' })
    if (!edges.some(e => (e.source === pid && e.target === id) || (e.source === id && e.target === pid))) {
      edges.push({ source: pid, target: id, type })
    }
  }
  const FALLBACK_KINDS = ['proj', 'tech', 'role', 'domain', 'client', 'job'] as const
  for (const d of details) {
    if (hasEdge(d.employeeId)) continue
    let added = 0
    for (const kind of FALLBACK_KINDS) {
      for (const [id, label] of related(d, kind, true).slice(0, PER)) {
        addExpandEdge(d.employeeId, id, kind, label)
        if (++added >= PER * 2) break
      }
      if (added >= PER * 2) break
    }
  }
  if (details.length === 1 && !hasEdge(details[0].employeeId)) {
    const pid = details[0].employeeId
    const rel = await loadPersonRelations(pid).catch(() => null)
    if (rel) {
      for (const p of rel.projects.nodes.slice(0, PER)) addExpandEdge(pid, p.id, 'proj', p.label)
      for (const s of rel.skills.nodes.slice(0, PER)) addExpandEdge(pid, s.id, 'tech', s.label)
      for (const j of rel.jobs.nodes.slice(0, 2)) addExpandEdge(pid, j.id, 'job', j.label)
      for (const t of rel.team.nodes.slice(0, 1)) addExpandEdge(pid, t.id, 'team', t.label)
    }
  }
  return {
    reply,
    graph: {
      nodes: [...nodes.values()], edges,
      metrics: Object.keys(scores).length ? scores : undefined,
      extraPoints: extraPoints.length ? extraPoints : undefined,
      focus: a.ai.focus, conds: sc?.conditions, axes: sc?.axes,
      axisLabels: sc ? Object.fromEntries(sc.conditions.map(c => [c.key, c.label])) : undefined,
      noScatter: review || !sc || sc.axes.length < 2,
    },
  }
}
