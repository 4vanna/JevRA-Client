// 그래프 화면 배경(전체 그래프)과 노드 관계. 서버 GET /api/v1/graph/overview → iframe(public/graph/index.html)이 읽는 STD 모양 { groups, nodes, links }
// overview 에는 관계(edge)가 없어서 구성원의 참여 이력(parts)으로 구성원─프로젝트─기술 선을 만들고,
// 표준 항목·직원 검색 API(POST /api/v1/employees/search)로 프로젝트─도메인·고객사, 고객사 그룹·기술 분류·직무(구성원 스킬셋의 직무)를 붙인다.
// 그 밖의 관계는 노드를 누를 때 loadPersonRelations·loadDomainRelations·loadRelations 로 불러온다.
// 노드 ID는 서버 ID의 접두어(EMPLOYEE: 등)를 뗀 표준 ID(V001 · P0296 · S001 · C18 · D05) — 챗봇 결과 노드가 같은 ID의 배경 노드를 재사용함
import { USE_MOCK_AUTH } from '../config/api'
import { categoryOfKind, categoryOfMemberSkill, TECH_CATEGORIES } from '../config/techCategories'
import { apiFetch, apiFetchAll } from './api'

type ServerNode = {
  id: string; type: string; label: string; properties?: Record<string, unknown>
  // EMPLOYEE 만: 산점도 지표, 스킬셋·보유기술 수준, 참여 이력
  m?: Record<string, number | null>; ssIds?: string[]; ssLevels?: number[]; ssYears?: number[]; pfIds?: string[]; pfLevels?: number[]
  parts?: { p: string; skillIds: string[]; start: string | null; end: string | null }[]
}
type ServerEdge = { source: string; target: string; type: string }
type EmployeeParticipation = {
  projectId: string | null
  projectName: string | null
  clients?: { clientId: string; name: string }[]
  domains?: { domainId: string; name: string }[]
  roles?: { roleId: string; name: string; relationType?: string }[]
  skills?: { skillId: string; name: string; relationType?: string }[]
}
type EmployeeCurrentSkill = {
  memberSkillId: string
  skillName: string
  techCategory?: string | null
  standardSkillId?: string | null
  proficiency?: number | null
}
type EmployeeJobSkillset = {
  jobId: string | null
  jobName: string | null
  skillsetId: string | null
  skillsetName: string | null
  level?: number | null
}
type EmployeeDetail = {
  employeeId: string
  name: string | null
  currentTeam?: { teamId: string; name: string } | null
  jobSkillsets?: EmployeeJobSkillset[]
  currentSkills?: EmployeeCurrentSkill[]
  participations?: EmployeeParticipation[]
}
type EmployeeSearchResponse = { items?: EmployeeDetail[] }
type EmployeeListItem = { employeeId: string; name: string | null }
type StdNode = { id: string; t: string; l: string; g: [number, number]; a?: string[]; s?: 1; m?: Record<string, number>; ss?: Record<string, [number, number]>
  pf?: Record<string, number>; pj?: { p: string; s: string[]; a: string | null; b: string | null }[] }
// 사람만: m 산점도 지표, ss 스킬셋별 [수준, 직무별 경력], pf 보유기술별 숙련도 1~3, pj 참여 이력(프로젝트·사용 기술·기간) → 기술 사용 경력
export type Std = { groups: { key: string; name: string; labels: string[] }[]; nodes: StdNode[]; links: number[]; member: object; proj: object; client: object; kind: object }

// 서버 노드 종류 ↔ 화면 노드 종류
const TYPE: Record<string, string> = { EMPLOYEE: 'person', PROJECT: 'proj', SKILL: 'tech', CLIENT: 'client' }
const SERVER_TYPE = Object.fromEntries(Object.entries(TYPE).map(([server, screen]) => [screen, server]))
export const bareId = (id: string) => id.slice(id.indexOf(':') + 1)

