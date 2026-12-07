// 그래프 화면 배경(전체 그래프)과 노드 관계. 서버 GET /api/v1/graph/overview → iframe(public/graph/index.html)이 읽는 STD 모양 { groups, nodes, links }
// overview 에는 관계(edge)가 없어서 구성원의 참여 이력(parts)으로 구성원─프로젝트─기술 선을 만들고,
// 표준 항목으로 고객사(프로젝트 programKey 앞부분)·고객사 그룹·기술 분류·직무(구성원 스킬셋의 직무)를 붙인다.
// 그 밖의 관계(보유 기술, 함께 일한 사람 등)는 노드를 누를 때 loadRelations 로 불러온다. 도메인은 일괄로 받을 API가 없어 빠진다.
// 노드 ID는 서버 ID의 접두어(EMPLOYEE: 등)를 뗀 표준 ID(V001 · P0296 · S001 · C18) — 챗봇 결과 노드가 같은 ID의 배경 노드를 재사용함
import { USE_MOCK_AUTH } from '../config/api'
import { categoryOfKind, categoryOfMemberSkill, TECH_CATEGORIES } from '../config/techCategories'
import { apiFetch } from './api'

type ServerNode = {
  id: string; type: string; label: string; properties?: Record<string, unknown>
  // EMPLOYEE 만: 산점도 지표, 스킬셋·보유기술 수준, 참여 이력
  m?: Record<string, number | null>; ssIds?: string[]; ssLevels?: number[]; ssYears?: number[]; pfIds?: string[]; pfLevels?: number[]
  parts?: { p: string; skillIds: string[]; start: string | null; end: string | null }[]
}
type ServerEdge = { source: string; target: string; type: string }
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
// 표준 항목 전체. 첫 페이지로 개수를 알고 나머지는 한꺼번에. 실패하면 그 종류 없이 그린다 (배경 그래프는 계속 보이게)
const standardCache = new Map<string, Promise<Standard[]>>()   // 배경 그래프·기술 분류·도메인이 같은 목록을 한 번만 받게
function allStandards(type: string): Promise<Standard[]> {
  if (!standardCache.has(type)) standardCache.set(type, fetchStandards(type))
  return standardCache.get(type)!
}
async function fetchStandards(type: string): Promise<Standard[]> {
  const page = (n: number) => apiFetch<{ items: Standard[]; totalElements: number }>('/api/v1/standard-entities', { query: { type, page: n, size: PAGE } })
  try {
    const first = await page(0)
    const rest = await Promise.all(Array.from({ length: Math.ceil(first.totalElements / PAGE) - 1 }, (_, i) => page(i + 1)))
    return [first, ...rest].flatMap(p => p.items)
  } catch { return [] }
}
const attr = (s: Standard | undefined, key: string) => typeof s?.attributes?.[key] === 'string' ? s.attributes[key] as string : ''

