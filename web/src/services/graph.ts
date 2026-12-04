// local: 그래프 화면 배경(전체 그래프)을 Neo4j에서. 서버 GET /api/v1/graph/overview(구성원·참여·프로젝트·고객사)
// + 표준 목록(이름·고객사 그룹·기술 분류) → iframe(public/graph/index.html)이 읽는 STD 모양 { groups, nodes, links }
// 노드 ID는 표준 ID 그대로(V001 · P0296 · S001 · C18 · D07 · J05) — 챗봇 결과 노드가 같은 ID의 배경 노드를 재사용함
import { apiFetch } from './api'
import { getStandards } from './standards'

type Overview = {
  employees: { id: string; name: string | null; jobIds: string[]; m?: Record<string, number | null>; ssIds?: string[]; ssLevels?: number[]; ssYears?: number[]; pfIds?: string[]; pfLevels?: number[]; parts: { p: string; skillIds: string[]; start: string | null; end: string | null }[] }[]
  projects: { id: string; name: string | null; domainIds: string[]; clientIds: string[] }[]
}
type StdNode = { id: string; t: string; l: string; g: [number, number]; a?: string[]; s?: 1; m?: Record<string, number>; ss?: Record<string, [number, number]>
  pf?: Record<string, number>; pj?: { p: string; s: string[]; a: string | null; b: string | null }[] }
// 사람만: m 산점도 지표, ss 스킬셋별 [수준, 직무별 경력], pf 보유기술별 숙련도 1~3, pj 참여 이력(프로젝트·사용 기술·기간) → 기술 사용 경력
export type Std = { groups: { key: string; name: string; labels: string[] }[]; nodes: StdNode[]; links: number[]; member: object; proj: object; client: object; kind: object }

export async function loadGraph(): Promise<Std> {
  const [ov, companies, skills, domains, jobs] = await Promise.all([
    apiFetch<Overview>('/api/v1/graph/overview'), getStandards('company'), getStandards('skill'), getStandards('domain'), getStandards('job')])
  const row = (rows: string[][]) => new Map(rows.map(r => [r[0], r]))
  const company = row(companies), skill = row(skills), domain = row(domains), job = row(jobs)
  const today = new Date().toISOString().slice(0, 10)
  const ongoing = (p: { start: string | null; end: string | null }) => !!p.start && p.start <= today && (!p.end || p.end >= today)

  // 묶음: 고객사 그룹(company 5번째 칸), 기술 분류(skill 3번째 칸). 순서 = groups 순서 = 노드의 g
  const groupLabels = [...new Set(companies.map(r => r[4]).filter(Boolean))]
  const kindLabels = [...new Set(skills.map(r => r[2]).filter(Boolean))]
  const nodes: StdNode[] = [], index = new Map<string, number>()
  const add = (n: StdNode) => { if (!index.has(n.id)) { index.set(n.id, nodes.length); nodes.push(n) } return index.get(n.id)! }
  const weights = new Map<string, number>()
  const link = (a: number, b: number) => { const k = a < b ? `${a},${b}` : `${b},${a}`; weights.set(k, (weights.get(k) ?? 0) + 1) }

  const projects = new Map(ov.projects.map(p => [p.id, p]))
  const busyProjects = new Set(ov.employees.flatMap(e => e.parts.filter(ongoing).map(x => x.p)))
  const addProject = (id: string) => {
    const p = projects.get(id)
    const pi = add({ id, t: 'proj', l: p?.name ?? id, g: [-1, -1], ...(busyProjects.has(id) ? { s: 1 } as const : {}) })
    for (const c of p?.clientIds ?? []) {
      const r = company.get(c)
      link(pi, add({ id: c, t: 'client', l: r?.[1] ?? c, g: [r?.[4] ? groupLabels.indexOf(r[4]) : -1, -1], a: r ? [r[2], r[3]].filter(Boolean) : [] }))
    }
    for (const d of p?.domainIds ?? []) link(pi, add({ id: d, t: 'domain', l: domain.get(d)?.[1] ?? d, g: [-1, -1] }))
    return pi
  }
  const addTech = (id: string) => {
    const r = skill.get(id)
    return add({ id, t: 'tech', l: r?.[1] ?? id, g: [-1, r?.[2] ? kindLabels.indexOf(r[2]) : -1] })
  }
  for (const e of ov.employees) {
    const m = Object.fromEntries(Object.entries(e.m ?? {}).filter((x): x is [string, number] => x[1] != null))
    const ss = Object.fromEntries((e.ssIds ?? []).map((id, i): [string, [number, number]] => [id, [e.ssLevels![i], e.ssYears![i]]]))
    const pf = Object.fromEntries((e.pfIds ?? []).map((id, i) => [id, e.pfLevels![i]]))
    const pj = e.parts.map(x => ({ p: x.p, s: x.skillIds, a: x.start, b: x.end }))
    const ei = add({ id: e.id, t: 'person', l: e.name ?? e.id, g: [-1, -1], m, ss, pf, pj, ...(e.parts.some(ongoing) ? { s: 1 } as const : {}) })
    for (const j of e.jobIds) link(ei, add({ id: j, t: 'job', l: job.get(j)?.[1] ?? j, g: [-1, -1] }))
    for (const part of e.parts) {
      const pi = addProject(part.p)
      link(ei, pi)
      for (const s of part.skillIds) { const ti = addTech(s); link(ei, ti); link(pi, ti) }
    }
  }
  const links = [...weights].flatMap(([k, w]) => [...k.split(',').map(Number), w])
  return { groups: [{ key: 'group', name: '고객사 그룹', labels: groupLabels }, { key: 'kind', name: '기술 분류', labels: kindLabels }],
    nodes, links, member: {}, proj: {}, client: {}, kind: {} }   // member·proj·client·kind는 옛 목업 챗봇(api.js)용, 이제 안 씀
}