type Standard = { standardId: string; name: string; attributes?: Record<string, unknown> | null }
const PAGE = 100 // 서버가 한 번에 주는 최대 개수
// 표준 항목 전체. 첫 페이지로 개수를 알고 나머지는 한꺼번에. 실패한 요청은 캐시에 남기지 않아 다음 호출 때 다시 시도한다.
const standardCache = new Map<string, Promise<Standard[]>>()   // 배경 그래프·기술 분류·도메인이 같은 목록을 한 번만 받게

/** 표준 목록 캐시를 비운다. 그래프 재진입이나 신규 표준 등록 뒤 최신 목록을 받기 위해 쓴다. */
export function clearStandardCache(type?: string): void {
  if (type) standardCache.delete(type)
  else standardCache.clear()
}

function allStandards(type: string): Promise<Standard[]> {
  const cached = standardCache.get(type)
  if (cached) return cached
  const pending = fetchStandards(type).catch(() => {
    if (standardCache.get(type) === pending) standardCache.delete(type)
    return [] as Standard[]
  })
  standardCache.set(type, pending)
  return pending
}
async function fetchStandards(type: string): Promise<Standard[]> {
  const page = (n: number) => apiFetch<{ items: Standard[]; totalElements: number }>('/api/v1/standard-entities', { query: { type, page: n, size: PAGE } })
  const first = await page(0)
  const rest = await Promise.all(Array.from({ length: Math.ceil(first.totalElements / PAGE) - 1 }, (_, i) => page(i + 1)))
  return [first, ...rest].flatMap(p => p.items)
}
const attr = (s: Standard | undefined, key: string) => typeof s?.attributes?.[key] === 'string' ? s.attributes[key] as string : ''

async function searchEmployees(filters?: Record<string, unknown>): Promise<EmployeeDetail[]> {
  const res = await apiFetch<EmployeeSearchResponse>('/api/v1/employees/search', { method: 'POST', body: filters ? { filters } : {} })
  return Array.isArray(res?.items) ? res.items : []
}