/** 배경 그래프. 목업 모드(dev:mock)는 null → iframe 이 자기 목업 데이터(graph-data.js)를 쓴다. */
export async function loadGraph(): Promise<Std | null> {
  if (USE_MOCK_AUTH) return null
  const [ov, clients, skills, skillsets, jobs, projects, domains] = await Promise.all([apiFetch<{ nodes: ServerNode[] }>('/api/v1/graph/overview'),
    ...['CLIENT', 'SKILL', 'SKILLSET', 'JOB', 'PROJECT', 'DOMAIN'].map(allStandards)] as const)
  const byId = (list: Standard[]) => new Map(list.map(x => [x.standardId, x]))
  const client = byId(clients), skill = byId(skills), skillset = byId(skillsets), job = byId(jobs), project = byId(projects)
  const label = new Map(ov.nodes.map(n => [bareId(n.id), n.label]))
  // 묶음: 고객사 그룹(고객사가 2곳 이상인 그룹만: SK그룹 …), 기술 분류(고정 10개, config/techCategories). 순서 = groups 순서 = 노드의 g
  const groupSize = clients.reduce((m, c) => m.set(attr(c, 'groupName'), (m.get(attr(c, 'groupName')) ?? 0) + 1), new Map<string, number>())
  const groupLabels = [...groupSize].filter(([g, n]) => g && n > 1).map(([g]) => g)
  const kindLabels: string[] = [...TECH_CATEGORIES]
  const today = new Date().toISOString().slice(0, 10)
  const ongoing = (p: { start: string | null; end: string | null }) => !!p.start && p.start <= today && (!p.end || p.end >= today)

  const nodes: StdNode[] = [], index = new Map<string, number>()
  const add = (n: StdNode) => { if (!index.has(n.id)) { index.set(n.id, nodes.length); nodes.push(n) } return index.get(n.id)! }
  const weights = new Map<string, number>()
  const link = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; weights.set(k, (weights.get(k) ?? 0) + 1) }

  const employees = ov.nodes.filter(n => n.type === 'EMPLOYEE')
  const busyProjects = new Set(employees.flatMap(e => (e.parts ?? []).filter(ongoing).map(x => x.p)))
  for (const e of employees) {
    const parts = e.parts ?? []
    const m = Object.fromEntries(Object.entries(e.m ?? {}).filter((x): x is [string, number] => x[1] != null))
    const ss = Object.fromEntries((e.ssIds ?? []).map((id, i): [string, [number, number]] => [id, [e.ssLevels![i], e.ssYears![i]]]))
    const pf = Object.fromEntries((e.pfIds ?? []).map((id, i) => [id, e.pfLevels![i]]))
    const pj = parts.map(x => ({ p: x.p, s: x.skillIds, a: x.start, b: x.end }))
    const ei = add({ id: bareId(e.id), t: 'person', l: e.label, g: [-1, -1], m, ss, pf, pj, ...(parts.some(ongoing) ? { s: 1 } as const : {}) })
    // 직무 = 가진 스킬셋들의 직무 (overview 에 직무가 없음)
    for (const j of new Set((e.ssIds ?? []).map(id => attr(skillset.get(id), 'jobId')).filter(Boolean))) {
      link(ei, add({ id: j, t: 'job', l: job.get(j)?.name ?? j, g: [-1, -1] }))
    }
    for (const part of parts) {
      const pi = add({ id: part.p, t: 'proj', l: label.get(part.p) ?? part.p, g: [-1, -1], ...(busyProjects.has(part.p) ? { s: 1 } as const : {}) })
      link(ei, pi)
      // 고객사 = programKey(C01_PG01) 앞부분 (FOR_CLIENT 관계와 같음)
      const c = client.get(attr(project.get(part.p), 'programKey').split('_')[0])
      if (c) link(pi, add({ id: c.standardId, t: 'client', l: c.name, g: [groupLabels.indexOf(attr(c, 'groupName')), -1],
        a: [attr(c, 'legalName'), attr(c, 'englishAbbreviation')].filter(Boolean) }))
      for (const s of part.skillIds) {
        const ti = add({ id: s, t: 'tech', l: label.get(s) ?? skill.get(s)?.name ?? s, g: [-1, kindLabels.indexOf(categoryOfKind(attr(skill.get(s), 'kind')))] })
        link(ei, ti); link(pi, ti)
      }
    }
  }
  // 도메인 10개는 늘 표지로 (overview 에 프로젝트 도메인이 없어 선은 없음)
  for (const d of domains) add({ id: d.standardId, t: 'domain', l: d.name, g: [-1, -1] })
  const links = [...weights].flatMap(([k, w]) => [...k.split(',').map(Number), w])
  return { groups: [{ key: 'group', name: '고객사 그룹', labels: groupLabels }, { key: 'kind', name: '기술 분류', labels: kindLabels }],
    nodes, links, member: {}, proj: {}, client: {}, kind: {} }   // member·proj·client·kind는 옛 목업 챗봇(api.js)용, 이제 안 씀
}

/** 화면에 그릴 관계 조각. cursor = 다음 페이지 (null 이면 끝) */
export type Relations = {
  nodes: { id: string; type: string; label: string; domainIds?: string[] }[]   // domainIds: 프로젝트만
  edges: { source: string; target: string; type: string }[]
  cursor?: string | null
}
const toScreen = (nodes: ServerNode[], edges: ServerEdge[]): Relations => ({
  nodes: nodes.map(n => ({ id: bareId(n.id), type: TYPE[n.type] ?? n.type.toLowerCase(), label: n.label,
    ...(Array.isArray(n.properties?.domainIds) ? { domainIds: n.properties.domainIds as string[] } : {}) })),
  edges: edges.map(e => ({ source: bareId(e.source), target: bareId(e.target), type: e.type })),
})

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

/** 서버에서 관계를 불러올 수 있는 노드 종류인지 (직무·고객사 그룹 등은 아님) */
export const hasRelations = (type: string) => type in RELATION_KINDS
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

// 도메인 이름 (10개). overview 에 프로젝트 도메인이 없어, 프로젝트를 누를 때 그 노드의 domainIds 를 이름으로 바꾸는 데 쓴다
export async function domainNames(): Promise<Map<string, string>> {
  return new Map((await allStandards('DOMAIN')).map(d => [d.standardId, d.name]))
}

/** 기술 ID → 기술 분류 10개 중 하나 (일반 기술은 kind, 구성원 보유 기술은 category 를 config/techCategories 대응표로) */
export async function techCategories(): Promise<Map<string, string>> {
  const [skills, memberSkills] = await Promise.all([allStandards('SKILL'), allStandards('MEMBER_SKILL')])
  return new Map([...skills.map(x => [x.standardId, categoryOfKind(attr(x, 'kind'))] as const),
    ...memberSkills.map(x => [x.standardId, categoryOfMemberSkill(attr(x, 'category'))] as const)])
}

/** 프로젝트 → 고객사 (배경 그래프의 프로젝트─고객사 선, programKey 로 만든 것) */
export function clientsOfProjects(std: Std): Map<string, { id: string; label: string }> {
  const map = new Map<string, { id: string; label: string }>()
  for (let k = 0; k < std.links.length; k += 3) {
    const a = std.nodes[std.links[k]], b = std.nodes[std.links[k + 1]]
    const [p, c] = a.t === 'proj' && b.t === 'client' ? [a, b] : b.t === 'proj' && a.t === 'client' ? [b, a] : []
    if (p && c) map.set(p.id, { id: c.id, label: c.l })
  }
  return map
}