/** 배경 그래프. 목업 모드(dev:mock)는 null → iframe 이 자기 목업 데이터(graph-data.js)를 쓴다. */
export async function loadGraph(): Promise<Std | null> {
  if (USE_MOCK_AUTH) return null
  clearStandardCache()
  const [ov, clients, skills, skillsets, jobs, projects, domains, searchItems] = await Promise.all([
    apiFetch<{ nodes: ServerNode[] }>('/api/v1/graph/overview'),
    allStandards('CLIENT'), allStandards('SKILL'), allStandards('SKILLSET'), allStandards('JOB'), allStandards('PROJECT'), allStandards('DOMAIN'),
    searchEmployees().catch(() => [] as EmployeeDetail[]),
  ])
  const byId = (list: Standard[]) => new Map(list.map(x => [x.standardId, x]))
  const client = byId(clients), skill = byId(skills), skillset = byId(skillsets), job = byId(jobs), project = byId(projects), domain = byId(domains)
  const label = new Map(ov.nodes.map(n => [bareId(n.id), n.label]))
  // 직원 검색 결과에서 실제 이름과 프로젝트별 공식 도메인·고객사 표준 ID를 모은다
  const empNames = new Map<string, string>()
  const projectDomains = new Map<string, Map<string, string>>()
  const projectClients = new Map<string, Map<string, string>>()
  for (const emp of searchItems) {
    if (emp.name) empNames.set(emp.employeeId, emp.name)
    for (const p of emp.participations ?? []) {
      if (!p.projectId) continue
      if (p.domains?.length) {
        const map = projectDomains.get(p.projectId) ?? new Map<string, string>()
        for (const d of p.domains) map.set(d.domainId, d.name)
        projectDomains.set(p.projectId, map)
      }
      if (p.clients?.length) {
        const map = projectClients.get(p.projectId) ?? new Map<string, string>()
        for (const c of p.clients) map.set(c.clientId, c.name)
        projectClients.set(p.projectId, map)
      }
    }
  }
  // 묶음: 고객사 그룹(고객사가 2곳 이상인 그룹만: SK그룹 …), 기술 분류(고정 10개 + 미분류 기술이 있으면 '기타'). 순서 = groups 순서 = 노드의 g
  const groupSize = clients.reduce((m, c) => m.set(attr(c, 'groupName'), (m.get(attr(c, 'groupName')) ?? 0) + 1), new Map<string, number>())
  const groupLabels = [...groupSize].filter(([g, n]) => g && n > 1).map(([g]) => g)
  const kindLabels: string[] = [...TECH_CATEGORIES]
  const kindIndex = (skillId: string) => {
    const item = skill.get(skillId)
    if (!item) return -1
    const cat = categoryOfKind(attr(item, 'kind'))
    let idx = kindLabels.indexOf(cat)
    if (idx < 0) { idx = kindLabels.length; kindLabels.push(cat) }
    return idx
  }
  const today = new Date().toISOString().slice(0, 10)
  const ongoing = (p: { start: string | null; end: string | null }) => !!p.start && p.start <= today && (!p.end || p.end >= today)

  const nodes: StdNode[] = [], index = new Map<string, number>()
  const add = (n: StdNode) => { if (!index.has(n.id)) { index.set(n.id, nodes.length); nodes.push(n) } return index.get(n.id)! }
  const weights = new Map<string, number>()
  const link = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; weights.set(k, (weights.get(k) ?? 0) + 1) }

  const employees = ov.nodes.filter(n => n.type === 'EMPLOYEE')
  const busyProjects = new Set(employees.flatMap(e => (e.parts ?? []).filter(ongoing).map(x => x.p)))
  for (const e of employees) {
    const id = bareId(e.id)
    const parts = e.parts ?? []
    const m = Object.fromEntries(Object.entries(e.m ?? {}).filter((x): x is [string, number] => x[1] != null))
    const ss = Object.fromEntries((e.ssIds ?? []).map((sid, i): [string, [number, number]] => [sid, [e.ssLevels![i], e.ssYears![i]]]))
    const pf = Object.fromEntries((e.pfIds ?? []).map((pid, i) => [pid, e.pfLevels![i]]))
    const pj = parts.map(x => ({ p: x.p, s: x.skillIds, a: x.start, b: x.end }))
    const ei = add({ id, t: 'person', l: empNames.get(id) ?? e.label, g: [-1, -1], m, ss, pf, pj, ...(parts.some(ongoing) ? { s: 1 } as const : {}) })
    // 직무 = 가진 스킬셋들의 직무 (overview 에 직무가 없음)
    for (const j of new Set((e.ssIds ?? []).map(sid => attr(skillset.get(sid), 'jobId')).filter(Boolean))) {
      link(ei, add({ id: j, t: 'job', l: job.get(j)?.name ?? j, g: [-1, -1] }))
    }
    for (const part of parts) {
      const pi = add({ id: part.p, t: 'proj', l: label.get(part.p) ?? part.p, g: [-1, -1], ...(busyProjects.has(part.p) ? { s: 1 } as const : {}) })
      link(ei, pi)
      // 고객사 = 검색 API의 공식 clientId 우선, 없으면 programKey(C01_PG01) 앞부분으로 보완
      const officialClients = projectClients.get(part.p)
      const clientIds = officialClients?.size
        ? [...officialClients.keys()]
        : [attr(project.get(part.p), 'programKey').split('_')[0]].filter(Boolean)
      for (const cid of clientIds) {
        const c = client.get(cid)
        const name = c?.name ?? officialClients?.get(cid)
        if (!name) continue
        link(pi, add({ id: cid, t: 'client', l: name, g: [groupLabels.indexOf(attr(c, 'groupName')), -1],
          a: [attr(c, 'legalName'), attr(c, 'englishAbbreviation')].filter(Boolean) }))
      }
      // 도메인 = 검색 API의 공식 domainId
      for (const [dId, dName] of projectDomains.get(part.p) ?? []) {
        link(pi, add({ id: dId, t: 'domain', l: domain.get(dId)?.name ?? dName, g: [-1, -1] }))
      }
      for (const s of part.skillIds) {
        const ti = add({ id: s, t: 'tech', l: label.get(s) ?? skill.get(s)?.name ?? s, g: [-1, kindIndex(s)] })
        link(ei, ti); link(pi, ti)
      }
    }
  }
  // 도메인 10개는 프로젝트가 없어도 늘 표지로 남긴다
  for (const d of domains) add({ id: d.standardId, t: 'domain', l: d.name, g: [-1, -1] })
  const links = [...weights].flatMap(([k, w]) => [...k.split(',').map(Number), w])
  return { groups: [{ key: 'group', name: '고객사 그룹', labels: groupLabels }, { key: 'kind', name: '기술 분류', labels: kindLabels }],
    nodes, links, member: {}, proj: {}, client: {}, kind: {} }   // member·proj·client·kind는 옛 목업 챗봇(api.js)용, 이제 안 씀
}

/** 화면에 그릴 관계 노드 하나 */
export type RelationNode = {
  id: string
  type: string
  label: string
  domainIds?: string[]
  domainLabels?: Record<string, string>
  clientName?: string
  category?: string
  proficiency?: number
  skillsetNames?: string[]
  roleNames?: string[]
  level?: number
}

/** 화면에 그릴 관계 조각. cursor = 다음 페이지 (null 이면 끝) */
export type Relations = {
  nodes: RelationNode[]
  edges: { source: string; target: string; type: string }[]
  cursor?: string | null
}
const toScreen = (nodes: ServerNode[], edges: ServerEdge[]): Relations => ({
  nodes: nodes.map(n => ({ id: bareId(n.id), type: TYPE[n.type] ?? n.type.toLowerCase(), label: n.label,
    ...(Array.isArray(n.properties?.domainIds) ? { domainIds: n.properties.domainIds as string[] } : {}) })),
  edges: edges.map(e => ({ source: bareId(e.source), target: bareId(e.target), type: e.type })),
})
const makeRelations = (source: string, nodes: RelationNode[], edgeType: string): Relations => ({
  nodes, edges: nodes.map(n => ({ source, target: n.id, type: edgeType })), cursor: null,
})

function upsertProject(map: Map<string, RelationNode>, p: EmployeeParticipation) {
  if (!p.projectId) return
  const existing = map.get(p.projectId)
  const dIds = new Set(existing?.domainIds ?? [])
  const dLabels: Record<string, string> = { ...(existing?.domainLabels ?? {}) }
  for (const d of p.domains ?? []) { dIds.add(d.domainId); dLabels[d.domainId] = d.name }
  map.set(p.projectId, {
    id: p.projectId, type: 'proj', label: existing?.label ?? p.projectName ?? p.projectId,
    ...(dIds.size ? { domainIds: [...dIds], domainLabels: dLabels } : {}),
    clientName: existing?.clientName ?? p.clients?.[0]?.name,
  })
}

/** 서버에서 받는 관계 종류 하나: 이웃 노드 종류(이웃 수 키), 관계(GET /neighbors types), 화면 이름 */
export type RelationKind = { nodeType: string; edge: string; name: string }
// 누른 노드 종류 → 서버에서 받을 관계 종류. 함께 일한 사람은 띄우지 않는다.
// 배경 그래프에 있는 관계(프로젝트의 사용 기술, 기술의 사용 프로젝트)는 localNeighbors 로 따로
export const RELATION_KINDS: Record<string, RelationKind[]> = {
  person: [{ nodeType: 'PROJECT', edge: 'PARTICIPATED_IN', name: '참여 프로젝트' }, { nodeType: 'SKILL', edge: 'HAS_SKILL', name: '보유 기술' }],
  proj: [{ nodeType: 'EMPLOYEE', edge: 'PARTICIPATED_IN', name: '참여자' }, { nodeType: 'CLIENT', edge: 'FOR_CLIENT', name: '고객사' }],
  tech: [{ nodeType: 'EMPLOYEE', edge: 'HAS_SKILL', name: '보유 구성원' }],
  client: [{ nodeType: 'PROJECT', edge: 'FOR_CLIENT', name: '프로젝트' }],
}

/** 서버에서 관계를 불러올 수 있는 노드 종류인지 (고객사 그룹·기술 분류 묶음 허브 제외) */
export const hasRelations = (type: string) => type in RELATION_KINDS || type === 'domain' || type === 'job' || type === 'team'
const nodePath = (id: string, type: string) => `/api/v1/graph/nodes/${encodeURIComponent(`${SERVER_TYPE[type]}:${id}`)}`

/** 노드 상세: 이웃 노드 종류별 개수(예: { PROJECT: 40 })와 속성(프로젝트의 domainIds 등) */
export async function loadNode(id: string, type: string): Promise<{ counts: Record<string, number>; properties: Record<string, unknown> }> {
  const detail = await apiFetch<{ neighborCounts?: Record<string, number>; properties?: Record<string, unknown> }>(nodePath(id, type))
  return { counts: detail.neighborCounts ?? {}, properties: detail.properties ?? {} }
}

/** 한 종류의 이웃 page 쪽 (10개씩, cursor 가 undefined 면 처음부터) */
export async function loadMoreRelations(id: string, type: string, kind: RelationKind, cursor?: string): Promise<Relations> {
  const page = await apiFetch<{ nodes: ServerNode[]; edges: ServerEdge[]; nextCursor?: string | null }>(
    `${nodePath(id, type)}/neighbors`, { query: { limit: 10, cursor, types: kind.edge } })
  return { ...toScreen(page.nodes, page.edges), cursor: page.nextCursor ?? null }
}

/** 한 종류의 이웃을 limit 개까지 (서버는 한 번에 10개라 여러 쪽) */
export async function loadRelations(id: string, type: string, kind: RelationKind, limit: number): Promise<Relations> {
  const all: Relations = { nodes: [], edges: [] }
  let cursor: string | null | undefined
  while (all.nodes.filter(n => n.id !== id).length < limit && cursor !== null) {
    const page = await loadMoreRelations(id, type, kind, cursor ?? undefined)
    all.nodes.push(...page.nodes.filter(n => !all.nodes.some(x => x.id === n.id)))
    all.edges.push(...page.edges)
    cursor = page.cursor
  }
  return all
}

/** 도메인 노드 클릭: 직원 검색 API로 해당 도메인에 속한 프로젝트와 참여 구성원을 조회한다. */
export async function loadDomainRelations(domainId: string): Promise<{ projects: Relations; people: Relations }> {
  const items = await searchEmployees({ domainIds: [domainId] })
  const projects = new Map<string, RelationNode>()
  const people: RelationNode[] = []
  const seenPeople = new Set<string>()
  for (const emp of items) {
    const matched = (emp.participations ?? []).filter(p => p.projectId && p.domains?.some(d => d.domainId === domainId))
    if (!matched.length) continue
    if (!seenPeople.has(emp.employeeId)) {
      seenPeople.add(emp.employeeId)
      people.push({ id: emp.employeeId, type: 'person', label: emp.name ?? emp.employeeId })
    }
    for (const p of matched) upsertProject(projects, p)
  }
  return {
    projects: makeRelations(domainId, [...projects.values()], 'IN_DOMAIN'),
    people: makeRelations(domainId, people, 'IN_DOMAIN'),
  }
}

/** 직무 노드 클릭: 직원 검색 API로 해당 직무 구성원과 보유 스킬셋(수준 포함)을 조회한다. */
export async function loadJobRelations(jobId: string): Promise<{ people: Relations }> {
  const items = await searchEmployees({ jobIds: [jobId] })
  const people: RelationNode[] = []
  const seen = new Set<string>()
  for (const emp of items) {
    if (seen.has(emp.employeeId)) continue
    seen.add(emp.employeeId)
    const matched = (emp.jobSkillsets ?? []).filter(js => js.jobId === jobId)
    const skillsetNames = [...new Set(matched.map(js => js.skillsetName).filter((x): x is string => Boolean(x)))]
    const level = Math.max(0, ...matched.map(js => js.level ?? 0))
    people.push({
      id: emp.employeeId, type: 'person', label: emp.name ?? emp.employeeId,
      ...(skillsetNames.length ? { skillsetNames } : {}),
      ...(level ? { level } : {}),
    })
  }
  return { people: makeRelations(jobId, people, 'HAS_JOB') }
}

/** 기술 노드 클릭: 표준 기술(S…) 또는 보유 기술(MS…) 기준으로 사용 프로젝트와 보유·경험 구성원을 한 번에 조회한다. */
export async function loadTechRelations(techId: string): Promise<{ projects: Relations; people: Relations }> {
  const isMemberSkill = /^MS\d/i.test(techId)
  const items = await searchEmployees(isMemberSkill ? { memberSkillIds: [techId] } : { skillIds: [techId] })
  const projects = new Map<string, RelationNode>()
  const people: RelationNode[] = []
  const seenPeople = new Set<string>()
  for (const emp of items) {
    if (!seenPeople.has(emp.employeeId)) {
      seenPeople.add(emp.employeeId)
      const prof = Math.max(0, ...(emp.currentSkills ?? [])
        .filter(s => s.memberSkillId === techId || s.standardSkillId === techId)
        .map(s => s.proficiency ?? 0))
      people.push({ id: emp.employeeId, type: 'person', label: emp.name ?? emp.employeeId, ...(prof ? { proficiency: prof } : {}) })
    }
    if (!isMemberSkill) {
      for (const p of emp.participations ?? []) {
        if (p.skills?.some(sk => sk.skillId === techId)) upsertProject(projects, p)
      }
    }
  }
  people.sort((a, b) => (b.proficiency ?? 0) - (a.proficiency ?? 0) || a.label.localeCompare(b.label))
  return {
    projects: makeRelations(techId, [...projects.values()], 'USED_SKILL'),
    people: makeRelations(techId, people, 'HAS_SKILL'),
  }
}

/** 고객사 노드 클릭: 직원 검색 API로 해당 고객사의 프로젝트(도메인 포함)와 참여 구성원을 조회한다. */
export async function loadClientRelations(clientId: string): Promise<{ projects: Relations; people: Relations }> {
  const items = await searchEmployees({ clientIds: [clientId] })
  const projects = new Map<string, RelationNode>()
  const people: RelationNode[] = []
  const seenPeople = new Set<string>()
  for (const emp of items) {
    const matched = (emp.participations ?? []).filter(p => p.projectId && p.clients?.some(c => c.clientId === clientId))
    if (!matched.length) continue
    if (!seenPeople.has(emp.employeeId)) {
      seenPeople.add(emp.employeeId)
      people.push({ id: emp.employeeId, type: 'person', label: emp.name ?? emp.employeeId })
    }
    for (const p of matched) upsertProject(projects, p)
  }
  return {
    projects: makeRelations(clientId, [...projects.values()], 'FOR_CLIENT'),
    people: makeRelations(clientId, people, 'FOR_CLIENT'),
  }
}

/** 프로젝트 노드 클릭: 직원 검색 API로 참여자(역할 포함)·사용 기술·공식 고객사·도메인을 한 번에 조회한다. */
export async function loadProjectRelations(projectId: string): Promise<{ people: Relations; skills: Relations; clients: Relations; domains: Relations }> {
  const items = await searchEmployees({ projectIds: [projectId] })
  const people = new Map<string, { label: string; roles: Set<string> }>()
  const skills = new Map<string, RelationNode>()
  const clients = new Map<string, RelationNode>()
  const domains = new Map<string, RelationNode>()
  for (const emp of items) {
    const matched = (emp.participations ?? []).filter(p => p.projectId === projectId)
    if (!matched.length) continue
    const entry = people.get(emp.employeeId) ?? { label: emp.name ?? emp.employeeId, roles: new Set<string>() }
    for (const p of matched) {
      for (const r of p.roles ?? []) if (r.name) entry.roles.add(r.name)
      for (const sk of p.skills ?? []) if (sk.skillId && !skills.has(sk.skillId)) skills.set(sk.skillId, { id: sk.skillId, type: 'tech', label: sk.name || sk.skillId })
      for (const c of p.clients ?? []) if (c.clientId && !clients.has(c.clientId)) clients.set(c.clientId, { id: c.clientId, type: 'client', label: c.name })
      for (const d of p.domains ?? []) if (d.domainId && !domains.has(d.domainId)) domains.set(d.domainId, { id: d.domainId, type: 'domain', label: d.name })
    }
    people.set(emp.employeeId, entry)
  }
  const personNodes: RelationNode[] = [...people].map(([id, p]) => ({
    id, type: 'person', label: p.label, ...(p.roles.size ? { roleNames: [...p.roles] } : {}),
  }))
  return {
    people: makeRelations(projectId, personNodes, 'PARTICIPATED_IN'),
    skills: makeRelations(projectId, [...skills.values()], 'USED_SKILL'),
    clients: makeRelations(projectId, [...clients.values()], 'FOR_CLIENT'),
    domains: makeRelations(projectId, [...domains.values()], 'IN_DOMAIN'),
  }
}

/** 팀 노드 클릭: 직원 목록 API(GET /api/v1/employees?teamId=...)로 소속 구성원을 조회한다. */
export async function loadTeamRelations(teamId: string): Promise<{ people: Relations }> {
  const items = await apiFetchAll<EmployeeListItem>('/api/v1/employees', { teamId })
  const nodes: RelationNode[] = items.map(e => ({ id: e.employeeId, type: 'person', label: e.name ?? e.employeeId }))
  return { people: makeRelations(teamId, nodes, 'IN_TEAM') }
}

/** 구성원 노드 클릭: 직원 상세 API 한 번으로 참여 프로젝트(다중 도메인·고객사 포함), 통합 보유 기술(standardSkillId 우선), 직무, 소속 팀을 받는다. */
export async function loadPersonRelations(employeeId: string): Promise<{ projects: Relations; skills: Relations; jobs: Relations; team: Relations }> {
  const [detail, stdSkills] = await Promise.all([
    apiFetch<EmployeeDetail>(`/api/v1/employees/${encodeURIComponent(employeeId)}`),
    allStandards('SKILL'),
  ])
  const stdSkillName = new Map(stdSkills.map(s => [s.standardId, s.name]))
  const projects = new Map<string, RelationNode>()
  for (const p of detail.participations ?? []) upsertProject(projects, p)

  const skills = new Map<string, RelationNode>()
  for (const s of detail.currentSkills ?? []) {
    const resolvedId = s.standardSkillId?.trim() || s.memberSkillId
    if (!resolvedId) continue
    const existing = skills.get(resolvedId)
    const prof = Math.max(existing?.proficiency ?? 0, s.proficiency ?? 0)
    skills.set(resolvedId, {
      id: resolvedId, type: 'tech',
      label: existing?.label ?? (s.standardSkillId ? stdSkillName.get(resolvedId) : undefined) ?? (s.skillName || resolvedId),
      category: existing?.category ?? (s.techCategory ? categoryOfMemberSkill(s.techCategory) : undefined),
      ...(prof ? { proficiency: prof } : {}),
    })
  }
  const jobs = new Map<string, RelationNode>()
  for (const js of detail.jobSkillsets ?? []) {
    if (js.jobId && !jobs.has(js.jobId)) jobs.set(js.jobId, { id: js.jobId, type: 'job', label: js.jobName ?? js.jobId })
  }
  const teamNodes: RelationNode[] = detail.currentTeam?.teamId
    ? [{ id: detail.currentTeam.teamId, type: 'team', label: detail.currentTeam.name }]
    : []
  return {
    projects: makeRelations(employeeId, [...projects.values()], 'PARTICIPATED_IN'),
    skills: makeRelations(employeeId, [...skills.values()], 'HAS_SKILL'),
    jobs: makeRelations(employeeId, [...jobs.values()], 'HAS_JOB'),
    team: makeRelations(employeeId, teamNodes, 'IN_TEAM'),
  }
}

/** 배경 그래프에서 그 노드와 선으로 이어진 t 종류 노드 (참여 이력에서 만든 프로젝트─기술 등) */
export function localNeighbors(std: Std, id: string, t: string): Relations {
  const at = std.nodes.findIndex(n => n.id === id)
  const found: StdNode[] = []
  for (let k = 0; at >= 0 && k < std.links.length; k += 3) {
    const other = std.links[k] === at ? std.links[k + 1] : std.links[k + 1] === at ? std.links[k] : -1
    if (other >= 0 && std.nodes[other].t === t) found.push(std.nodes[other])
  }
  return { nodes: found.map(n => ({ id: n.id, type: t, label: n.l })), edges: found.map(n => ({ source: id, target: n.id, type: 'LOCAL' })), cursor: null }
}

/** 도메인 표준 이름 (ID → 이름) */
export async function domainNames(): Promise<Map<string, string>> {
  return new Map((await allStandards('DOMAIN')).map(d => [d.standardId, d.name]))
}

/** 기술 ID → 기술 분류 10개 중 하나 (일반 기술은 kind, 구성원 보유 기술은 category 를 config/techCategories 대응표로) */
export async function techCategories(): Promise<Map<string, string>> {
  const [skills, memberSkills] = await Promise.all([allStandards('SKILL'), allStandards('MEMBER_SKILL')])
  return new Map([...skills.map(x => [x.standardId, categoryOfKind(attr(x, 'kind'))] as const),
    ...memberSkills.map(x => [x.standardId, categoryOfMemberSkill(attr(x, 'category'))] as const)])
}

/** 보유기술 표준 ID(MS…) → 연결된 표준 기술 ID(S…). 표준 항목에 standardSkillId가 있는 항목만 담는다. */
export async function memberSkillStandards(): Promise<Map<string, string>> {
  const memberSkills = await allStandards('MEMBER_SKILL')
  const map = new Map<string, string>()
  for (const item of memberSkills) {
    const stdId = attr(item, 'standardSkillId').trim()
    if (stdId) map.set(item.standardId, stdId)
  }
  return map
}

/** 프로젝트 → 고객사 (배경 그래프의 프로젝트─고객사 선) */
export function clientsOfProjects(std: Std): Map<string, { id: string; label: string }> {
  const map = new Map<string, { id: string; label: string }>()
  for (let k = 0; k < std.links.length; k += 3) {
    const a = std.nodes[std.links[k]], b = std.nodes[std.links[k + 1]]
    const [p, c] = a.t === 'proj' && b.t === 'client' ? [a, b] : b.t === 'proj' && a.t === 'client' ? [b, a] : []
    if (p && c) map.set(p.id, { id: c.id, label: c.l })
  }
  return map
}

/** 프로젝트 → 도메인 ID 목록 (배경 그래프의 프로젝트─도메인 선) */
export function domainsOfProjects(std: Std): Map<string, string[]> {
  const map = new Map<string, string[]>()
  for (let k = 0; k < std.links.length; k += 3) {
    const a = std.nodes[std.links[k]], b = std.nodes[std.links[k + 1]]
    const [p, d] = a.t === 'proj' && b.t === 'domain' ? [a, b] : b.t === 'proj' && a.t === 'domain' ? [b, a] : []
    if (p && d) {
      const list = map.get(p.id) ?? []
      if (!list.includes(d.id)) list.push(d.id)
      map.set(p.id, list)
    }
  }
  return map
}
