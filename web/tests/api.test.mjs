import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = fileURLToPath(new URL('../src/', import.meta.url))
const KEY = 'jevra.auth.refresh'
const users = { pm: { id: 1, email: 'pm@sk.com', name: '홍길동', role: 'PM', employeeId: 'V072' } }

const json = (status, body) => new Response(JSON.stringify(body), { status })
const problem = (status, detail) => json(status, { status, detail })

// 그래프·챗봇: 배포 서버 응답을 줄인 예시 (2026-12-07 확인)
const overview = { countsByType: { EMPLOYEE: 1, PROJECT: 2, SKILL: 1, CLIENT: 1 }, nodes: [
  { id: 'EMPLOYEE:V026', type: 'EMPLOYEE', label: 'V026', degree: 3, m: { level: null, career: 34.8 }, ssIds: ['SS01'], ssLevels: [3], ssYears: [5], pfIds: [], pfLevels: [],
    parts: [{ p: 'P0079', skillIds: ['S270'], start: '2023-01-07', end: '2023-11-12' }, { p: 'P0080', skillIds: [], start: '2025-01-01', end: null }] },
  { id: 'PROJECT:P0079', type: 'PROJECT', label: '물류 플랫폼 구축', degree: 2 },
  { id: 'PROJECT:P0080', type: 'PROJECT', label: '운영', degree: 1 },
  { id: 'SKILL:S270', type: 'SKILL', label: 'Linux', degree: 2 },
  { id: 'CLIENT:C07', type: 'CLIENT', label: 'SK스퀘어', degree: 0 },
] }
const standards = {
  CLIENT: [{ standardId: 'C07', name: 'SK스퀘어', attributes: { groupName: 'SK그룹', legalName: '에스케이스퀘어 주식회사', englishAbbreviation: 'SKSQ' } },
    { standardId: 'C02', name: 'SK텔레콤', attributes: { groupName: 'SK그룹' } }, { standardId: 'C50', name: '농심', attributes: { groupName: '농심그룹' } }],
  SKILL: [{ standardId: 'S270', name: 'Linux', attributes: { kind: '운영체제·인프라·가상화' } }],
  MEMBER_SKILL: [{ standardId: 'MS003', name: 'Java 개발', attributes: { category: '백엔드 개발_프로그래밍 언어' } }],
  SKILLSET: [{ standardId: 'SS01', name: 'Application PM', attributes: { jobId: 'J01' } }],
  JOB: [{ standardId: 'J01', name: 'Project Management', attributes: {} }],
  DOMAIN: [{ standardId: 'D05', name: '제조', attributes: {} }],
  PROJECT: [{ standardId: 'P0079', name: '물류 플랫폼 구축', attributes: { programKey: 'C07_PG01' } }, { standardId: 'P0080', name: '운영', attributes: { programKey: 'C99_PG01' } }],
}
const employeeDetails = [
  { employeeId: 'V026', name: '김철수', currentTeam: { teamId: 'T001', name: '플랫폼팀' }, jobSkillsets: [
    { jobId: 'J01', jobName: 'Project Management', skillsetId: 'SS01', skillsetName: 'Application PM', level: 4 },
  ], currentSkills: [
    { memberSkillId: 'MS003', skillName: 'Linux 운영', techCategory: '운영체제·인프라·가상화', standardSkillId: 'S270', proficiency: 3 },
    { memberSkillId: 'MS999', skillName: '신규 기술', techCategory: '미분류 영역', standardSkillId: null, proficiency: 2 },
  ], participations: [
    { projectId: 'P0079', projectName: '물류 플랫폼 구축', clients: [{ clientId: 'C07', name: 'SK스퀘어' }], domains: [{ domainId: 'D05', name: '제조' }],
      roles: [{ roleId: 'R01', name: 'PM' }], skills: [{ skillId: 'S270', name: 'Linux' }] },
    { projectId: 'P0079', projectName: '물류 플랫폼 구축', clients: [{ clientId: 'C07', name: 'SK스퀘어' }], domains: [{ domainId: 'D07', name: '제1금융' }],
      roles: [{ roleId: 'R02', name: 'PL' }], skills: [{ skillId: 'S270', name: 'Linux' }] },
    { projectId: 'P0080', projectName: '운영', clients: [], domains: [], roles: [], skills: [] },
  ] },
]
const chatAnswer = { type: 'answer', status: 'OK', message: null,
  query: { intent: 'employee_search', filters: { skillIds: ['S001'], jobIds: ['J05'] }, target: {}, limit: 20 },
  resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', confidence: 1 }, { text: '개발자', field: 'jobIds', standardIds: ['J05'], status: 'linked', confidence: 1 }],
  results: [{ employeeId: 'V174', name: 'V174', careerYears: 39.6, availableFrom: null, jobIds: ['J05'], memberSkillIds: ['MS031'],
    projects: [{ projectId: 'P0487', name: '생산 이력 마이그레이션', start: '2025-07', end: '2025-10', roleIds: ['R07'], skillIds: ['S001'], clientIds: ['C28'], domainIds: ['D05'] }] }],
  graph: { nodes: [], edges: [] }, compare: null, distribution: null, names: { S001: 'Java', J05: '개발자', R07: '개발자', MS031: 'Java 숙련' } }
const chatReview = { type: 'answer', status: 'OK', query: { intent: 'project_review', filters: { clientIds: ['C18'] }, limit: 20 },
  resolved: [{ text: '한국철도공사', field: 'clientIds', standardIds: ['C18'], status: 'linked' }],
  results: [{ projectId: 'P0296', name: '온라인 업무 포털 구축', domainIds: ['D06'], requiredSkills: [{ skillId: 'S071', name: 'Spring Boot' }],
    participants: [{ employeeId: 'V013', name: 'V013', roleIds: [] }, { employeeId: 'V187', name: 'V187', roleIds: ['R01'] }] }],
  names: { C18: '한국철도공사', R01: 'PM' } }
const chatReplies = {
  review: chatReview,
  clarify: { type: 'clarify', about: 'purpose', question: '어떤 용도로 찾으세요?', options: [{ label: '투입 가능한 사람 찾기', intent: 'available_staff' }], resolved: [], pending: { filters: { jobIds: ['J05'] } } },
  notice: { type: 'notice', reason: 'OUT_OF_SCOPE', message: '인재·프로젝트 검색과 관련된 질문에만 답할 수 있어요.' },
  // 사람 한 명 + 펼칠 정보: AI 는 분기·펼칠 것·보여 줄 방식을 query 안에 넣어 보낸다
  detail: { ...chatAnswer, query: { intent: 'employee_detail', filters: {}, target: { employeeName: 'V174' }, limit: 20, branch: 'people', expand: ['skill', 'project'], view: 'graph' },
    resolved: [{ text: 'V174', field: 'employeeName', standardIds: [], status: 'name' }] },
  no_team: { type: 'answer', status: 'NO_TEAM', message: '로그인한 계정에 연결된 팀이 없어 팀원 안에서 찾을 수 없어요.', results: [] },
  agent_people: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 3명을 찾았어요. 자격증 조건은 반영하지 못했어요.',
    query: { intent: 'available_staff', branch: 'people', view: 'graph', expand: ['domain'], filters: { skillIds: ['S001'], clientIds: ['C02'] }, limit: 20 },
    resolved: [
      { text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' },
      { text: 'SK텔레콤', field: 'clientIds', standardIds: ['C02'], status: 'linked', name: 'SK텔레콤' },
      { text: '자격증', field: 'certificationIds', standardIds: ['CE021'], status: 'linked', name: '정보처리기사' },
    ],
    results: [
      { employeeId: 'V010', name: '김이박', careerYears: 18.0, availableFrom: '2027-01', memberSkillIds: ['MS001'], projects: [{ projectId: 'P0010', name: 'SKT 코어', start: '2025-01', end: '2026-12', roleIds: ['R07'], skillIds: ['S001'], clientIds: ['C02'], domainIds: ['D01'] }] },
      { employeeId: 'V020', name: '박최정', careerYears: 16.5, availableFrom: '2026-12', memberSkillIds: ['MS001'], projects: [{ projectId: 'P0020', name: 'SKT 클라우드', start: '2024-01', end: '2026-11', roleIds: ['R07'], skillIds: ['S001'], clientIds: ['C02'], domainIds: ['D02'] }] },
    ],
    score: {
      conditions: [
        { key: 'c0', label: 'Java', kind: '기술', field: 'skillIds', ids: ['S001'] },
        { key: 'c1', label: 'SK텔레콤', kind: '고객사', field: 'clientIds', ids: ['C02'] },
      ],
      rows: [
        { employeeId: 'V020', rank: 1, recommended: true, recommend: 0.91, scores: { c0: 0.95, c1: 0.92 } },
        { employeeId: 'V010', rank: 2, recommended: true, recommend: 0.72, scores: { c0: 0.80, c1: 0.65 } },
        { employeeId: 'V030', rank: 3, recommended: true, recommend: 0.50, scores: { c0: 0.55, c1: 0.50 } },
      ],
      axes: ['c0', 'c1'],
      notes: ['1명은 추가 확인이 필요합니다.'],
    },
    evidence: [
      { employeeId: 'V020', profileStatus: 'available', nodes: [{ type: 'domain', id: 'D02', name: '통신', source: 'graph' }], notes: [] },
      { employeeId: 'V010', profileStatus: 'missing', nodes: [{ type: 'domain', id: 'D01', name: '공공', source: 'graph' }], notes: ['원문 경력 MD 가 없거나 비어 있습니다.'] },
    ],
    unapplied: [{ field: 'certificationIds', reason: 'UNSUPPORTED' }],
    names: { S001: 'Java', C02: 'SK텔레콤', D01: '공공', D02: '통신', MS001: 'Java' },
  },
  agent_dist: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 61명을 찾았어요.',
    query: { intent: 'project_review', branch: 'aggregate', view: 'aggregate', expand: ['role'], filters: { projectStatus: 'ended' }, limit: 20 },
    resolved: [{ text: '결제 정산 시스템', field: 'projectIds', standardIds: ['P001', 'P002'], status: 'linked', vague: true }],
    results: [],
    distribution: {
      totalEmployees: 61,
      roles: [{ id: 'R01', name: 'PM', count: 12, group: null }, { id: 'R07', name: '개발자', count: 40, group: null }],
      jobs: [{ id: 'J05', name: 'Application Dev', count: 35, group: null }],
    },
    names: { R01: 'PM', R07: '개발자', J05: 'Application Dev' },
  },
  agent_compare_skill: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 1명을 찾았어요.',
    query: { intent: 'growth_check', branch: 'growth', view: 'average', target: { employeeName: 'V014' } },
    resolved: [{ text: 'V014', field: 'employeeName', standardIds: [], status: 'name', name: 'V014' }, { text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' }],
    results: [{ employeeId: 'V014', name: 'V014', careerYears: 8.5, projects: [] }],
    compare: {
      status: 'OK', basis: 'MEMBER_SKILL',
      skillset: { id: 'MS031', jobId: null, name: 'Java' },
      target: { id: 'V014', name: 'V014', years: 8.5, level: 2, grade: null },
      holders: [
        { id: 'V001', name: '김철수', years: 7.0, level: 3, grade: null },
        { years: 8, level: 2 },
        { years: 9, level: 3 },
        { years: 6, level: 1 },
        { years: 10, level: 3 },
      ],
      average: { level: 2.4, years: 8.0 },
    },
    names: { S001: 'Java', MS031: 'Java' },
  },
  agent_compare_not_enough: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 1명을 찾았어요.',
    query: { intent: 'growth_check', branch: 'growth', view: 'average', target: { employeeName: 'V099' } },
    resolved: [{ text: 'V099', field: 'employeeName', standardIds: [], status: 'name', name: 'V099' }],
    results: [{ employeeId: 'V099', name: 'V099', careerYears: 3.0, projects: [] }],
    compare: { status: 'NOT_ENOUGH', message: '비교할 보유자가 5명보다 적어요.', basis: 'SKILLSET', skillset: { id: 'SS10', jobId: 'J03', name: 'Software Architect' }, target: null, holders: [] },
    names: { SS10: 'Software Architect', J03: 'Architect' },
  },
  agent_compare_no_avg: {
    type: 'answer', status: 'OK',
    query: { intent: 'growth_check', branch: 'growth', view: 'average', target: { employeeName: 'V014' } },
    resolved: [],
    results: [{ employeeId: 'V014', name: '김가나', careerYears: 8.5, projects: [] }],
    compare: {
      status: 'OK', basis: 'SKILLSET',
      skillset: { id: 'SS10', jobId: 'J03', name: 'Software Architect' },
      target: { id: 'V014', name: '김가나', years: 8.5, level: 3, grade: 'G3' },
      holders: [
        { years: 6, level: 2 }, { years: 7, level: 3 }, { years: 8, level: 2 },
        { years: 9, level: 3 }, { years: 10, level: 4 },
      ],
    },
    names: { SS10: 'Software Architect', J03: 'Architect', G3: 'Pro' },
  },
  agent_compare_missing: {
    type: 'answer', status: 'OK',
    query: { intent: 'growth_check', branch: 'growth', view: 'average', target: { employeeName: 'V014' } },
    resolved: [],
    results: [{ employeeId: 'V014', name: '김가나', careerYears: 8.5, projects: [] }],
    names: { SS10: 'Software Architect' },
  },
  agent_similar: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 156명을 찾았어요.',
    query: { intent: 'similar_experience', branch: 'similar', view: 'graph', expand: ['skill'], target: { similarToProjectId: 'P0302' }, filters: { roleIds: ['R02'] }, limit: 20 },
    resolved: [
      { text: '한국철도공사 민원 상담 AI 플랫폼 구축', field: 'projectIds', standardIds: ['P0302'], status: 'linked', name: '한국철도공사 민원 상담 AI 플랫폼 구축' },
      { text: 'PL', field: 'roleIds', standardIds: ['R02'], status: 'linked', name: 'PL' },
    ],
    results: Array.from({ length: 20 }, (_, i) => ({
      employeeId: `V${String(i + 1).padStart(3, '0')}`, name: `후보${i + 1}`, careerYears: 10 + i, availableFrom: null,
      memberSkillIds: ['MS001'], projects: [{ projectId: `P9${i}`, name: `유사 프로젝트 ${i}`, start: '2025-01', end: null, roleIds: ['R02'], skillIds: ['S001'] }],
    })),
    score: {
      conditions: [
        { key: 'c0', label: '비슷한 경험', kind: '비슷한 경험', field: 'similarToProjectId', ids: ['P0302'] },
        { key: 'c1', label: 'PL', kind: '역할', field: 'roleIds', ids: ['R02'] },
        { key: 'c2', label: '경력 15년 이상', kind: '경력', field: 'minCareerYears', ids: [] },
      ],
      rows: Array.from({ length: 156 }, (_, i) => ({
        employeeId: `V${String(i + 1).padStart(3, '0')}`, rank: i + 1, recommended: i < 10, recommend: Number((0.99 - i * 0.005).toFixed(3)),
        scores: { c0: Number((0.95 - i * 0.003).toFixed(3)), c1: 0.9, c2: 0.8 },
      })),
      axes: ['c0', 'c1'],
    },
    names: { P0302: '한국철도공사 민원 상담 AI 플랫폼 구축', R02: 'PL', S001: 'Java', MS001: 'Java' },
  },
  agent_one_axis: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 2명을 찾았어요.',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S001'] } },
    resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' }],
    results: [{ employeeId: 'V001', name: '김하나', careerYears: 5, projects: [] }],
    score: { conditions: [{ key: 'c0', label: 'Java', kind: '기술', field: 'skillIds', ids: ['S001'] }], rows: [{ employeeId: 'V001', rank: 1, recommended: true, recommend: 0.9, scores: { c0: 0.9 } }], axes: ['c0'] },
    names: { S001: 'Java' },
  },
  // 룰베이스 추천 (JevRA-AI #173): 조건 1개면 경력 축(career)을 덧붙여 축 2개, 행마다 detail(등급·관련 프로젝트 수)
  agent_rule_based: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 2명을 찾았어요.',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S001'] } },
    resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' }],
    results: [{ employeeId: 'V001', name: '김하나', careerYears: 25, projects: [] }, { employeeId: 'V002', name: '이둘', careerYears: 10, projects: [] }],
    score: {
      conditions: [{ key: 'c0', label: 'Java', kind: '기술', field: 'skillIds', ids: ['S001'] }, { key: 'career', label: '경력', kind: '경력', field: 'careerYears', ids: [] }],
      rows: [{ employeeId: 'V001', rank: 1, recommended: true, recommend: 0.917, scores: { c0: 0.917, career: 1 }, detail: { c0: { grade: '상', rows: 6 } } },
        { employeeId: 'V002', rank: 2, recommended: true, recommend: 0.5, scores: { c0: 0.5, career: 0.4 }, detail: { c0: { grade: '중', rows: 2 }, bad: { grade: 1 } } }],
      axes: ['career', 'c0'], axisStats: [{ key: 'c0', sd: 0.2, snr: null, axis: true }, { key: 'career', sd: 0.3, snr: null, axis: true }], notes: [],
    },
    names: { S001: 'Java' },
  },
  agent_empty_dist: {
    type: 'answer', status: 'OK',
    message: '조건에 맞는 5명을 찾았어요.',
    query: { intent: 'skill_distribution', branch: 'aggregate', view: 'aggregate' },
    resolved: [], results: [], distribution: { totalEmployees: 5, skills: [] }, names: {},
  },
  agent_compare_empty: {
    type: 'answer', status: 'OK',
    query: { intent: 'growth_check', branch: 'growth', view: 'average' },
    resolved: [], results: [],
    compare: { status: 'OK', basis: 'MEMBER_SKILL', skillset: { id: 'MS031', name: 'Java' }, target: { id: 'V014', name: 'V014', years: 0, level: 0, grade: null }, holders: [] },
    names: { MS031: 'Java' },
  },
  clarify_null: { type: 'clarify', question: null, options: [{ label: '기타 (직접 입력)', other: true }], pending: { clarify: 'basis' } },
  clarify_person_picked: {
    type: 'answer', status: 'OK',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', expand: [], filters: {}, target: { employeeName: 'V042' } },
    resolved: [{ text: '김민수', field: 'employeeName', standardIds: [], status: 'name' }],
    results: [{ employeeId: 'V042', name: '김민수', careerYears: 8, projects: [{ projectId: 'P0042', name: '차세대 결제', start: '2025-01', end: null, roleIds: ['R07'], skillIds: ['S001'] }] }],
    names: { P0042: '차세대 결제', S001: 'Java', R07: '개발자' },
  },
  clarify_server_graph: {
    type: 'answer', status: 'OK',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', expand: [], filters: {}, target: { employeeName: 'V043' } },
    resolved: [{ text: '이영희', field: 'employeeName', standardIds: [], status: 'name' }],
    results: [{ employeeId: 'V043', name: '이영희', careerYears: 5, projects: [] }],
    graph: {
      nodes: [{ id: 'EMPLOYEE:V043', type: 'EMPLOYEE', label: '이영희' }, { id: 'PROJECT:P0043', type: 'PROJECT', label: '보안 고도화' }],
      edges: [{ source: 'EMPLOYEE:V043', target: 'PROJECT:P0043', type: 'PARTICIPATED_IN' }],
    },
    names: { P0043: '보안 고도화' },
  },
  score_unsorted_and_unranked: {
    type: 'answer', status: 'OK',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S001'] } },
    resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' }],
    results: [
      { employeeId: 'V001', name: '미평가', careerYears: 15, projects: [] },
      { employeeId: 'V002', name: '2순위', careerYears: 10, projects: [] },
      { employeeId: 'V003', name: '1순위', careerYears: 5, projects: [] },
    ],
    score: {
      conditions: [
        { key: 'c0', label: 'Java', kind: '기술', field: 'skillIds', ids: ['S001'] },
        { key: 'c1', label: '금융', kind: '도메인', field: 'domainIds', ids: ['D01'] },
      ],
      rows: [
        { employeeId: 'V001', rank: null, recommended: false, recommend: null, scores: { c0: null, c1: null } },
        { employeeId: 'V002', rank: 2, recommended: true, recommend: 0.7, scores: { c0: 0.7, c1: 0.7 } },
        { employeeId: 'V003', rank: 1, recommended: true, recommend: 0.95, scores: { c0: 0.95, c1: 0.95 } },
      ],
      axes: ['c0', 'c1'],
    },
    names: { S001: 'Java', D01: '금융' },
  },
  no_score_keep_order: {
    type: 'answer', status: 'OK',
    query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S001'] } },
    resolved: [{ text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' }],
    results: [
      { employeeId: 'V101', name: '서버1등', careerYears: 3, projects: [] },
      { employeeId: 'V102', name: '서버2등', careerYears: 20, projects: [] },
    ],
    names: { S001: 'Java' },
  },
  dist: { type: 'answer', status: 'OK', query: { intent: 'skill_distribution', filters: {}, limit: 20 }, resolved: [],
    distribution: { totalEmployees: 200, skills: [{ id: 'S003', name: 'JavaScript', count: 152 }] }, results: [] },
}

// 서버와 같은 규칙으로 토큰을 다루는 가짜 서버. 이미 쓴 Refresh 토큰이 다시 오면 모두 폐기한다.
function fakeServer() {
  const server = { calls: [], access: new Set(), refresh: new Set(), used: new Set(), user: users.pm, down: false, hold: null, count: 0 }
  server.issue = () => {
    const n = ++server.count
    server.access.add(`access-${n}`)
    server.refresh.add(`refresh-${n}`)
    return { accessToken: `access-${n}`, tokenType: 'Bearer', expiresIn: 1800, refreshToken: `refresh-${n}`, user: server.user }
  }
  server.fetch = async (url, { method, headers, body }) => {
    const { pathname: raw, searchParams } = new URL(url)
    const pathname = decodeURIComponent(raw)
    const data = typeof body === 'string' ? JSON.parse(body) : body   // 파일 업로드는 FormData 그대로
    server.calls.push({ method, pathname, query: Object.fromEntries(searchParams), headers, data })
    await new Promise(resolve => setTimeout(resolve))
    if (server.down) throw new TypeError('fetch failed')
    if (pathname === '/api/v1/auth/login') {
      return data.password === 'right' ? json(200, server.issue()) : problem(401, '이메일 또는 비밀번호가 올바르지 않습니다.')
    }
    if (pathname === '/api/v1/auth/slack/config') return json(200, server.slackConfig ?? { enabled: true, clientId: '123.456', teamId: 'T089ENT4A2D' })
    if (pathname === '/api/v1/auth/slack') {
      return data.code === 'good' ? json(200, server.issue()) : problem(403, 'HR이 등록하지 않은 이메일입니다.')
    }
    if (pathname === '/api/v1/auth/refresh') {
      if (server.hold) await server.hold
      if (server.refreshStatus) return problem(server.refreshStatus, '서버 오류')
      if (!server.refresh.delete(data.refreshToken)) {
        if (server.used.has(data.refreshToken)) server.refresh.clear()
        return problem(401, '유효하지 않은 토큰입니다.')
      }
      server.used.add(data.refreshToken)
      return json(200, server.issue())
    }
    if (pathname === '/api/v1/auth/logout') {
      server.refresh.delete(data.refreshToken)
      return new Response(null, { status: 204 })
    }
    if (!server.access.has(headers.Authorization?.replace('Bearer ', ''))) return new Response('', { status: 401 })
    if (pathname === '/api/v1/forbidden') return new Response('', { status: 403 })
    const routed = server.route?.({ method, pathname, query: Object.fromEntries(searchParams), data })
    if (routed) return routed
    // 그래프·챗봇 (테스트마다 정한 route 가 먼저)
    if (pathname === '/api/v1/graph/overview') return json(200, overview)
    if (pathname === '/api/v1/standard-entities') {
      const items = standards[searchParams.get('type')] ?? []
      return json(200, { items: searchParams.get('page') === '0' ? items : [], page: 0, size: 100, totalElements: items.length })
    }
    if (pathname === '/api/v1/graph') return json(200, { truncated: true, nodes: [{ id: 'PROJECT:P0079', type: 'PROJECT', label: '물류 플랫폼 구축', properties: { domainIds: ['D05'] } }, { id: 'CLIENT:C07', type: 'CLIENT', label: 'SK스퀘어' }],
      edges: [{ id: 'x', type: 'FOR_CLIENT', source: 'PROJECT:P0079', target: 'CLIENT:C07' }] })
    if (pathname === '/api/v1/graph/nodes/PROJECT:P0079') return json(200, { id: 'PROJECT:P0079', neighborCounts: { EMPLOYEE: 55, PROJECT: 0, SKILL: 0, CLIENT: 1 }, properties: { domainIds: ['D05'] } })
    if (pathname === '/api/v1/graph/nodes/PROJECT:P0079/neighbors') return json(200, { nodes: [{ id: 'EMPLOYEE:V174', type: 'EMPLOYEE', label: 'V174' }],
      edges: [{ id: 'y', type: 'PARTICIPATED_IN', source: 'EMPLOYEE:V174', target: 'PROJECT:P0079' }], nextCursor: searchParams.get('cursor') ? null : 'c2' })
    if (pathname === '/api/v1/employees/search' && method === 'POST') {
      const f = data?.filters ?? {}
      const items = employeeDetails.filter(e => {
        if (f.domainIds?.length && !e.participations.some(p => p.domains.some(d => f.domainIds.includes(d.domainId)))) return false
        if (f.clientIds?.length && !e.participations.some(p => p.clients.some(c => f.clientIds.includes(c.clientId)))) return false
        if (f.projectIds?.length && !e.participations.some(p => f.projectIds.includes(p.projectId))) return false
        if (f.jobIds?.length && !e.jobSkillsets.some(js => f.jobIds.includes(js.jobId))) return false
        if (f.memberSkillIds?.length && !e.currentSkills.some(s => f.memberSkillIds.includes(s.memberSkillId))) return false
        if (f.skillIds?.length && !e.currentSkills.some(s => f.skillIds.includes(s.standardSkillId))
          && !e.participations.some(p => p.skills.some(sk => f.skillIds.includes(sk.skillId)))) return false
        return true
      })
      return json(200, { items, applied: { filters: f, target: {} }, unapplied: [], notes: [] })
    }
    if (pathname === '/api/v1/employees' && method === 'GET') {
      const teamId = searchParams.get('teamId')
      const items = employeeDetails
        .filter(e => !teamId || e.currentTeam?.teamId === teamId)
        .map(e => ({ employeeId: e.employeeId, name: e.name, currentTeamId: e.currentTeam?.teamId ?? null, currentTeamName: e.currentTeam?.name ?? null }))
      return pageOf(items, Object.fromEntries(searchParams))
    }
    if (pathname === '/api/v1/employees/V026' && method === 'GET') return json(200, employeeDetails[0])
    if (pathname === '/api/v1/chat') {
      if (!data.conversationId) return problem(400, 'conversationId: must not be blank', 'CLIENT_VALIDATION_ERROR')
      return json(200, chatReplies[data.question] ?? chatAnswer)
    }
    return json(200, server.user)
  }
  server.callsTo = name => server.calls.filter(call => call.pathname === name).length
  return server
}

const nodeColorCss = fs.readFileSync(new URL('../public/graph/node-colors.css', import.meta.url), 'utf8')
const nodeColors = new Map([...nodeColorCss.matchAll(/(--graph-node-[\w-]+):\s*(#[0-9a-f]+);/g)]
  .map(([, name, color]) => [name, color]))

function app(server, store = new Map()) {
  const sessionStorage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key),
  }
  const local = new Map()
  const localStorage = { getItem: key => local.get(key) ?? null, setItem: (key, value) => local.set(key, value) }
  const cache = new Map([[path.resolve(root, 'config/api.ts'), { API_BASE_URL: 'http://api.test' }]])
  const context = vm.createContext({
    document: { documentElement: {} },
    getComputedStyle: () => ({ getPropertyValue: key => nodeColors.get(key) ?? '' }),
    sessionStorage, localStorage, crypto, fetch: server.fetch, AbortSignal, URL, URLSearchParams, structuredClone, console, Error, SyntaxError, FormData, File, Date })
  function load(filename) {
    if (cache.has(filename)) return cache.get(filename)
    const exports = {}
    cache.set(filename, exports)
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2023 },
    }).outputText
    vm.runInContext(`(function(exports, require) {\n${code}\n})`, context, { filename })(exports, specifier => {
      const target = path.resolve(path.dirname(filename), specifier)
      // JSON(표준 목록 정의 등)은 그대로 읽는다.
      if (target.endsWith('.json')) return cache.get(target) ?? cache.set(target, JSON.parse(fs.readFileSync(target, 'utf8'))).get(target)
      return load(`${target}.ts`)
    })
    return exports
  }
  const service = name => load(path.resolve(root, `services/${name}.ts`))
  return { auth: service('auth'), api: service('api'), users: service('users'), standards: service('standards'), career: service('career'), reviews: service('reviews'),
    graph: service('graph'), chat: service('chat'), files: service('files'), profiles: service('profiles'), domain: name => load(path.resolve(root, `domain/${name}.ts`)), localStorage, store }
}

async function loggedIn() {
  const server = fakeServer()
  const a = app(server)
  await a.auth.login('pm@sk.com', 'right')
  return { server, ...a }
}

test('login maps the server user and sends the bearer token afterwards', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  const user = await auth.login(' pm@sk.com ', 'right')
  assert.deepEqual({ ...user }, { id: 'V072', name: '홍길동', role: 'pm', team: null })
  assert.deepEqual(server.calls[0].data, { email: 'pm@sk.com', password: 'right' })
  assert.equal(server.calls[0].headers.Authorization, undefined)
  assert.equal(store.get(KEY), 'refresh-1')
  await auth.getMe()
  assert.equal(server.calls.at(-1).headers.Authorization, 'Bearer access-1')
})

test('every server role has a screen role; accounts without an employee ID use the account number', async () => {
  for (const [role, expected] of [['HR', 'hr'], ['PM', 'pm'], ['TEAM_LEAD', 'manager'], ['EMPLOYEE', 'employee']]) {
    const server = fakeServer()
    server.user = { ...users.pm, role, employeeId: null }
    const user = await app(server).auth.login('a@sk.com', 'right')
    assert.equal(user.role, expected)
    assert.equal(user.id, '1')
  }
  const server = fakeServer()
  server.user = { ...users.pm, role: 'ADMIN' }
  const { auth, store } = app(server)
  await assert.rejects(auth.login('a@sk.com', 'right'), /Unknown role/)
  assert.equal(store.size, 0)
})

test('background graph: overview nodes without prefixes, links from participation, clients·domains·groups·jobs from standards and employee search', async () => {
  const { graph } = await loggedIn()
  const std = await graph.loadGraph()
  const byId = Object.fromEntries(std.nodes.map((n, i) => [n.id, { ...n, i }]))
  assert.deepEqual(Object.keys(byId).sort(), ['C07', 'D05', 'D07', 'J01', 'P0079', 'P0080', 'S270', 'V026'])   // 없는 고객사(C99)는 건너뜀, 도메인은 표준 + 참여 이력에서 연결
  assert.equal(byId.D05.t, 'domain')
  assert.equal(byId.D07.l, '제1금융')
  assert.deepEqual([byId.V026.t, byId.V026.l, byId.P0079.t, byId.S270.t, byId.P0079.l, byId.S270.l], ['person', '김철수', 'proj', 'tech', '물류 플랫폼 구축', 'Linux'])
  assert.deepEqual({ ...byId.V026.m }, { career: 34.8 })
  assert.deepEqual([...byId.V026.ss.SS01], [3, 5])
  assert.equal(byId.V026.s, 1)     // 끝나지 않은 프로젝트에 참여 중
  assert.equal(byId.P0080.s, 1)
  const pairs = []
  for (let k = 0; k < std.links.length; k += 3) pairs.push([std.nodes[std.links[k]].id, std.nodes[std.links[k + 1]].id].sort().join('-'))
  assert.deepEqual(pairs.sort(), ['C07-P0079', 'D05-P0079', 'D07-P0079', 'J01-V026', 'P0079-S270', 'P0079-V026', 'P0080-V026', 'S270-V026'])
  assert.deepEqual([...std.groups[0].labels], ['SK그룹'])   // 고객사가 1곳뿐인 그룹(농심그룹)은 묶음 노드 없음
  assert.equal(std.groups[1].labels.length, 10)              // 기술 분류는 고정 10개
  assert.deepEqual([byId.C07.t, byId.C07.l, byId.C07.g[0], [...byId.C07.a].join('/'), std.groups[1].labels[byId.S270.g[1]], byId.J01.l],
    ['client', 'SK스퀘어', 0, '에스케이스퀘어 주식회사/SKSQ', '클라우드·인프라', 'Project Management'])
  const { projectDomains } = graph.projectMetadata(std)
  assert.deepEqual([...projectDomains.get('P0079')].sort(), ['D05', 'D07'])
  assert.equal(projectDomains.has('P0080'), false)
})

test('background graph reuses in-flight and completed requests, expires after five minutes, and resets with the session', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-11T01:00:00Z') })
  const { graph, server, auth } = await loggedIn()
  assert.equal(graph.getCachedGraph(), undefined)
  const first = graph.loadGraph()
  assert.equal(graph.loadGraph(), first)
  const data = await first
  assert.equal(graph.getCachedGraph(), data)
  assert.equal(await graph.loadGraph(), data)
  assert.equal(server.callsTo('/api/v1/graph/overview'), 1)
  assert.equal(server.callsTo('/api/v1/employees/search'), 1)
  t.mock.timers.tick(5 * 60_000)
  assert.equal(graph.getCachedGraph(), undefined)
  await graph.loadGraph()
  assert.equal(server.callsTo('/api/v1/graph/overview'), 2)
  await auth.logout()
  assert.equal(graph.getCachedGraph(), undefined)
  await auth.login('pm@sk.com', 'right')
  await graph.loadGraph()
  assert.equal(server.callsTo('/api/v1/graph/overview'), 3)
})

test('background graph retries a failed overview instead of caching the rejection', async () => {
  const { graph, server } = await loggedIn()
  server.route = ({ pathname }) => pathname === '/api/v1/graph/overview' ? problem(503, 'offline') : null
  await assert.rejects(graph.loadGraph(), { status: 503 })
  assert.equal(graph.getCachedGraph(), undefined)
  server.route = null
  assert.ok((await graph.loadGraph()).nodes.length)
  assert.equal(server.callsTo('/api/v1/graph/overview'), 2)
})

test('graph projects remain ongoing through their Korea end date', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2023-11-12T14:59:59.999Z') })
  const { graph } = await loggedIn()
  const projectStatus = async () => (await graph.loadGraph()).nodes.find(node => node.id === 'P0079').s
  assert.equal(await projectStatus(), 1)
  t.mock.timers.setTime(Date.parse('2023-11-12T15:00:00.000Z'))
  assert.equal(await projectStatus(), undefined)
})

test('packed project links retain the last client and the first occurrence of each domain', () => {
  const { graph } = app(fakeServer())
  const { projectClients, projectDomains } = graph.projectMetadata({
    nodes: [
      { id: 'P', t: 'proj', l: 'Project' },
      { id: 'C1', t: 'client', l: 'First client' },
      { id: 'C2', t: 'client', l: 'Last client' },
      { id: 'D2', t: 'domain', l: 'First domain' },
      { id: 'D1', t: 'domain', l: 'Second domain' },
    ],
    links: [0, 1, 1, 3, 0, 1, 2, 0, 1, 0, 4, 1, 0, 3, 1, 0, 0, 1],
  })
  assert.deepEqual([...projectClients].map(([id, client]) => [id, { ...client }]), [['P', { id: 'C2', label: 'Last client' }]])
  assert.deepEqual([...projectDomains].map(([id, domains]) => [id, [...domains]]), [['P', ['D2', 'D1']]])
})

test('node relations: counts and properties from the node, up to the limit of one kind across pages, local neighbours, tech categories, Swagger ID APIs', async () => {
  const { server, graph } = await loggedIn()
  for (const t of ['person', 'proj', 'tech', 'client', 'domain', 'job', 'team']) assert.equal(graph.hasRelations(t), true, t)
  assert.equal(graph.hasRelations('cgroup'), false)
  assert.deepEqual(Array.from(graph.RELATION_KINDS.person, k => k.name), ['참여 프로젝트', '보유 기술'])   // 함께 일한 사람은 없음
  const node = await graph.loadNode('P0079', 'proj')
  assert.deepEqual({ ...node.counts }, { EMPLOYEE: 55, PROJECT: 0, SKILL: 0, CLIENT: 1 })
  assert.deepEqual([...node.properties.domainIds], ['D05'])
  const people = graph.RELATION_KINDS.proj.find(k => k.nodeType === 'EMPLOYEE')
  const all = await graph.loadRelations('P0079', 'proj', people, 20)   // 두 쪽(c2 다음은 끝)을 이어 받음
  assert.deepEqual(Array.from(all.nodes, n => `${n.type}:${n.id}`), ['person:V174'])
  assert.deepEqual(server.calls.filter(c => c.pathname.endsWith('/neighbors')).map(c => c.query.cursor ?? '-'), ['-', 'c2'])
  assert.deepEqual({ ...server.calls.at(-1).query }, { limit: '10', cursor: 'c2', types: 'PARTICIPATED_IN' })
  // 같은 커서를 계속 돌려줘도 끝없이 부르지 않는다
  server.route = ({ pathname }) => pathname === '/api/v1/graph/nodes/PROJECT:P0080/neighbors' ? json(200, {
    nodes: [{ id: 'EMPLOYEE:V174', type: 'EMPLOYEE', label: 'V174' }], edges: [], nextCursor: 'again' }) : undefined
  const before = server.calls.length
  assert.deepEqual(Array.from((await graph.loadRelations('P0080', 'proj', people, 20)).nodes, n => n.id), ['V174'])
  assert.equal(server.calls.slice(before).filter(c => c.pathname.endsWith('/neighbors')).length, 2)
  server.route = undefined
  const std = await graph.loadGraph()
  assert.deepEqual(Array.from(graph.localNeighbors(std, 'S270', 'proj').nodes, n => n.id), ['P0079'])
  assert.deepEqual(Array.from(graph.localNeighbors(std, 'P0079', 'tech').nodes, n => n.id), ['S270'])
  const { projectClients } = graph.projectMetadata(std)
  assert.deepEqual({ ...projectClients.get('P0079') }, { id: 'C07', label: 'SK스퀘어' })   // 고객사 묶음
  assert.equal(projectClients.has('P0080'), false)
  assert.equal((await graph.domainNames()).get('D05'), '제조')
  const cats = await graph.techCategories()
  assert.deepEqual([cats.get('S270'), cats.get('MS003')], ['클라우드·인프라', '프로그래밍 언어'])   // 두 분류 체계를 10개로 합침

  // 도메인 노드 클릭: 해당 도메인의 프로젝트·참여 구성원만 추출
  const domRel = await graph.loadDomainRelations('D05')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { domainIds: ['D05'] } })
  assert.deepEqual(Array.from(domRel.projects.nodes, n => n.id), ['P0079'])
  assert.equal(domRel.projects.nodes[0].clientName, 'SK스퀘어')
  assert.deepEqual(Array.from(domRel.people.nodes, n => [n.id, n.label]), [['V026', '김철수']])

  // 직무 노드 클릭: 해당 직무 구성원과 스킬셋·수준 추출
  const jobRel = await graph.loadJobRelations('J01')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { jobIds: ['J01'] } })
  assert.deepEqual(plain(jobRel.people.nodes.map(n => [n.id, n.skillsetNames, n.level])), [['V026', ['Application PM'], 4]])

  // 기술 노드 클릭: 표준 기술(S…)은 skillIds로 프로젝트·보유자 함께 조회, 보유 기술(MS…)은 memberSkillIds로 조회
  const techRel = await graph.loadTechRelations('S270')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { skillIds: ['S270'] } })
  assert.deepEqual(Array.from(techRel.projects.nodes, n => n.id), ['P0079'])
  assert.deepEqual(Array.from(techRel.people.nodes, n => [n.id, n.proficiency]), [['V026', 3]])
  const msRel = await graph.loadTechRelations('MS999')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { memberSkillIds: ['MS999'] } })
  assert.deepEqual(Array.from(msRel.people.nodes, n => [n.id, n.proficiency]), [['V026', 2]])

  // 고객사 노드 클릭: 도메인 포함 프로젝트·참여 구성원
  const clientRel = await graph.loadClientRelations('C07')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { clientIds: ['C07'] } })
  assert.deepEqual(Array.from(clientRel.projects.nodes, n => n.id), ['P0079'])
  assert.deepEqual([...clientRel.projects.nodes[0].domainIds].sort(), ['D05', 'D07'])
  assert.deepEqual(Array.from(clientRel.people.nodes, n => n.id), ['V026'])

  // 프로젝트 노드 클릭: 역할 포함 참여자·사용 기술·고객사·도메인
  const projRel = await graph.loadProjectRelations('P0079')
  assert.deepEqual(plain(server.calls.at(-1).data), { filters: { projectIds: ['P0079'] } })
  assert.deepEqual(plain(projRel.people.nodes.map(n => [n.id, n.roleNames.sort()])), [['V026', ['PL', 'PM']]])
  assert.deepEqual(Array.from(projRel.skills.nodes, n => n.id), ['S270'])
  assert.deepEqual(Array.from(projRel.clients.nodes, n => n.id), ['C07'])
  assert.deepEqual(Array.from(projRel.domains.nodes, n => n.id).sort(), ['D05', 'D07'])

  // 팀 노드 클릭: GET /api/v1/employees?teamId=... 로 소속 구성원 조회
  const teamRel = await graph.loadTeamRelations('T001')
  assert.deepEqual(plain(server.calls.at(-1).query), { teamId: 'T001', page: '0', size: '100' })
  assert.deepEqual(Array.from(teamRel.people.nodes, n => [n.id, n.label]), [['V026', '김철수']])

  // 구성원 노드 클릭: 직원 상세 API로 다중 도메인 프로젝트, standardSkillId 통합 보유 기술, 직무, 소속 팀 조회
  const personRel = await graph.loadPersonRelations('V026')
  const p0079 = personRel.projects.nodes.find(n => n.id === 'P0079')
  assert.deepEqual([...p0079.domainIds].sort(), ['D05', 'D07'])
  assert.deepEqual({ ...p0079.domainLabels }, { D05: '제조', D07: '제1금융' })
  assert.equal(p0079.clientName, 'SK스퀘어')
  assert.deepEqual(Array.from(personRel.skills.nodes, n => [n.id, n.label, n.proficiency]), [['S270', 'Linux', 3], ['MS999', '신규 기술', 2]])
  assert.deepEqual(Array.from(personRel.jobs.nodes, n => [n.id, n.label]), [['J01', 'Project Management']])
  assert.deepEqual(Array.from(personRel.team.nodes, n => [n.id, n.label]), [['T001', '플랫폼팀']])
})

test('standard cache retries failed fetches, reuses lists on loadGraph, and maps unknown tech kinds to 기타', async () => {
  const { server, graph } = await loggedIn()
  let failDomain = true
  let domainItems = [{ standardId: 'D05', name: '제조', attributes: {} }]
  let skillItems = [{ standardId: 'S270', name: 'Linux', attributes: { kind: '새 서버 분류' } }]
  server.route = ({ pathname, query }) => {
    if (pathname === '/api/v1/standard-entities' && query.type === 'DOMAIN') {
      if (failDomain) return problem(503, '일시 오류')
      return json(200, { items: query.page === '0' ? domainItems : [], page: 0, size: 100, totalElements: domainItems.length })
    }
    if (pathname === '/api/v1/standard-entities' && query.type === 'SKILL') {
      return json(200, { items: query.page === '0' ? skillItems : [], page: 0, size: 100, totalElements: skillItems.length })
    }
  }
  // 1) 실패한 표준 목록은 캐시에 남지 않아 다음 호출 때 정상 복구됨
  assert.equal((await graph.domainNames()).size, 0)
  failDomain = false
  assert.equal((await graph.domainNames()).get('D05'), '제조')

  // 2) 그래프 재진입은 캐시를 사용하고, 미분류 기술은 배경 그래프에서도 '기타'로 묶음
  domainItems = [...domainItems, { standardId: 'D11', name: '신규 도메인', attributes: {} }]
  const std = await graph.loadGraph()
  assert.ok(std.nodes.some(n => n.id === 'D05' && n.t === 'domain' && n.l === '제조'))
  assert.ok(!std.nodes.some(n => n.id === 'D11'))
  assert.ok(std.groups[1].labels.includes('기타'))
  const s270 = std.nodes.find(n => n.id === 'S270')
  assert.equal(std.groups[1].labels[s270.g[1]], '기타')
})

test('chat sends the conversation and keeps its history; every reply kind maps to the screen', async () => {
  const { server, chat } = await loggedIn()
  const conv = chat.newConversation()
  const first = await chat.askChat('Java 개발자', [], conv)
  const sent = server.calls.at(-1).data
  assert.equal(sent.conversationId, conv.id)
  assert.match(conv.id, /^[A-Za-z0-9_-]{1,100}$/)
  assert.deepEqual([...sent.history], [])
  assert.equal(first.reply.type, 'query')
  assert.deepEqual([first.reply.results[0].employeeId, first.reply.results[0].sub], ['V174', '경력 39.6년'])
  assert.deepEqual(Array.from(first.reply.resolved, r => r.text), ['Java', '개발자'])
  assert.ok(first.graph.nodes.some(n => n.id === 'V174' && n.role === 'result'))
  assert.ok(first.graph.nodes.some(n => n.id === 'S001' && n.role === 'condition'))
  assert.ok(first.graph.edges.some(e => e.source === 'V174' && e.target === 'S001'))   // 근거 프로젝트에서 Java 사용
  // 크게 보기 원문 하이라이트용 근거: 조건마다 근거 프로젝트와 (기술이면) 원문 표에서 찾을 이름
  assert.deepEqual(plain(first.reply.results[0].evidence), [
    { kind: '기술', label: 'Java', color: '#2f6fed', projectIds: ['P0487'], names: ['Java'] },
    { kind: '직무', label: '개발자', color: '#0d9488', projectIds: [], names: [] },
  ])

  const clarify = await chat.askChat('clarify', [], conv)
  assert.deepEqual([clarify.reply.type, clarify.reply.question, clarify.reply.options[0].label], ['clarify', '어떤 용도로 찾으세요?', '투입 가능한 사람 찾기'])
  assert.deepEqual(Array.from(server.calls.at(-1).data.history, t => t.role), ['user', 'assistant'])
  assert.equal(server.calls.at(-1).data.history[1].query.intent, 'employee_search')
  await chat.askChat('투입 가능한 사람 찾기', [], conv, { option: clarify.reply.options[0], pending: clarify.reply.pending })
  assert.deepEqual({ ...server.calls.at(-1).data.pending.filters }, { jobIds: ['J05'] })
  assert.equal(server.calls.at(-1).data.option.intent, 'available_staff')

  assert.deepEqual(Array.from(first.reply.query.expand), [])   // 펼칠 것을 말하지 않은 사람 찾기
  const detail = await chat.askChat('detail', [], conv)   // "V174 기술과 프로젝트 보여줘": query 의 펼칠 것을 그래프에
  assert.deepEqual(Array.from(detail.reply.query.expand), ['tech', 'proj'])
  assert.deepEqual(Array.from(detail.graph.nodes.filter(n => n.role === 'expand'), n => n.id).sort(), ['MS031', 'P0487'])   // 보유 기술 · 프로젝트
  assert.ok(detail.graph.edges.some(e => e.source === 'V174' && e.target === 'P0487'))

  const notice = await chat.askChat('notice', [], conv)
  assert.deepEqual([notice.reply.type, notice.reply.reason, notice.graph.nodes.length], ['notice', 'OUT_OF_SCOPE', 0])
  const dist = await chat.askChat('dist', [], conv)
  assert.deepEqual([dist.reply.total, dist.reply.aggregates[0].items[0].label, dist.reply.aggregates[0].items[0].n], [200, 'JavaScript', 152])
  const review = await chat.askChat('review', [], conv)   // 프로젝트 점검: 참여자마다 그 프로젝트의 기술·역할
  assert.deepEqual(Array.from(review.reply.aggregates, a => a.kind), ['tech', 'role'])
  assert.deepEqual(Array.from(review.reply.aggregates[0].items, i => `${i.label}:${i.n}`), ['Spring Boot:2'])
  assert.equal(chat.newConversation().id === conv.id, false)
})

test('chat integrates AI agent score, evidence, multi-dimension distribution, compare (anonymized & NOT_ENOUGH), NO_TEAM, and custom clarify pending', async () => {
  const { server, chat } = await loggedIn()
  const conv = chat.newConversation()

  // 1) 사람 찾기 + Jev score(rows/axes/notes) + evidence + availableFrom + unapplied
  const people = await chat.askChat('agent_people', [], conv)
  assert.equal(people.reply.total, 3)   // results는 2명이지만 score.rows 기준 전체 3명
  assert.deepEqual(Array.from(people.reply.results, r => r.employeeId), ['V020', 'V010'])   // score.rows rank 순으로 정렬
  assert.equal(people.reply.recommend, 'V020')
  assert.equal(people.reply.results[0].state, '지금 투입 가능')
  assert.equal(people.reply.results[1].state, '투입 가능 · 2027-01')
  assert.equal(people.reply.results[0].profileAvailable, true)
  assert.equal(people.reply.results[1].profileAvailable, false)
  assert.deepEqual([...people.reply.score.axes], ['c0', 'c1'])
  assert.equal(people.reply.score.rows[0].scores.c0, 0.95)
  assert.equal(people.reply.unapplied[0].field, 'certificationIds')
  assert.equal(people.graph.noScatter, false)
  assert.equal(people.graph.metrics.V030.c0, 0.55)
  assert.ok(people.graph.nodes.some(n => n.id === 'D02' && n.role === 'expand'))

  // 2) 다차원 분포(roles + jobs) + resolved 태그 유지
  const dist = await chat.askChat('agent_dist', [], conv)
  assert.equal(dist.reply.total, 61)
  assert.deepEqual(Array.from(dist.reply.aggregates, a => a.kind), ['role', 'job'])
  assert.equal(dist.reply.aggregates[0].items[0].label, 'PM')
  assert.equal(dist.reply.resolved[0].name, '결제 정산 시스템')

  // 3) 성장 비교 (MEMBER_SKILL + 익명 보유자)
  const cmp = await chat.askChat('agent_compare_skill', [], conv)
  assert.equal(cmp.reply.compare.basis, 'MEMBER_SKILL')
  assert.equal(cmp.reply.compare.target.id, 'V014')
  assert.equal(cmp.reply.compare.holders.length, 6)   // 보유자 5명(실명 1 + 익명 4) + 본인 1명
  assert.ok(cmp.reply.compare.holders.some(h => h.anonymous && h.id.startsWith('anon:')))
  assert.equal(cmp.graph.lockGraph, true)
  assert.equal(cmp.graph.extraPoints.length, 6)

  // 4) 성장 비교 NOT_ENOUGH + 단기 지원 NO_TEAM
  const notEnough = await chat.askChat('agent_compare_not_enough', [], conv)
  assert.equal(notEnough.reply.compare, undefined)
  assert.equal(notEnough.reply.compareNotice, '비교할 보유자가 5명보다 적어요.')
  const noTeam = await chat.askChat('no_team', [], conv)
  assert.deepEqual([noTeam.reply.type, noTeam.reply.reason], ['notice', 'NO_TEAM'])

  // 5) 되묻기 "기타 (직접 입력)": option 없이 pending만 전달
  await chat.askChat('Java로 비교해줘', [], conv, { pending: { clarify: 'basis' } })
  const lastSent = server.calls.at(-1).data
  assert.deepEqual({ ...lastSent.pending }, { clarify: 'basis' })
  assert.equal('option' in lastSent, false)

  // 6) 분기 ② 비슷한 경험: target.similarToProjectId 리매핑, 156명 score vs 20명 results vs 10명 카드, 비-ID 조건 칩, 종료일 미정 문구
  const sim = await chat.askChat('agent_similar', [], conv)
  assert.equal(sim.reply.total, 156)
  assert.equal(sim.reply.results.length, 10)
  assert.equal(sim.reply.results[0].state, '투입 중 · 종료일 미정')
  assert.equal(sim.reply.resolved[0].field, 'similarToProjectId')
  assert.equal(sim.reply.resolved[0].kind, '기준 프로젝트')
  assert.ok(sim.reply.resolved.some(r => r.field === 'minCareerYears' && r.name === '경력 15년 이상'))
  assert.ok(sim.graph.nodes.some(n => n.id === 'P0302' && n.role === 'condition'))
  assert.equal(sim.graph.edges.filter(e => e.target === 'P0302').length, 10)
  assert.equal(Object.keys(sim.graph.metrics).length, 156)
  assert.equal(sim.graph.noScatter, false)

  // 7) 축 1개 이하 → noScatter, 빈 distribution, 빈 compare 보유자, null clarify question 방어, history 50건 제한
  const rule = await chat.askChat('agent_rule_based', [], conv)   // 룰베이스: 경력 × Java 산점도, 등급 detail 보존
  assert.equal(rule.graph.noScatter, false)
  assert.deepEqual([...rule.graph.axes], ['career', 'c0'])
  assert.deepEqual([rule.graph.metrics.V002.career, rule.graph.metrics.V002.c0], [0.4, 0.5])
  assert.deepEqual({ ...rule.reply.score.rows[0].detail.c0 }, { grade: '상', rows: 6 })
  assert.deepEqual(Object.keys(rule.reply.score.rows[1].detail), ['c0'])   // 모양이 틀린 detail 은 버림
  assert.equal(rule.reply.score.axisStats[0].snr, null)
  const oneAxis = await chat.askChat('agent_one_axis', [], conv)
  assert.equal(oneAxis.graph.noScatter, true)
  const emptyDist = await chat.askChat('agent_empty_dist', [], conv)
  assert.equal(emptyDist.reply.query.view, 'aggregate')
  assert.equal(emptyDist.reply.aggregates, undefined)
  const emptyCmp = await chat.askChat('agent_compare_empty', [], conv)
  assert.equal(emptyCmp.reply.compare, undefined)
  assert.ok(emptyCmp.reply.compareNotice)
  const nullClarify = await chat.askChat('clarify_null', [], conv)
  assert.equal(nullClarify.reply.type, 'clarify')

  const longConv = chat.newConversation()
  longConv.history = Array.from({ length: 60 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', text: `m${i}` }))
  await chat.askChat('Java 개발자', [], longConv)
  assert.equal(server.calls.at(-1).data.history.length, 50)
})

test('chat QA fixes (#93): person clarify builds graph, score rank/unranked stay accurate, server order is preserved, timeout is flagged', async () => {
  const { api, chat } = await loggedIn()
  const conv = chat.newConversation()

  // 1) 동명이인 재질의(조건·펼칠 정보 없음)에서도 사람 + 최근 프로젝트·기술 관계 그래프 생성
  const picked = await chat.askChat('clarify_person_picked', [], conv, { option: { label: '김민수 (V042)', employeeId: 'V042' }, pending: { clarify: 'person' } })
  assert.ok(picked.graph.nodes.some(n => n.id === 'V042' && n.role === 'result'))
  assert.ok(picked.graph.nodes.some(n => n.id === 'P0042' && n.role === 'expand'))
  assert.ok(picked.graph.nodes.some(n => n.id === 'S001' && n.role === 'expand'))
  assert.ok(picked.graph.edges.some(e => e.source === 'V042' && e.target === 'P0042'))

  // 2) 상세 프로젝트가 비어 있어도 서버 graph 폴백으로 관계 그래프 생성
  const fallbackGraph = await chat.askChat('clarify_server_graph', [], conv, { option: { label: '이영희 (V043)', employeeId: 'V043' }, pending: { clarify: 'person' } })
  assert.ok(fallbackGraph.graph.nodes.some(n => n.id === 'P0043'))
  assert.ok(fallbackGraph.graph.edges.some(e => e.source === 'V043' && e.target === 'P0043'))

  // 3) score.rows 순서가 뒤섞여 있거나 rank: null 이어도 서버 rank 기준 정렬·추천, 배경 전 직원이 metrics에 섞이지 않음
  const bgPeople = [
    { id: 'V101', m: { level: 1, years: 1 } },
    { id: 'V102', m: { level: 5, years: 20 } },
    { id: 'V999', m: { level: 5, years: 30 } },
  ]
  const ranked = await chat.askChat('score_unsorted_and_unranked', bgPeople, conv)
  assert.deepEqual(Array.from(ranked.reply.results, r => r.employeeId), ['V003', 'V002', 'V001'])
  assert.equal(ranked.reply.recommend, 'V003')
  assert.equal(ranked.graph.nodes.find(n => n.id === 'V003')?.rank, 1)
  assert.equal(ranked.graph.nodes.find(n => n.id === 'V001')?.rank, undefined)
  assert.deepEqual(Object.keys(ranked.graph.metrics).sort(), ['V002', 'V003'])   // 평가 점수가 있는 후보만 (V999·미평가 V001 제외)

  // 4) score가 없으면 서버 results 순서 그대로 유지하고 배경 지표로 가짜 산점도를 만들지 않음
  const keepOrder = await chat.askChat('no_score_keep_order', bgPeople, conv)
  assert.deepEqual(Array.from(keepOrder.reply.results, r => r.employeeId), ['V101', 'V102'])
  assert.equal(keepOrder.graph.metrics, undefined)
  assert.equal(keepOrder.graph.noScatter, true)

  // 5) NetworkError는 시간 초과(TimeoutError)와 일반 연결 오류를 구분
  const timeoutCause = Object.assign(new Error('timeout'), { name: 'TimeoutError' })
  assert.equal(new api.NetworkError(timeoutCause).timedOut, true)
  assert.equal(new api.NetworkError(new TypeError('Failed to fetch')).timedOut, false)
  const aborted = new api.NetworkError(Object.assign(new Error('aborted'), { name: 'AbortError' }))
  assert.equal(aborted.timedOut, false)
  assert.equal(aborted.message, '요청을 취소했습니다.')
})

test('compare follows server rules (#92): average only when provided, anonymous labels empty, no background compareOf fallback', async () => {
  const { chat } = await loggedIn()
  const conv = chat.newConversation()

  // 1) 서버 average가 있으면 compare.average·graph.mean에 그대로 반영되고 익명 보유자는 label이 비어 있음
  const withAvg = await chat.askChat('agent_compare_skill', [], conv)
  assert.deepEqual({ ...withAvg.reply.compare.average }, { level: 2.4, years: 8.0 })
  assert.deepEqual([...withAvg.graph.mean], [8.0, 2.4])
  assert.equal(withAvg.graph.noMean, false)
  const anonPoint = withAvg.graph.extraPoints.find(p => p.id.startsWith('anon:'))
  assert.equal(anonPoint.label, '')

  // 2) 서버 average가 없으면 compare.average undefined · graph.noMean true
  const noAvg = await chat.askChat('agent_compare_no_avg', [], conv)
  assert.equal(noAvg.reply.compare.average, undefined)
  assert.equal(noAvg.graph.mean, undefined)
  assert.equal(noAvg.graph.noMean, true)

  // 3) 서버 compare가 누락된 성장 확인 응답에서 배경 그래프(people)로 임의 비교하지 않음
  const bgPeople = [
    { id: 'V014', m: { career: 8.5 }, ss: { SS10: [3, 8.5] } },
    { id: 'V015', m: { career: 6.0 }, ss: { SS10: [2, 6.0] } },
  ]
  const missing = await chat.askChat('agent_compare_missing', bgPeople, conv)
  assert.equal(missing.reply.compare, undefined)
  assert.ok(missing.reply.compareNotice)
  assert.equal(missing.graph.nodes.length, 0)
})

test('Slack login: config hides the button when off, authorize URL carries state·nonce·team, callback checks state before issuing tokens', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  const config = await auth.getSlackConfig()
  assert.deepEqual({ ...config }, { enabled: true, clientId: '123.456', teamId: 'T089ENT4A2D' })
  server.slackConfig = { enabled: false, clientId: null, teamId: null }
  assert.equal(await auth.getSlackConfig(), null)

  const redirect = 'https://p3-4.skala-ai.com/auth/slack/callback'
  const url = new URL(auth.slackAuthorizeUrl(config, redirect))
  assert.equal(url.origin + url.pathname, 'https://slack.com/openid/connect/authorize')
  const q = Object.fromEntries(url.searchParams)
  assert.deepEqual([q.response_type, q.scope, q.client_id, q.redirect_uri, q.team], ['code', 'openid email profile', '123.456', redirect, 'T089ENT4A2D'])
  assert.ok(q.state && q.nonce && q.state !== q.nonce)

  // 요청 A(q) 뒤에 B(again)를 시작한 상태. A의 콜백이 늦게 오거나 state 가 다르면 서버에 보내지 않고, B는 그대로 남는다
  const again = Object.fromEntries(new URL(auth.slackAuthorizeUrl(config, redirect)).searchParams)
  await assert.rejects(auth.loginWithSlack(`${redirect}?code=good&state=${q.state}`), { name: 'ApiError', status: 401 })
  await assert.rejects(auth.loginWithSlack(`${redirect}?code=good&state=other`), { name: 'ApiError', status: 401 })
  await assert.rejects(auth.loginWithSlack(`${redirect}?error=access_denied&state=${q.state}`), { status: 401 })
  assert.equal(server.calls.some(c => c.pathname === '/api/v1/auth/slack'), false)

  const user = await auth.loginWithSlack(`${redirect}?code=good&state=${again.state}`)
  const sent = server.calls.find(c => c.pathname === '/api/v1/auth/slack')
  assert.deepEqual({ ...sent.data }, { code: 'good', redirectUri: redirect, nonce: again.nonce })
  assert.equal(sent.headers.Authorization, undefined)
  assert.equal(user.role, 'pm')
  assert.ok(store.size > 0)   // 토큰 저장 (이메일 로그인과 같은 세션)

  const denied = Object.fromEntries(new URL(auth.slackAuthorizeUrl(config, redirect)).searchParams)
  await assert.rejects(auth.loginWithSlack(`${redirect}?code=bad&state=${denied.state}`), { name: 'ApiError', status: 403 })
  await assert.rejects(auth.loginWithSlack(`${redirect}?code=good&state=${denied.state}`), { status: 401 })   // 이미 씀
  const cancel = Object.fromEntries(new URL(auth.slackAuthorizeUrl(config, redirect)).searchParams)
  await assert.rejects(auth.loginWithSlack(`${redirect}?error=access_denied&state=${cancel.state}`), { status: 401 })
  await assert.rejects(auth.loginWithSlack(`${redirect}?code=good&state=${cancel.state}`), { status: 401 })   // 취소도 한 번 쓴 것
  assert.equal(server.calls.filter(c => c.pathname === '/api/v1/auth/slack').length, 2)
})

test('a wrong password shows the server message without refreshing', async () => {
  const server = fakeServer()
  const { auth, store } = app(server)
  await assert.rejects(auth.login('pm@sk.com', 'wrong'), { name: 'ApiError', status: 401, message: '이메일 또는 비밀번호가 올바르지 않습니다.' })
  assert.equal(server.calls.length, 1)
  assert.equal(store.size, 0)
})

test('an expired access token is refreshed and the request is retried with the new tokens', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  assert.equal((await auth.getMe()).id, 'V072')
  assert.equal(store.get(KEY), 'refresh-2')
  server.access.clear()
  assert.equal((await auth.getMe()).id, 'V072')
  assert.equal(store.get(KEY), 'refresh-3')
})

test('simultaneous 401s refresh once and nobody is logged out', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  const results = await Promise.all(Array.from({ length: 5 }, () => auth.getMe()))
  assert.equal(results.length, 5)
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
  assert.equal(expired, 0)
  assert.equal(store.get(KEY), 'refresh-2')
})

test('a 401 that arrives after another refresh reuses the new token', async () => {
  const { server, auth } = await loggedIn()
  server.access.clear()
  const slow = auth.getMe()
  await auth.getMe()
  await slow
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
})

test('a rejected refresh ends the session once', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  server.refresh.clear()
  const results = await Promise.allSettled([auth.getMe(), auth.getMe(), auth.getMe()])
  assert.deepEqual(results.map(result => result.status), ['rejected', 'rejected', 'rejected'])
  assert.equal(expired, 1)
  assert.equal(store.size, 0)
  assert.equal(auth.hasSession(), false)
})

test('a successful response that is not JSON is reported as an unreadable response, not a connection failure', async () => {
  const { server, auth } = await loggedIn()
  server.route = ({ pathname }) => pathname === '/api/v1/users/me' ? new Response('<html>점검 중</html>', { status: 200 }) : undefined
  await assert.rejects(auth.getMe(), { name: 'ApiError', status: 200, code: 'INVALID_RESPONSE', message: '서버 응답을 읽지 못했습니다.' })
})

test('connection and server failures keep the session', async () => {
  const { server, auth, api, store } = await loggedIn()
  let expired = 0
  api.onSessionExpired(() => { expired++ })
  server.access.clear()
  server.refreshStatus = 503
  await assert.rejects(auth.getMe(), { name: 'ApiError', status: 503 })
  server.refreshStatus = undefined
  server.down = true
  await assert.rejects(auth.getMe(), { name: 'NetworkError' })
  assert.equal(expired, 0)
  assert.equal(store.get(KEY), 'refresh-1')
  server.down = false
  assert.equal((await auth.getMe()).id, 'V072')
})

test('a 403 without a body is reported and does not refresh', async () => {
  const { server, api } = await loggedIn()
  await assert.rejects(api.apiFetch('/api/v1/forbidden'), { name: 'ApiError', status: 403, message: '이 기능을 사용할 권한이 없습니다.' })
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 0)
})

test('a reload restores the session from the refresh token', async () => {
  const { server, store } = await loggedIn()
  const reloaded = app(server, store)
  assert.equal(reloaded.auth.hasSession(), true)
  // StrictMode처럼 두 번 확인해도 재발급은 한 번만 한다.
  const [first, second] = await Promise.all([reloaded.auth.getMe(), reloaded.auth.getMe()])
  assert.equal(first.id, second.id)
  assert.equal(server.callsTo('/api/v1/auth/refresh'), 1)
})

test('logout revokes the token on the server and always ends the local session', async () => {
  const { server, auth, store } = await loggedIn()
  await auth.logout()
  assert.equal(server.refresh.size, 0)
  assert.equal(store.size, 0)

  const offline = await loggedIn()
  offline.server.down = true
  await offline.auth.logout()
  assert.equal(offline.store.size, 0)
})

test('logout during a refresh revokes the new token and does not restore the session', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  let release
  server.hold = new Promise(resolve => { release = resolve })
  const pending = auth.getMe().catch(() => {})
  await new Promise(resolve => setTimeout(resolve, 20))
  const leaving = auth.logout()
  release()
  await Promise.all([pending, leaving])
  assert.equal(server.refresh.size, 0)
  assert.equal(store.size, 0)
  assert.equal(auth.hasSession(), false)
})

test('re-logging in while a previous logout waits on a delayed refresh never clears or revokes the new login', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  let release
  server.hold = new Promise(resolve => { release = resolve })
  const pending = auth.getMe().catch(() => {})
  await new Promise(resolve => setTimeout(resolve, 20))
  // 자동 로그아웃: 재발급이 끝나기 전에 로컬 세션을 즉시 비우고, 그 사이 사용자가 다시 로그인한다.
  const leaving = auth.logout()
  assert.equal(auth.hasSession(), false)
  assert.equal(store.size, 0)
  await auth.login('pm@sk.com', 'right')
  const newRefresh = store.get(KEY)
  assert.ok(newRefresh)
  release()
  await Promise.all([pending, leaving])
  // 이전 로그아웃은 이전 재발급 토큰만 폐기하고, 새 로그인 토큰과 세션은 그대로 유지해야 한다.
  assert.equal(store.get(KEY), newRefresh)
  assert.equal(auth.hasSession(), true)
  assert.ok(server.refresh.has(newRefresh))
  assert.equal((await auth.getMe()).id, 'V072')
})

test('a request from the previous login never uses the next login', async () => {
  const { server, auth, store } = await loggedIn()
  server.access.clear()
  const stale = assert.rejects(auth.getMe(), { status: 401 })
  await auth.logout()
  await auth.login('pm@sk.com', 'right')
  await stale
  assert.equal(auth.hasSession(), true)
  assert.equal((await auth.getMe()).id, 'V072')
  assert.ok(server.refresh.has(store.get(KEY)))
})

// HR 사용자 관리 (API-061~063) · 표준 목록 (API-009)
const adminUser = (userId, extra = {}) => ({
  userId, email: `u${userId}@sk.com`, name: `사용자${userId}`, role: 'EMPLOYEE', employeeId: `V${userId}`,
  team: { id: 'T001', name: '플랫폼팀' }, job: { id: 'J01', name: '개발' }, position: '팀원', createdAt: '2026-12-01T00:00:00Z', ...extra,
})

function pageOf(items, { page = '0', size = '20' }) {
  const start = Number(page) * Number(size)
  return json(200, { items: items.slice(start, start + Number(size)), page: Number(page), size: Number(size), totalElements: items.length })
}

test('the HR user list reads every page and keeps team and job IDs next to their names', async () => {
  const { server, users } = await loggedIn()
  const rows = Array.from({ length: 130 }, (_, i) => adminUser(i + 1))
  rows[0] = adminUser(1, { role: 'TEAM_LEAD', team: null, job: null, position: null, employeeId: null })
  server.route = ({ pathname, query }) => pathname === '/api/v1/admin/users' ? pageOf(rows, query) : undefined
  const list = await users.getUsers()
  assert.equal(list.length, 130)
  assert.deepEqual({ ...list[0] }, { id: '1', name: '사용자1', team: '', teamId: null, job: '', jobId: null, title: '', role: 'manager' })
  assert.deepEqual({ ...list[1] }, { id: '2', name: '사용자2', team: '플랫폼팀', teamId: 'T001', job: '개발', jobId: 'J01', title: '팀원', role: 'employee' })
  assert.deepEqual(server.calls.filter(call => call.pathname === '/api/v1/admin/users').map(call => call.query), [{ page: '0', size: '100' }, { page: '1', size: '100' }])
})

test('saving a user sends only the changed fields in server terms and does not reload the list; deleting sends DELETE', async () => {
  const { server, users } = await loggedIn()
  let rows = [adminUser(7)]
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/admin/users') return pageOf(rows, query)
    if (pathname === '/api/v1/admin/users/7' && method === 'PATCH') {
      rows = [adminUser(7, { role: data.role ?? 'EMPLOYEE', ...(data.teamId && { team: { id: data.teamId, name: '데이터팀' } }) })]
      return json(200, rows[0])
    }
    if (pathname === '/api/v1/admin/users/7' && method === 'DELETE') { rows = []; return new Response(null, { status: 204 }) }
  }
  const [before] = await users.getUsers()
  const reads = () => server.callsTo('/api/v1/admin/users')
  const readsBefore = reads()
  await users.updateUser(before, { ...before, role: 'manager' })
  assert.deepEqual(server.calls.at(-1).data, { role: 'TEAM_LEAD' })
  assert.equal(reads(), readsBefore)
  const [afterRole] = await users.getUsers()
  assert.equal(afterRole.role, 'manager')
  await users.updateUser(afterRole, { ...afterRole, team: '데이터팀', teamId: 'T002' })
  assert.deepEqual(server.calls.at(-1).data, { teamId: 'T002' })
  // 비운 팀·직무·직책은 빈 문자열로 보내 서버가 지우게 한다. 직책은 새 값도 직접 보낸다.
  const [assigned] = await users.getUsers()
  await users.updateUser(assigned, { ...assigned, team: '', teamId: null })
  assert.deepEqual(server.calls.at(-1).data, { teamId: '' })
  await users.updateUser(assigned, { ...assigned, title: ' 파트장 ' })
  assert.deepEqual(server.calls.at(-1).data, { position: '파트장' })
  // 이름만 있고 ID를 못 찾으면 보내지 않는다
  const patches = server.calls.filter(call => call.method === 'PATCH').length
  await assert.rejects(users.updateUser(assigned, { ...assigned, job: '새 직무', jobId: null }), /직무 ID를 찾지 못해/)
  assert.equal(server.calls.filter(call => call.method === 'PATCH').length, patches)
  await users.updateUser(before, null)
  assert.equal(server.calls.at(-1).method, 'DELETE')
  assert.equal((await users.getUsers()).length, 0)
})

test('server error codes reach the screen with the server message', async () => {
  const { server, users } = await loggedIn()
  server.route = ({ method }) => method === 'DELETE' ? json(400, { status: 400, detail: '자기 자신은 삭제할 수 없습니다.', code: 'CANNOT_DELETE_SELF' }) : undefined
  await assert.rejects(users.updateUser({ id: '1', name: '나', team: '', teamId: null, job: '', jobId: null, title: '', role: 'hr' }, null),
    { name: 'ApiError', status: 400, code: 'CANNOT_DELETE_SELF', message: '자기 자신은 삭제할 수 없습니다.' })
})

test('team and job choices come from the standard list with their IDs', async () => {
  const { server, standards } = await loggedIn()
  server.route = ({ pathname, query }) => pathname === '/api/v1/standard-entities'
    ? pageOf([{ type: 'TEAM', standardId: 'T001', name: '플랫폼팀', attributes: {}, activeAliasCount: 0 }], query) : undefined
  assert.deepEqual([...await standards.getStandardOptions('team')].map(option => ({ ...option })), [{ id: 'T001', name: '플랫폼팀' }])
  assert.deepEqual(server.calls.at(-1).query, { type: 'TEAM', page: '0', size: '100' })
})

test('my team name comes with my account information', async () => {
  const server = fakeServer()
  server.user = { ...users.pm, team: { id: 'T001', name: '플랫폼팀' } }
  const { auth } = app(server)
  assert.equal((await auth.login('pm@sk.com', 'right')).team, '플랫폼팀')
  server.user = { ...users.pm, team: null }
  assert.equal((await auth.getMe()).team, null)
})

// 테스트 VM에서 만든 배열·객체를 비교할 수 있게 바꾼다.
const plain = value => JSON.parse(JSON.stringify(value))

// 서버 경력 제출 응답. 목록 항목에는 md 본문이 없고 상세·최신 md 조회에만 있다.
function submissionItem(id, status, overrides = {}) {
  return { submissionId: id, status, revisionReason: null, levelGrantReason: null, submittedAt: '2026-12-01T01:00:00Z',
    approvedAt: null, fileId: null, reflectionStatus: 'NOT_STARTED', ...overrides }
}
const projectEntries = name => ({ projects: [{ id: 'p', values: { 종료일: '2027-12-31', 프로젝트명: name } }] })

function careerServer(server, template, { submissions = [], latest = { source: 'NONE', markdown: null }, approved = null } = {}) {
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/profile-submissions/me') {
      return pageOf(submissions.filter(item => !query.status || item.status === query.status), query)
    }
    if (pathname === '/api/v1/profiles/me/latest-markdown') return json(200, { employeeId: 'V072', ...latest })
    if (pathname === '/api/v1/employees/V072/profile') return json(200, { employeeId: 'V072', markdown: approved })
    if (pathname.startsWith('/api/v1/profile-submissions/') && method === 'GET') {
      const item = submissions.find(row => row.submissionId === pathname.split('/').at(-1))
      return item ? json(200, { employeeId: 'V072', markdown: template(projectEntries('상세 프로젝트')), ...item })
        : json(404, { status: 404, detail: '경력 제출 건을 찾을 수 없습니다.', code: 'SUBMISSION_NOT_FOUND' })
    }
    if (pathname === '/api/v1/profile-submissions' && method === 'POST') return server.submit?.(data) ?? json(201, { submissionId: 'sub-new', status: 'SUBMITTED' })
  }
}

test('my career comes from the server: the open submission fills the form, the approved md is my registered career', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  const submissions = [
    submissionItem('sub-3', 'SUBMITTED', { submittedAt: '2026-12-05T01:00:00Z' }),
    submissionItem('sub-2', 'RESUBMITTED', { revisionReason: '기간 확인' }),
    submissionItem('sub-1', 'APPROVED_TO_HR', { approvedAt: '2026-11-20T01:00:00Z', fileId: 'file-1', reflectionStatus: 'COMPLETED' }),
    ...Array.from({ length: 120 }, (_, i) => submissionItem(`old-${i}`, 'APPROVED_TO_HR', { reflectionStatus: 'PROCESSING' })),
  ]
  careerServer(server, careerTemplate, {
    submissions,
    latest: { source: 'SUBMISSION', submissionId: 'sub-3', submissionStatus: 'SUBMITTED', markdown: careerTemplate(projectEntries('제출 중')) },
    approved: careerTemplate(projectEntries('승인됨')),
  })
  const record = await career.getCareer()
  // 보완 요청 뒤 다시 내서 닫힌 건(RESUBMITTED)은 새 제출로 바뀌었으므로 보여 주지 않는다.
  assert.deepEqual(plain(record.submissions.slice(0, 2).map(item => [item.id, item.status, item.createdAt])),
    [['sub-3', 'pending', '2026-12-05T01:00:00Z'], ['sub-1', 'approved', '2026-12-01T01:00:00Z']])
  assert.equal(record.submissions.length, 122)
  assert.equal(record.submissions[0].entries.projects[0].values.프로젝트명, '제출 중')
  assert.equal(record.registered.projects[0].values.프로젝트명, '승인됨')
  const { isApplied, latestCareerEntries } = domain('career')
  assert.equal(isApplied(record.submissions[1]), true)
  assert.equal(isApplied(record.submissions[2]), false)
  assert.equal(latestCareerEntries(record).projects[0].values.프로젝트명, '제출 중')
  assert.deepEqual(server.calls.filter(call => call.pathname === '/api/v1/profile-submissions/me').map(call => call.query),
    [{ page: '0', size: '100' }, { page: '1', size: '100' }])
})

test('without an open submission the latest md is the approved one and is read only once', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { latest: { source: 'APPROVED', markdown: careerTemplate(projectEntries('승인됨')) } })
  const record = await career.getCareer()
  assert.equal(record.registered.projects[0].values.프로젝트명, '승인됨')
  assert.equal(server.callsTo('/api/v1/employees/V072/profile'), 0)
  careerServer(server, careerTemplate)
  assert.deepEqual({ ...(await career.getCareer()).registered }, {})
})

test('a submission detail shows the submitted md and how far it has been applied', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { submissions: [submissionItem('sub-1', 'REVISION_REQUESTED', { revisionReason: '기간 확인' })] })
  const view = await career.getSubmissionView('sub-1')
  assert.equal(view.submission.status, 'revision')
  assert.equal(view.submission.revisionReason, '기간 확인')
  assert.equal(view.submission.entries.projects[0].values.프로젝트명, '상세 프로젝트')
  assert.equal(await career.getSubmissionView('missing'), null)
})

test('submitting sends the whole md; the server decides when it is blocked', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate, submissionMarkdown } = domain('careerTemplate')
  const { CareerSubmitError, SameCareerError } = domain('careerValidation')
  careerServer(server, careerTemplate, { submissions: [submissionItem('sub-1', 'REVISION_REQUESTED')] })
  const draft = { entries: projectEntries('새 프로젝트'), revisionId: 'sub-1' }
  await career.saveCareerDraft('V072', draft)
  await career.submitCareerTemplate('V072', draft)
  assert.deepEqual(server.calls.at(-1).data, { markdown: submissionMarkdown(projectEntries('새 프로젝트')) })
  assert.equal(await career.getCareerDraft('V072'), null)
  await career.saveCareerDraft('V072', draft)

  const reply = (status, code) => { server.submit = () => json(status, { status, detail: '서버 문구', code }) }
  reply(409, 'SUBMISSION_IDENTICAL_TO_APPROVED')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof SameCareerError)
  reply(409, 'SUBMISSION_ALREADY_PENDING')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof CareerSubmitError && /승인 대기/.test(error.message))
  reply(413, 'PAYLOAD_TOO_LARGE')
  await assert.rejects(career.submitCareerTemplate('V072', draft), error => error instanceof CareerSubmitError && /1MB/.test(error.message))
  reply(500)
  await assert.rejects(career.submitCareerTemplate('V072', draft), { name: 'ApiError', status: 500 })
  assert.deepEqual(plain(await career.getCareerDraft('V072')), draft)
})

test('revision notices are the submissions the server still has as revision requested', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  const submissions = [submissionItem('sub-2', 'REVISION_REQUESTED', { revisionReason: '기간 확인' }), submissionItem('sub-1', 'APPROVED_TO_HR')]
  careerServer(server, careerTemplate, { submissions })
  const notices = await career.getRevisionNotices()
  assert.deepEqual(plain(notices.map(item => [item.id, item.revisionReason])), [['sub-2', '기간 확인']])
  assert.deepEqual(server.calls.at(-1).query, { status: 'REVISION_REQUESTED', page: '0', size: '100' })
  assert.equal((await career.getRevisionNotices()).length, 1)
  submissions[0] = submissionItem('sub-2', 'RESUBMITTED')
  assert.equal((await career.getRevisionNotices()).length, 0)
})

test('an account without an employee link has no career instead of an error, and revision checks stop', async () => {
  const { server, career } = await loggedIn()
  server.route = ({ pathname }) => pathname.startsWith('/api/v1/profile')
    ? json(400, { status: 400, detail: '계정에 연결된 구성원 ID(employeeId)가 없습니다.', code: 'USER_EMPLOYEE_NOT_LINKED' }) : undefined
  const record = await career.getCareer()
  assert.equal(record.unlinked, true)
  assert.equal(record.submissions.length, 0)
  await assert.rejects(career.getRevisionNotices(), { name: 'CareerNotLinkedError' })
})

test('a submission the server accepted stays submitted even if the local draft cannot be cleared', async () => {
  const { server, career, domain, localStorage } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate)
  const draft = { entries: projectEntries('새 프로젝트') }
  await career.saveCareerDraft('V072', draft)
  localStorage.setItem = () => { throw new Error('Storage unavailable') }
  await career.submitCareerTemplate('V072', { entries: projectEntries('새 프로젝트') })
  assert.equal(server.callsTo('/api/v1/profile-submissions'), 1)
  assert.deepEqual(plain(await career.getCareerDraft('V072')), draft)
})

// 서버 팀장 검토 응답. 목록에는 md가 없고 상세에 제출 md와 승인된 md가 있다.
function leadItem(id, status, overrides = {}) {
  return { submissionId: id, employeeId: 'V010', employeeName: '민호도', teamName: '플랫폼팀', status, isNewProfile: false,
    submittedAt: '2026-12-05T01:00:00Z', reviewedAt: null, ...overrides }
}

function leadServer(server, template, items) {
  server.route = ({ method, pathname, query, data }) => {
    const base = '/api/v1/team-lead/profile-submissions'
    if (pathname === base) return pageOf(items.filter(item => !query.status || item.status === query.status), query)
    const [id, action] = pathname.slice(base.length + 1).split('/')
    const item = items.find(row => row.submissionId === id)
    if (!pathname.startsWith(base) || !item) return pathname.startsWith(base) ? json(404, { status: 404, detail: '없음', code: 'SUBMISSION_NOT_FOUND' }) : undefined
    if (method === 'GET') return json(200, { ...item, revisionReason: null, levelGrantReason: null,
      submittedMarkdown: template(projectEntries('제출 프로젝트')), approvedMarkdown: item.isNewProfile ? null : template(projectEntries('승인 프로젝트')), approvedFileId: null })
    if (item.status !== 'SUBMITTED') return json(409, { status: 409, detail: '검토 대기 상태만 처리할 수 있습니다.', code: 'SUBMISSION_INVALID_STATE' })
    if (server.lead) return server.lead(action, data)
    item.status = action === 'approve' ? 'APPROVED_TO_HR' : 'REVISION_REQUESTED'
    return json(action === 'approve' ? 202 : 200, { submissionId: id, status: item.status })
  }
}

test('the team lead queue lists waiting and revision-requested submissions of their team members', async () => {
  const { server, career } = await loggedIn()
  leadServer(server, () => '', [
    leadItem('sub-3', 'SUBMITTED', { submittedAt: '2026-12-06T01:00:00Z' }),
    leadItem('sub-2', 'REVISION_REQUESTED', { employeeId: 'V011', employeeName: '서지우', reviewedAt: '2026-12-04T01:00:00Z' }),
    leadItem('sub-1', 'RESUBMITTED'), leadItem('sub-0', 'APPROVED_TO_HR'),
  ])
  const queue = await career.getManagerQueue()
  assert.deepEqual(plain(queue.map(({ person, submission }) => [person.id, person.name, submission.id, submission.status, submission.revisionAt ?? null])), [
    ['V010', '민호도', 'sub-3', 'pending', null],
    ['V011', '서지우', 'sub-2', 'revision', '2026-12-04T01:00:00Z'],
  ])
  assert.deepEqual(plain(server.calls.filter(call => call.pathname === '/api/v1/team-lead/profile-submissions').map(call => call.query.status)), ['SUBMITTED', 'REVISION_REQUESTED'])
})

test('a chosen submission is compared with the approved md; a first submission has none', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  leadServer(server, careerTemplate, [leadItem('sub-1', 'SUBMITTED'), leadItem('sub-2', 'SUBMITTED', { isNewProfile: true })])
  const review = await career.getManagerReview('sub-1')
  assert.equal(review.person.name, '민호도')
  assert.equal(review.submission.entries.projects[0].values.프로젝트명, '제출 프로젝트')
  assert.match(review.approved, /승인 프로젝트/)
  const { submissionDiff } = domain('career')
  assert.equal(submissionDiff(review.submission, review.registered, review.approved).first, false)
  assert.equal((await career.getManagerReview('sub-2')).approved, null)
  assert.equal(await career.getManagerReview('missing'), null)
})

test('revision and HR send go to the server with their reasons; an already handled submission is reported as such', async () => {
  const { server, career, reviews, domain } = await loggedIn()
  const { CareerSubmitError } = domain('careerValidation')
  const items = [leadItem('sub-1', 'SUBMITTED'), leadItem('sub-2', 'SUBMITTED')]
  leadServer(server, () => '', items)
  assert.equal((await career.requestRevision('sub-1', ' 기간 확인 ')).status, 'revision')
  assert.deepEqual(server.calls.at(-1).data, { reason: '기간 확인' })
  assert.equal((await career.sendToHr('sub-2', ' 레벨 인정 ')).status, 'approved')
  assert.deepEqual(server.calls.at(-1).data, { levelGrantReason: '레벨 인정' })
  assert.equal(career.ReviewConflictError, reviews.ReviewConflictError)
  await assert.rejects(career.sendToHr('sub-1', '사유'), error =>
    error instanceof reviews.ReviewConflictError && error.message === '이미 처리됐거나 없는 제출이에요. 목록을 새로 불러왔어요.')
  items.push(leadItem('sub-3', 'SUBMITTED'))
  server.lead = () => json(409, { status: 409, detail: '동일한 내용의 경력 파일이 이미 등록되어 있습니다.', code: 'CLIENT_DUPLICATE_FILE' })
  await assert.rejects(career.sendToHr('sub-3', '사유'), error => error instanceof CareerSubmitError && /같은 내용/.test(error.message))
})

test('an approved md that is not the career template is not used for comparison, so the review still opens', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  const original = '# 구성원 V010\n## 프로필\n\n| 전체 경력 | 근속연수 |\n| --- | --- |\n| 9년 | 7년 |\n'
  server.route = ({ pathname }) => pathname === '/api/v1/team-lead/profile-submissions/sub-1'
    ? json(200, { ...leadItem('sub-1', 'SUBMITTED'), submittedMarkdown: careerTemplate(projectEntries('제출 프로젝트')), approvedMarkdown: original }) : undefined
  const review = await career.getManagerReview('sub-1')
  assert.equal(review.approved, null)
  const { submissionDiff } = domain('career')
  assert.equal(submissionDiff(review.submission, review.registered, review.approved).first, true)
})

// 서버 표준 목록. 유형별 항목을 100개씩 나눠 준다. POST는 새 표준을 더한다.
function standardServer(server, items) {
  server.route = ({ method, pathname, query, data }) => {
    if (pathname !== '/api/v1/standard-entities') return undefined
    if (method === 'POST') {
      // 서버 PR #154: 띄어쓰기·기호를 빼고 비교하고, 겹친 표준을 알려 준다.
      const key = name => name.toLowerCase().replace(/[^0-9a-z가-힣+#&.]/g, '')
      const existing = (items[data.type] ?? []).find(item => key(item.name) === key(data.name))
      if (existing) return json(409, { status: 409, detail: '이미 있음', code: 'STANDARD_ENTITY_DUPLICATE', existingStandardId: existing.standardId, existingName: existing.name })
      const created = { type: data.type, standardId: `${data.type[0]}9${(items[data.type] ?? []).length}`, name: data.name, attributes: data.attributes ?? {}, activeAliasCount: 0 }
      items[data.type] = [...items[data.type] ?? [], created]
      return json(201, { ...created, catalogVersion: 'v2' })
    }
    return pageOf(items[query.type] ?? [], query)
  }
}
const std = (type, standardId, name, attributes = {}) => ({ type, standardId, name, attributes, activeAliasCount: 0 })

test('standard lists come from the server in the columns each screen reads', async () => {
  const { server, standards } = await loggedIn()
  const items = {
    CLIENT: [std('CLIENT', 'C01', 'SK', { legalName: '에스케이 주식회사', englishAbbreviation: 'SK', groupName: 'SK그룹' })],
    JOB: [std('JOB', 'J01', 'Project Management', { jobDefinition: '프로젝트를 이끈다' })],
    SKILLSET: [std('SKILLSET', 'SS01', 'Application PM', { jobId: 'J01', skillsetScope: '목표 수립과 실행' })],
    PROJECT: Array.from({ length: 130 }, (_, i) => std('PROJECT', `P${String(i + 1).padStart(4, '0')}`, `프로젝트 ${i + 1}`, { programKey: 'C01_PG01', businessType: '구축', year: 2018 })),
    SKILL: [std('SKILL', 'S001', 'Java', { kind: '프로그래밍 언어' })],
    JOB_GRADE: [std('JOB_GRADE', 'G1', 'Associate', { sortOrder: 1 })],
    TEAM: [std('TEAM', 'T001', '플랫폼팀', { fromYear: 1999, toYear: null })],
  }
  standardServer(server, items)
  assert.deepEqual(plain(await standards.getStandards('company')), [['C01', 'SK', '에스케이 주식회사', 'SK', 'SK그룹']])
  assert.deepEqual(plain(await standards.getStandards('job')), [['J01', 'Project Management', '프로젝트를 이끈다']])
  assert.deepEqual(plain(await standards.getStandards('skillset')), [['SS01', 'Application PM', 'Project Management', '목표 수립과 실행']])
  assert.deepEqual(plain(await standards.getStandards('skill')), [['S001', 'Java', '프로그래밍 언어']])
  assert.deepEqual(plain(await standards.getStandards('grade')), [['G1', 'Associate']])
  assert.deepEqual(plain(await standards.getStandards('team')), [['T001', '플랫폼팀', '1999', '']])
  const projects = await standards.getStandards('project')
  assert.equal(projects.length, 130)
  assert.deepEqual(plain(projects[0]), ['P0001', '프로젝트 1', 'SK', '', '2018', '구축'])
  assert.deepEqual(plain(await standards.getStandards('domain')), [])
})

test('standard lists are read once and read again after a new standard is registered', async () => {
  const { server, standards } = await loggedIn()
  const items = { CLIENT: [std('CLIENT', 'C01', 'SK', { groupName: 'SK그룹' })] }
  standardServer(server, items)
  const reads = () => server.calls.filter(call => call.method === 'GET' && call.query.type === 'CLIENT').length
  await standards.getStandards('company')
  await standards.getStandards('company')
  assert.equal(reads(), 1)
  const id = await standards.createStandard('company', ['새봄저축은행', '새봄저축은행 주식회사', 'SAEBOM', '기타'])
  assert.deepEqual(server.calls.at(-1).data, { type: 'CLIENT', name: '새봄저축은행', attributes: { legalName: '새봄저축은행 주식회사', englishAbbreviation: 'SAEBOM', groupName: '기타' } })
  assert.equal(id, 'C91')
  assert.equal((await standards.getStandards('company')).length, 2)
  assert.equal(reads(), 2)
})

test('a team is registered with numeric usage years; a malformed year is stopped instead of being dropped', async () => {
  const { server, standards } = await loggedIn()
  standardServer(server, { TEAM: [] })
  await standards.createStandard('team', ['데이터플랫폼팀', '2026', ''])
  assert.deepEqual(server.calls.at(-1).data, { type: 'TEAM', name: '데이터플랫폼팀', attributes: { fromYear: 2026 } })
  const posts = server.calls.filter(call => call.method === 'POST').length
  await assert.rejects(standards.createStandard('team', ['AI팀', '2026년', '']), { message: '사용 연도는 2026처럼 네 자리 숫자로 입력해 주세요.' })
  assert.equal(server.calls.filter(call => call.method === 'POST').length, posts)
})

test('a skillset is registered under its job ID; a duplicate name or a failed read is reported, not remembered', async () => {
  const { server, standards } = await loggedIn()
  const items = { JOB: [std('JOB', 'J05', 'Software Development')], SKILLSET: [] }
  standardServer(server, items)
  await standards.createStandard('skillset', ['Data Platform Engineering', 'Software Development', '데이터 플랫폼 설계'])
  assert.deepEqual(server.calls.at(-1).data, { type: 'SKILLSET', name: 'Data Platform Engineering', attributes: { jobId: 'J05', skillsetScope: '데이터 플랫폼 설계' } })
  await assert.rejects(standards.createStandard('skillset', ['Data Platform  engineering', 'Software Development', '']),
    { message: 'S90: Data Platform Engineering이 이미 있습니다.' })
  items.SKILLSET.push(std('SKILLSET', 'SS02', 'React'), std('SKILLSET', 'SS03', '새봄저축은행'), std('SKILLSET', 'SS04', 'SK텔레콤 2'))
  for (const [name, message] of [['react', 'SS02: React가 이미 있습니다.'], ['새봄 저축은행', 'SS03: 새봄저축은행이 이미 있습니다.'], ['SK텔레콤2', 'SS04: SK텔레콤 2가 이미 있습니다.']]) {
    await assert.rejects(standards.createStandard('skillset', [name, 'Software Development', '']), { message })
  }
  // 겹친 표준을 알려 주지 않는 서버(PR #154 이전)면 지금 문구 그대로
  server.route = ({ method }) => method === 'POST' ? json(409, { status: 409, detail: '이미 있음', code: 'STANDARD_ENTITY_DUPLICATE' }) : undefined
  await assert.rejects(standards.createStandard('company', ['SK', '', '', '']), { message: '같은 이름의 표준이 이미 등록되어 있습니다.' })
  server.route = () => json(500, { status: 500, detail: '오류' })
  await assert.rejects(standards.getStandards('role'))
  standardServer(server, { ROLE: [std('ROLE', 'R01', 'PM')] })
  assert.deepEqual(plain(await standards.getStandards('role')), [['R01', 'PM']])
})

test('submitting sends only the md: the server checks pending and same-as-approved itself', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate)
  await career.submitCareerTemplate('V072', { entries: projectEntries('새 프로젝트') })
  assert.deepEqual(plain(server.calls.filter(call => call.pathname.startsWith('/api/v1/profile')).map(call => `${call.method} ${call.pathname}`)),
    ['POST /api/v1/profile-submissions'])
})

test('a submission status the screen does not know yet is left out instead of shown as waiting', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { submissions: [submissionItem('sub-2', 'WITHDRAWN'), submissionItem('sub-1', 'APPROVED_TO_HR')] })
  assert.deepEqual(plain((await career.getCareer()).submissions.map(item => item.id)), ['sub-1'])
})

// 서버 직원 통합 프로필(API-035): 원본 경력 파일을 정규화해 저장한 경력
const normalizedProfile = {
  employeeId: 'V072', name: '홍길동', currentTeam: { teamId: 'T001', name: '플랫폼팀' }, career: { totalYears: 9.4, tenureYears: 7 },
  jobSkillsets: [{ jobName: 'Software Development', jobGradeName: 'Pro', skillsetName: 'Back-end Development', level: 3, careerMonths: 84, grantedDate: '2024-03-01', description: '백엔드 설계' }],
  currentSkills: [{ skillName: 'Java', proficiency: 3 }, { skillName: 'Kafka', proficiency: 2 }],
  participations: [{ projectName: 'SK텔레콤 통합 과금 플랫폼 고도화', clients: [{ clientId: 'C02', name: 'SK텔레콤' }], domains: [{ domainId: 'D01', name: '통신' }],
    startDate: null, endDate: '2025-06-30', startMonth: '2024-02', endMonth: '2025-06', isOngoing: false, achievement: '정산 시간 단축',
    roles: [{ roleId: 'R10', name: '백엔드 개발자' }], skills: [{ skillId: 'S001', name: 'Java' }, { skillId: 'S200', name: 'Kafka' }] }],
  coreCompetencies: [{ sentence: '대용량 트랜잭션 처리' }],
  certifications: [{ name: '정보처리기사', issuer: '한국산업인력공단', certType: '국가기술', acquiredDate: '2016-08-19' }],
  expertActivities: [{ title: 'Java 스터디', scope: '사내', activityType: '강의', startDate: '2023-01-01', endDate: null, description: '운영' }],
  awards: [{ title: '우수 프로젝트상', awardedBy: '대표이사', awardDate: '2024-12-01', reason: '성과' }],
  pendingReviewItems: [],
}

test('an existing member without an approved template md starts from the normalized career', async () => {
  const { server, career } = await loggedIn()
  server.route = ({ pathname }) => {
    if (pathname === '/api/v1/profile-submissions/me') return pageOf([], {})
    if (pathname === '/api/v1/profiles/me/latest-markdown') return json(200, { employeeId: 'V072', source: 'APPROVED', markdown: '# 구성원 V072\n## 프로필\n' })
    if (pathname === '/api/v1/employees/V072') return json(200, normalizedProfile)
  }
  const { registered } = await career.getCareer()
  const values = group => plain(registered[group].map(row => row.values))
  assert.deepEqual(values('profile'), [{ '전체 경력': '9년 5개월', 근속연수: '7년 0개월' }])
  assert.deepEqual(values('jobs'), [{ 직무: 'Software Development', 직무등급: 'Pro', 스킬셋: 'Back-end Development', '스킬셋 수준': 'Lv.3', '직무별 경력': '7년 0개월', '스킬셋 부여일': '2024-03-01', 설명: '백엔드 설계' }])
  assert.deepEqual(values('skills'), [{ '보유 기술': 'Java', 숙련도: '상' }, { '보유 기술': 'Kafka', 숙련도: '중' }])
  assert.deepEqual(values('projects'), [{ 프로젝트명: 'SK텔레콤 통합 과금 플랫폼 고도화', 고객사: 'SK텔레콤', 도메인: '통신', '수행 역할': '백엔드 개발자',
    시작일: '2024-02', 종료일: '2025-06-30', '프로젝트 사용 기술': 'Java, Kafka', '고객 커버 범위': '', '주요성과 및 수행 내용': '정산 시간 단축' }])
  assert.deepEqual(values('competencies'), [{ 핵심역량: '대용량 트랜잭션 처리' }])
  assert.deepEqual(values('certificates'), [{ 자격증명: '정보처리기사', 발급기관: '한국산업인력공단', 구분: '국가기술', 취득일: '2016-08-19' }])
  assert.deepEqual(values('activities'), [{ 활동명: 'Java 스터디', '구분 · 유형': '사내 · 강의', '활동 기간': '2023-01-01 ~', '활동 설명': '운영' }])
  assert.deepEqual(values('awards'), [{ 포상명: '우수 프로젝트상', '수여 주체': '대표이사', 수상일: '2024-12-01', '포상 사유': '성과' }])
  assert.equal(registered.assignments, undefined)
})

test('missing numbers in the normalized career leave blanks instead of NaN, and empty rows are dropped', async () => {
  const { server, career } = await loggedIn()
  const partial = { career: { totalYears: null }, jobSkillsets: [{ jobName: 'Software Development', skillsetName: 'Back-end Development' }],
    expertActivities: [{ title: '외부 강연', scope: '대외' }] }
  server.route = ({ pathname }) => pathname === '/api/v1/profile-submissions/me' ? pageOf([], {})
    : pathname === '/api/v1/profiles/me/latest-markdown' ? json(200, { employeeId: 'V072', source: 'NONE', markdown: null })
    : pathname === '/api/v1/employees/V072' ? json(200, partial) : undefined
  const { registered } = await career.getCareer()
  assert.equal(registered.profile, undefined)
  assert.deepEqual(plain(registered.jobs[0].values), { 직무: 'Software Development', 직무등급: '', 스킬셋: 'Back-end Development', '스킬셋 수준': '', '직무별 경력': '', '스킬셋 부여일': '', 설명: '' })
  assert.equal(registered.activities[0].values['구분 · 유형'], '대외')
})

test('an approved template md still wins over the normalized career, and a member with nothing stays empty', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  careerServer(server, careerTemplate, { latest: { source: 'APPROVED', markdown: careerTemplate(projectEntries('앱으로 승인됨')) } })
  assert.equal((await career.getCareer()).registered.projects[0].values.프로젝트명, '앱으로 승인됨')
  assert.equal(server.callsTo('/api/v1/employees/V072'), 0)
  const empty = { ...normalizedProfile, career: null, jobSkillsets: [], currentSkills: [], participations: [], coreCompetencies: [], certifications: [], expertActivities: [], awards: [] }
  server.route = ({ pathname }) => pathname === '/api/v1/profile-submissions/me' ? pageOf([], {})
    : pathname === '/api/v1/profiles/me/latest-markdown' ? json(200, { employeeId: 'V072', source: 'NONE', markdown: null })
    : pathname === '/api/v1/employees/V072' ? json(200, empty) : undefined
  assert.equal(domain('career').hasCareerRows((await career.getCareer()).registered), false)
})

test('the team lead compares a first app submission with the normalized career', async () => {
  const { server, career, domain } = await loggedIn()
  const { careerTemplate } = domain('careerTemplate')
  server.route = ({ pathname }) => {
    if (pathname === '/api/v1/team-lead/profile-submissions/sub-1') return json(200, { ...leadItem('sub-1', 'SUBMITTED', { employeeId: 'V072' }), submittedMarkdown: careerTemplate(projectEntries('새 프로젝트')), approvedMarkdown: null })
    if (pathname === '/api/v1/employees/V072') return json(200, normalizedProfile)
  }
  const review = await career.getManagerReview('sub-1')
  assert.match(review.approved, /SK텔레콤 통합 과금 플랫폼 고도화/)
  assert.equal(domain('career').submissionDiff(review.submission, review.registered, review.approved).first, false)
})

// 경력 파일 처리 현황 (#64, JEV-213): 서버 ProfileFileController 응답을 줄인 예시
const serverFiles = [
  { fileId: 'file-1', submissionId: null, employeeId: 'V026', fileName: 'V026_경력.md', version: 1, status: 'COMPLETED', isActive: true,
    latestJobId: 'job-1', graphSyncStatus: 'SYNCED', autoRetryCount: 0, uploadedAt: '2026-12-01T01:00:00Z', approvedAt: null },
  { fileId: 'file-2', submissionId: 'sub-9', employeeId: 'V072', fileName: 'V072.md', version: 2, status: 'REVIEW_REQUIRED', isActive: true,
    latestJobId: 'job-2', graphSyncStatus: 'NOT_REQUESTED', autoRetryCount: 0, uploadedAt: '2026-12-02T01:00:00Z', approvedAt: '2026-12-03T01:00:00Z' },
  { fileId: 'file-3', submissionId: null, employeeId: 'V080', fileName: 'V080.md', version: 1, status: 'FAILED', isActive: true,
    latestJobId: 'job-3', graphSyncStatus: 'NOT_REQUESTED', autoRetryCount: 3, uploadedAt: '2026-12-02T05:00:00Z', approvedAt: null },
]
const fileDetail = {
  'file-2': { summary: { autoConfirmed: 10, reviewRequired: 4, hrConfirmed: 0, excluded: 1 }, graphSync: { status: 'NOT_REQUESTED', updatedAt: null }, failure: null },
  'file-3': { summary: null, graphSync: { status: 'NOT_REQUESTED', updatedAt: null }, failure: { stage: 'JUDGE', code: 'AI_TIMEOUT', message: 'AI 응답이 늦어 정규화하지 못했어요.', retryable: true } },
}
function profileFileRoutes(server, files = structuredClone(serverFiles)) {
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/profile-files' && method === 'GET') return pageOf(files, query)
    if (pathname === '/api/v1/profile-files' && method === 'POST') {
      if (!(data instanceof FormData) || !data.get('file')) return problem(400, '업로드할 경력 Markdown 파일(.md)이 비어 있습니다.')
      if (query.employeeId === 'V999') return problem(404, '등록되지 않은 직원입니다: V999')
      return json(202, { fileId: 'file-new', employeeId: query.employeeId, version: 1, status: 'QUEUED' })
    }
    const m = /^\/api\/v1\/profile-files\/([^/]+)(\/.*)?$/.exec(pathname)
    if (!m) return null
    const file = files.find(f => f.fileId === m[1])
    if (!file) return problem(404, '경력 파일을 찾을 수 없습니다.')
    if (!m[2]) return json(200, { ...file, ...(fileDetail[file.fileId] ?? { summary: null, graphSync: { status: file.graphSyncStatus, updatedAt: null }, failure: null }) })
    if (m[2] === '/graph-sync-retries' && method === 'POST') {   // 서버: COMPLETED·활성 파일만
      if (file.status !== 'COMPLETED') return problem(409, '확정 완료(COMPLETED) 상태의 경력 파일만 그래프 반영을 재시도할 수 있습니다.')
      file.graphSyncStatus = 'PENDING'
      return json(202, { fileId: file.fileId, status: 'PENDING' })
    }
    if (m[2] === '/processing-jobs' && method === 'POST') {   // 서버: FAILED 파일만
      if (file.status !== 'FAILED') return problem(409, '재처리할 수 없는 상태입니다.')
      file.status = 'PROCESSING'; delete fileDetail[file.fileId]
      return json(202, { jobId: 'job-9', fileId: file.fileId, attempt: 2, status: 'QUEUED', fileStatus: 'PROCESSING' })
    }
    if (m[2] === '/rows') return pageOf([{ sourceRowId: 'row-1', fileId: file.fileId, employeeId: file.employeeId, line: 12, section: 'projects',
      cells: { 프로젝트명: '물류 플랫폼 구축', 인원: 5, 비고: null }, decisionCount: 2, pendingReviewCount: 1 }], query)
    if (m[2] === '/decisions') return json(200, { fileId: file.fileId, items: [{ decisionId: 'd-1', sourceRowId: 'row-1', line: 12, rawText: '물류 플랫폼',
      entityType: 'PROJECT', standardId: 'P0079', standardName: '물류 플랫폼 구축', status: 'AUTO_CONFIRMED', confidence: 0.93 }], page: 0, size: 1, totalElements: 1 })
    return null
  }
}

test('career file summaries are sorted and return before any detail requests', async () => {
  const { server, files, domain } = await loggedIn()
  profileFileRoutes(server)
  const list = await files.getProfileFiles()
  const { fileState, fileStateDescription, canRetryFile } = domain('profileFiles')
  assert.deepEqual(plain(list.map(f => f.id)), ['file-2', 'file-3', 'file-1'])   // 승인 시각·업로드 시각 최신 순
  assert.deepEqual(plain(list.map(f => fileState(f))), ['hrReview', 'failed', 'applied'])
  assert.deepEqual(plain(list.map(f => fileStateDescription(f))), ['HR 검토 대기', '정규화 실패 · 자동 재시도 3회', '반영 완료'])
  assert.deepEqual(plain(list.map(f => f.source)), ['submission', 'bulk', 'bulk'])
  assert.deepEqual(server.calls.filter(c => /^\/api\/v1\/profile-files\//.test(c.pathname)), [])
  const reviewed = await files.getProfileFile('file-2')
  assert.equal(fileStateDescription(reviewed), 'HR 검토 대기 4개')
  const failed = await files.getProfileFile('file-3')
  assert.equal(canRetryFile(failed), true)
  assert.equal(failed.failure.reason, 'AI 응답이 늦어 정규화하지 못했어요.')
  assert.equal(await files.getProfileFile('nope'), null)
})

test('server file and graph status map to the processing stages; extraction and graph failures keep their stage', () => {
  const { serverStages, fromServerFile, canRetryFile } = app(fakeServer()).domain('profileFiles')
  const statuses = (status, graph, at) => serverStages(status, graph, at).map(s => `${s.key}:${s.status}`).join(' ')
  assert.equal(statuses('QUEUED', 'NOT_REQUESTED'), 'normalize:waiting hrReview:waiting store:waiting graph:waiting')
  assert.equal(statuses('PROCESSING', 'NOT_REQUESTED'), 'normalize:running hrReview:waiting store:waiting graph:waiting')
  assert.equal(statuses('COMPLETED', 'RUNNING'), 'normalize:done hrReview:done store:done graph:running')
  assert.equal(statuses('FAILED', 'NOT_REQUESTED', 'store'), 'normalize:done hrReview:done store:failed graph:waiting')
  const parse = fromServerFile({ ...serverFiles[2], failure: { stage: 'PARSE', code: 'PARSE_FAILED', message: null, retryable: false } })
  assert.deepEqual(plain(parse.stages.map(s => s.key)), ['extract', 'normalize', 'hrReview', 'store', 'graph'])
  assert.equal(parse.failure.reason, 'PARSE_FAILED')
  assert.equal(canRetryFile(parse), false)   // 원문을 못 읽은 파일은 다시 올려야 한다
  const graph = fromServerFile({ ...serverFiles[0], graphSyncStatus: 'FAILED' })
  assert.deepEqual(plain({ ...graph.failure }), { stage: 'graph', reason: '그래프 반영에 실패했어요.' })
  assert.equal(canRetryFile(graph), true)
  assert.equal(canRetryFile(fromServerFile({ ...serverFiles[0], graphSyncStatus: 'FAILED', isActive: false })), false)   // 활성 파일만 그래프 반영 재시도
})

test('an older file finished after a newer version is shown as superseded, not waiting, and is left out of the running count', () => {
  const { fromServerFile, fileState, fileStateDescription, fileSummary } = app(fakeServer()).domain('profileFiles')
  // 새 버전이 먼저 반영되면 서버는 이전 파일을 완료로 두되 활성으로 바꾸지 않고 그래프 반영도 요청하지 않는다
  const old = fromServerFile({ ...serverFiles[0], isActive: false, graphSyncStatus: 'NOT_REQUESTED' })
  assert.equal(fileState(old), 'superseded')
  assert.equal(fileStateDescription(old), '새 버전으로 대체됨')
  assert.equal(old.stages.find(stage => stage.key === 'graph').status, 'skipped')
  assert.equal(fileState(fromServerFile({ ...serverFiles[0], isActive: false, graphSyncStatus: 'SUPERSEDED' })), 'superseded')
  // 반영까지 끝난 뒤 새 버전에 밀린 파일은 반영 완료, 아직 처리 중인 새 파일(활성 전)은 처리 중
  assert.equal(fileState(fromServerFile({ ...serverFiles[0], isActive: false })), 'applied')
  const queued = fromServerFile({ ...serverFiles[0], status: 'QUEUED', isActive: false, graphSyncStatus: 'NOT_REQUESTED' })
  assert.equal(fileState(queued), 'running')
  const summary = fileSummary([old, queued])
  assert.deepEqual([summary.running, summary.superseded, summary.total], [1, 1, 2])
})

test('HR upload sends the md as a file with the employee ID; non-template md is stopped before sending; server errors reach the screen', async () => {
  const { server, files, domain } = await loggedIn()
  profileFileRoutes(server)
  const md = domain('careerTemplate').careerTemplate()
  assert.deepEqual(plain({ ...await files.uploadProfileFile(new File([md], 'V026.md'), 'V026') }), { fileId: 'file-new' })
  const call = server.calls.find(c => c.pathname === '/api/v1/profile-files' && c.method === 'POST')
  assert.equal(call.query.employeeId, 'V026')
  assert.equal(call.headers['Content-Type'], undefined)   // 경계(boundary)는 브라우저가 정한다
  assert.equal(await call.data.get('file').text(), md)
  const before = server.calls.length
  await assert.rejects(files.uploadProfileFile(new File(['# 그냥 메모'], 'memo.md'), 'V026'), /템플릿이 맞지 않아요/)
  await assert.rejects(files.uploadProfileFile(new File([md], 'V026.txt'), 'V026'), /md 파일만/)
  assert.equal(server.calls.length, before)
  await assert.rejects(files.uploadProfileFile(new File([md], 'V999.md'), 'V999'), /등록되지 않은 직원/)
})

test('employee and HR Markdown entry points accept exactly 1 MiB and reject invalid files before reading', async () => {
  const { server, career, files, domain } = await loggedIn()
  profileFileRoutes(server)
  const template = domain('careerTemplate').careerTemplate({ projects: [{ id: 'entry', values: { 프로젝트명: '테스트 프로젝트' } }] })
  const limit = 1024 * 1024
  const text = template + '\n'.repeat(limit - Buffer.byteLength(template))
  const exact = new File([text], 'career.MD')
  assert.equal(exact.size, limit)
  assert.equal((await career.importCareerMarkdown(exact)).entries.projects[0].values.프로젝트명, '테스트 프로젝트')
  assert.ok((await files.uploadProfileFile(exact, 'V026')).fileId)

  for (const [name, size, message] of [
    ['career.md', limit + 1, '1MB보다 큰 파일은 올릴 수 없어요.'],
    ['career.md.txt', limit, 'md 파일만 올릴 수 있어요.'],
    ['empty.md', 0, '빈 파일이에요.'],
  ]) {
    const file = { name, size, text: async () => assert.fail('Invalid file was read') }
    await assert.rejects(career.importCareerMarkdown(file), { name: 'CareerFileError', message })
    await assert.rejects(files.uploadProfileFile(file, 'V026'), { message })
    assert.equal(files.checkUpload(name, size, text), message)
  }
})

test('retrying a failed file asks the server to process it again (graph-only failures retry the graph) and returns the new status; rows and decisions come from the file', async () => {
  const { server, files, domain } = await loggedIn()
  profileFileRoutes(server)
  const file = await files.retryFileProcessing('file-3')
  assert.equal(domain('profileFiles').fileState(file), 'running')
  assert.equal(server.callsTo('/api/v1/profile-files/file-3/processing-jobs'), 1)
  // 그래프 반영만 실패한 파일(COMPLETED)은 재처리가 아니라 그래프 반영만 다시
  profileFileRoutes(server, [{ ...serverFiles[0], graphSyncStatus: 'FAILED' }])
  const graph = await files.retryFileProcessing('file-1')
  assert.equal(domain('profileFiles').fileState(graph), 'running')
  assert.equal(server.callsTo('/api/v1/profile-files/file-1/graph-sync-retries'), 1)
  assert.equal(server.callsTo('/api/v1/profile-files/file-1/processing-jobs'), 0)
  profileFileRoutes(server)
  const extraction = await files.getFileExtraction('file-2')
  assert.deepEqual(plain(extraction.rows.map(r => ({ ...r, cells: { ...r.cells } }))), [{ rowId: 'row-1', line: 12, cells: { 프로젝트명: '물류 플랫폼 구축', 인원: '5', 비고: '' } }])
  assert.deepEqual(plain(extraction.decisions.map(d => `${d.rawText}→${d.standardId}`)), ['물류 플랫폼→P0079'])
})

// 정규화 검토 (#65): 서버 묶음(기술 등)과 묶이지 않는 한 건짜리 판정(고객사·프로젝트·팀)
const suggestion = (standardId, name, probability) => ({ standardId, name, probability })
const reviewCluster = (overrides = {}) => ({ clusterId: 'rc-1', entityType: 'SKILL', clusterKey: 'react', representativeText: 'React.js', mentionCount: 3, employeeCount: 2,
  status: 'PENDING', resolvedStandardId: null, resolvedStandardName: null, version: 4, resolvedAt: null,
  topSuggestions: [suggestion('S120', 'React', 0.72), suggestion('S121', 'React Native', 0.2)], ...overrides })
const mention = (decisionId, employeeId, fileId, line) => ({ decisionId, fileId, employeeId, sourceRowId: `row-${decisionId}`, line, section: '보유기술',
  rawText: 'React.js', status: 'REVIEW_REQUIRED', hrReason: 'LOW_CONFIDENCE', reason: '표기가 비슷해요', sourceRowCells: { '보유 기술': 'React.js', 숙련도: 3 } })
const singleDecision = (overrides = {}) => ({ decisionId: 'dl-9', fileId: 'file-2', employeeId: 'V026', sourceRowId: 'row-9', line: 40, reviewClusterId: null,
  entityType: 'CLIENT', rawText: '에스케이티', standardId: null, standardName: null, status: 'REVIEW_REQUIRED', hrReason: 'UNDECIDABLE', method: 'JEV',
  confidence: 0.41, suggestions: [suggestion('C02', 'SK텔레콤', 0.41)], reason: '약칭', actorUserName: null, createdAt: '2026-12-07T01:00:00Z', ...overrides })

function reviewServer(server, { clusters = [reviewCluster()], singles = [singleDecision()], history = [] } = {}) {
  server.route = ({ method, pathname, query, data }) => {
    if (pathname === '/api/v1/review-clusters') return pageOf(clusters, query)
    if (pathname === '/api/v1/review-clusters/rc-1') return json(200, { ...clusters[0], suggestions: clusters[0].topSuggestions,
      mentions: [mention('dl-1', 'V010', 'file-1', 12), mention('dl-2', 'V012', 'file-1', 30), mention('dl-3', 'V012', 'file-3', 8)] })
    if (pathname === '/api/v1/review-clusters/rc-1/resolve') return server.resolve?.(data) ?? json(200, { clusterId: 'rc-1', status: 'CONFIRMED', version: 5 })
    if (pathname === '/api/v1/decisions' && method === 'GET') {
      if (query.method === 'HR' && query.latestOnly === 'false') return pageOf(history, query)
      return pageOf(singles.filter(item => (!query.status || item.status === query.status) && (!query.method || item.method === query.method)), query)
    }
    if (pathname === '/api/v1/decisions/dl-9') return json(200, { ...singles[0], sourceRow: { sourceRowId: 'row-9', line: 40, cells: { 고객사: '에스케이티' } } })
    if (pathname === '/api/v1/decisions/dl-9/reviews') return server.review?.(data) ?? json(200, { decisionId: 'dl-10', status: 'HR_CONFIRMED' })
    if (pathname.startsWith('/api/v1/profile-files/')) return json(200, { fileId: pathname.split('/').at(-1), fileName: `${pathname.split('/').at(-1)}.md`, employeeId: 'V010', version: 1, status: 'REVIEW_REQUIRED', autoRetryCount: 0, uploadedAt: null })
  }
}
const review = { decision: 'link', standardId: 'S120', note: '', actor: 'HR' }

test('the review list shows groups and single reviews together, with every server type on the screen', async () => {
  const { server, reviews } = await loggedIn()
  reviewServer(server, { clusters: [reviewCluster(), reviewCluster({ clusterId: 'rc-2', entityType: 'JOB', representativeText: '개발', status: 'CONFIRMED', resolvedStandardId: 'J04', resolvedStandardName: 'Backend 개발', topSuggestions: [suggestion('J05', 'Software Development', 0.5)] })],
    singles: [singleDecision(), singleDecision({ decisionId: 'dl-7', reviewClusterId: 'rc-1' }),
      // 철회된 판정: HR이 만든 '검토 대기' 행이라 두 목록에 모두 나온다
      singleDecision({ decisionId: 'dl-8', method: 'HR', rawText: '철회된 표기' })] })
  const items = await reviews.getReviews()
  assert.deepEqual(plain(items.map(item => [item.id, item.entityType, item.originalText, item.status, item.occurrenceCount, item.standardId, item.confidence, item.version ?? null])), [
    ['c:rc-1', 'skill', 'React.js', 'pending', 3, 'S120', 0.72, 4],
    ['c:rc-2', 'job', '개발', 'modified', 3, 'J05', 0.5, 4],
    ['d:dl-9', 'company', '에스케이티', 'pending', 1, 'C02', 0.41, null],
    ['d:dl-8', 'company', '철회된 표기', 'pending', 1, 'C02', 0.41, null],
  ])
  assert.equal(items[1].correctedStandardId, 'J04')
  assert.equal(items[1].correctedStandardName, 'Backend 개발')
})

test('a group opens with every place it appears; a single review with its source row', async () => {
  const { server, reviews } = await loggedIn()
  reviewServer(server)
  const group = await reviews.getReview('c:rc-1')
  assert.deepEqual(plain(group.memberIds), ['V010', 'V012'])
  assert.deepEqual(plain(group.candidates.map(item => [item.standardId, item.score])), [['S120', 0.72], ['S121', 0.2]])
  const contexts = await reviews.getReviewContexts('c:rc-1', group)
  assert.deepEqual(plain(contexts.map(item => [item.fileName, item.line, item.row.cells['보유 기술'], item.row.cells.숙련도])),
    [['file-1.md', 12, 'React.js', '3'], ['file-1.md', 30, 'React.js', '3'], ['file-3.md', 8, 'React.js', '3']])
  const single = await reviews.getReview('d:dl-9')
  assert.deepEqual(plain([single.entityType, single.context.row.cells, single.sources[0].line]), ['company', { 고객사: '에스케이티' }, 40])
  assert.equal(await reviews.getReview('x:unknown'), null)
})

test('judgments go to the group or the single review with the right action, and a judgment made elsewhere first is reported', async () => {
  const { server, reviews } = await loggedIn()
  reviewServer(server)
  // 화면에서 연 버전으로 판정한다. 저장 직전에 다시 읽지 않는다.
  const group = await reviews.getReview('c:rc-1')
  const calls = server.calls.length
  assert.equal(await reviews.submitReview('c:rc-1', review, group), 'c:rc-1')
  assert.equal(server.calls.length, calls + 1)
  assert.deepEqual(server.calls.at(-1).data, { action: 'APPROVE', standardId: 'S120', expectedVersion: 4 })
  await reviews.submitReview('c:rc-1', { ...review, standardId: 'S121', note: ' 모바일 앱 ' }, group)
  assert.deepEqual(server.calls.at(-1).data, { action: 'OVERRIDE', standardId: 'S121', reason: '모바일 앱', expectedVersion: 4 })
  // 방금 등록한 표준에 연결하면 서버가 요구하는 사유를 채워 보낸다.
  await reviews.submitReview('c:rc-1', { ...review, decision: 'register', standardId: 'S900' }, group)
  assert.deepEqual(server.calls.at(-1).data, { action: 'OVERRIDE', standardId: 'S900', reason: '신규 표준 등록', expectedVersion: 4 })
  // 한 건짜리는 판정하면 서버가 새 판정 ID를 만든다.
  const single = await reviews.getReview('d:dl-9')
  assert.equal(await reviews.submitReview('d:dl-9', { decision: 'exclude', standardId: null, note: '회사 이름이 아님', actor: 'HR' }, single), 'd:dl-10')
  assert.deepEqual(server.calls.at(-1).data, { action: 'EXCLUDE', reason: '회사 이름이 아님' })
  server.resolve = () => json(409, { status: 409, detail: '다른 사용자가 이미 묶음을 수정했습니다.', code: 'REVIEW_CLUSTER_VERSION_CONFLICT', currentVersion: 5 })
  await assert.rejects(reviews.submitReview('c:rc-1', review, group), { name: 'ReviewConflictError', message: '다른 HR이 먼저 판정한 항목이에요. 목록을 새로 불러와 확인해 주세요.' })
  server.review = () => json(409, { status: 409, detail: '이미 후속 판정으로 대체된 판정입니다.', code: 'DECISION_ALREADY_SUPERSEDED' })
  await assert.rejects(reviews.submitReview('d:dl-9', { ...review, standardId: 'C02' }, single), { name: 'ReviewConflictError' })
})

test('judgment history shows one line per group judgment and one per single review', async () => {
  const { server, reviews } = await loggedIn()
  const hr = (decisionId, overrides) => singleDecision({ decisionId, method: 'HR', status: 'HR_CONFIRMED', actorUserName: '김HR', createdAt: '2026-12-07T03:00:00.120Z', ...overrides })
  reviewServer(server, { history: [
    hr('dl-21', { reviewClusterId: 'rc-1', entityType: 'SKILL', rawText: 'React.js', standardId: 'S120', standardName: 'React', employeeId: 'V010', suggestions: [suggestion('S120', 'React', 0.72)] }),
    hr('dl-22', { reviewClusterId: 'rc-1', entityType: 'SKILL', rawText: 'React.js', standardId: 'S120', standardName: 'React', employeeId: 'V012', suggestions: [suggestion('S120', 'React', 0.72)], createdAt: '2026-12-07T03:00:00.480Z' }),
    hr('dl-10', { status: 'EXCLUDED', reason: '회사 이름이 아님', createdAt: '2026-12-07T04:00:00Z' }),
    hr('dl-11', { status: 'REVIEW_REQUIRED', createdAt: '2026-12-07T05:00:00Z' }),
  ] })
  const entries = await reviews.getReviewHistory()
  assert.deepEqual(plain(entries.map(entry => [entry.reviewId, entry.action, entry.actor, entry.toStandardId, entry.scope.occurrenceCount, entry.scope.memberIds])), [
    ['d:dl-10', 'excluded', '김HR', null, 1, ['V026']],
    ['c:rc-1', 'approved', '김HR', 'S120', 2, ['V010', 'V012']],
  ])
})

test('review results of one file come from the file decisions only, so a team lead can open them too', async () => {
  const { server, reviews } = await loggedIn()
  server.route = ({ pathname }) => {
    if (pathname.startsWith('/api/v1/review-clusters')) return json(403, { status: 403, detail: '권한 없음' })
    if (pathname === '/api/v1/profile-files/file-1/decisions') return json(200, { items: [
      { ...singleDecision({ decisionId: 'dl-1', fileId: 'file-1', reviewClusterId: 'rc-1', entityType: 'SKILL', rawText: 'React.js', line: 12, suggestions: [suggestion('S120', 'React', 0.72)] }) },
      { ...singleDecision({ decisionId: 'dl-2', fileId: 'file-1', reviewClusterId: 'rc-1', entityType: 'SKILL', rawText: 'React.js', line: 30, status: 'HR_CONFIRMED', method: 'HR', standardId: 'S121', standardName: 'React Native', suggestions: [suggestion('S120', 'React', 0.72)] }) },
      { ...singleDecision({ decisionId: 'dl-3', fileId: 'file-1', status: 'AUTO_CONFIRMED', method: 'JEV' }) },
    ] })
  }
  const items = await reviews.getReviewList('file-1')
  assert.deepEqual(plain(items.map(item => [item.id, item.originalText, item.occurrenceCount, item.sources.map(source => source.line), item.status, item.correctedStandardName ?? null])),
    [['c:rc-1', 'React.js', 2, [12, 30], 'modified', 'React Native']])
  assert.deepEqual(plain(await reviews.getReviewList()), [])
})

test('recommendation evidence is found in the original: project rows by evidence (decisionId), held skills by name in the tables', async () => {
  const { server, profiles } = await loggedIn()
  const evidence = { 'd-14': { line: 14, fileId: 'file-1' }, 'd-15': { line: 15, fileId: 'file-1' }, 'd-old': { line: 3, fileId: 'file-0' } }
  server.route = ({ pathname }) => {
    if (pathname === '/api/v1/employees/V174') return json(200, { participations: [
      { projectId: 'P0487', sourceRowId: 'f1:14', decisionId: 'd-14' }, { projectId: 'P0487', sourceRowId: 'f1:15', decisionId: 'd-15' },
      { projectId: 'P0001', sourceRowId: 'f1:16', decisionId: 'd-16' },   // 근거가 아닌 프로젝트: 근거를 읽지 않는다
      { projectId: 'P0488', sourceRowId: 'old:3', decisionId: 'd-old' },  // 예전 파일의 줄: 지금 원문이 아니라 뺀다
      { projectId: 'P0489', sourceRowId: 'broken', decisionId: 'd-broken' },   // 근거를 못 읽으면 그 근거만 뺀다
    ] })
    // PM 은 원본 행 전체(API-041)가 403 — 근거 상세(API-040)만 쓴다 (#168)
    if (pathname.startsWith('/api/v1/source-rows/')) return json(403, { status: 403, detail: '원본 파일 행 조회 권한이 없습니다.' })
    const id = decodeURIComponent(pathname.replace('/api/v1/evidence/', ''))
    if (pathname.startsWith('/api/v1/evidence/')) return evidence[id] ? json(200, evidence[id]) : json(500, { status: 500, detail: '오류' })
  }
  const lines = Array(22).fill('')
  // 여러 줄 주석을 지워도 줄 번호는 서버(원문 행)와 같아야 한다
  Object.assign(lines, { 0: '<!-- JevRA career template v1', 1: '  여러 줄 주석 -->', 2: '# 경력',
    11: '| 프로젝트명 | 고객사 | 사용 기술 |', 12: '|---|---|---|', 13: '| AICC | SK텔레콤 | Java, Spring |', 14: '| AICC 2단계 | SK텔레콤 | Kafka |',
    17: '| Java | 숙련도 |', 18: '|---|---|', 19: '| java | 상 |', 20: '| Python | 중 |' })
  const skill = { kind: '기술', label: 'Java', projectIds: ['P0487', 'P0489'], names: ['Java'] }
  const client = { kind: '고객사', label: 'SK텔레콤', projectIds: ['P0487', 'P0488'], names: [] }
  const found = (await profiles.getEvidenceResult('V174', { markdown: lines.join('\n'), fileId: 'file-1' }, [skill, client])).lines
  assert.deepEqual(plain(found.map(item => [item.line, item.targets.map(target => target.label)])),
    [[14, ['Java', 'SK텔레콤']], [15, ['Java', 'SK텔레콤']], [20, ['Java']]])   // 표 머리 행(18줄)은 이름이 같아도 빼고, 대소문자는 가리지 않는다
  assert.ok(!server.calls.some(call => decodeURIComponent(call.pathname).endsWith('d-16')))
  assert.ok(!server.calls.some(call => call.pathname.startsWith('/api/v1/source-rows/')))

  // 원문 파일을 모르면(승인본 없음) 이름으로만 찾고 서버에 묻지 않는다
  const before = server.calls.length
  assert.deepEqual(plain((await profiles.getEvidenceResult('V174', { markdown: lines.join('\n'), fileId: null }, [skill, client])).lines.map(item => item.line)), [14, 20])
  assert.equal(server.calls.length, before)
})

test('issue #120 QA fixes: table last-row highlight, detail-fetch fallback, standard skill linking, follow-up filter restoration, isolated person recovery, and compare raw evidence', async () => {
  const { server, chat, profiles, domain } = await loggedIn()
  const evidence = domain('evidence')

  // 1) 표 마지막 줄(바로 아래 빈 줄 · 파일 끝)도 하이라이트 대상에 포함 (#120-4)
  const mdLastRow = [
    '## 보유기술 [skills]',
    '| 보유 기술 | 숙련도 |',
    '| --- | --- |',
    '| Python | 중 |',
    '| Java | 상 |',
    '',
    '## 직무 및 스킬셋 [jobs]',
    '| 직무 | 직무등급 | 스킬셋 | 스킬셋 수준 | 직무별 경력 |',
    '| --- | --- | --- | --- | --- |',
    '| Architect | Expert | Software Architect | Lv.2 | 12년 0개월 |',
  ].join('\n')
  const skillTarget = { kind: '기술', label: 'Java', projectIds: [], names: ['Java'] }
  const ssTarget = { kind: '스킬셋', label: 'Software Architect', projectIds: [], names: ['Software Architect'] }
  const foundLast = evidence.nameLines(mdLastRow, [skillTarget, ssTarget])
  assert.equal(foundLast.has(5), true)   // 표 바로 아래 빈 줄이 있어도 마지막 행(5줄) 매칭
  assert.equal(foundLast.has(10), true)  // 파일 끝 마지막 행(10줄) 매칭

  // 2) 구성원 상세 조회(/api/v1/employees/{id}) 실패 시에도 원문 이름 근거는 유지하고 실패 여부만 표시 (#120-3)
  server.route = ({ pathname }) => {
    if (pathname === '/api/v1/employees/V174') return problem(500, '상세 조회 오류')
  }
  const partial = await profiles.getEvidenceResult('V174', { markdown: mdLastRow, fileId: 'file-1' }, [
    { kind: '기술', label: 'Java', projectIds: ['P0487'], names: ['Java'] },
  ])
  assert.equal(partial.projectLookupFailed, true)
  assert.deepEqual(plain(partial.lines.map(x => x.line)), [5])

  // 3) 성장 비교 원문 근거 추출 (스킬셋 수준 + 보유기술 숙련도/전체 경력/프로젝트)
  const mdCompare = [
    '## 프로필 [profile]',
    '| 전체 경력 | 근속연수 |',
    '| --- | --- |',
    '| 8년 6개월 | 4년 2개월 |',
    '',
    mdLastRow,
    '',
    '## 프로젝트 수행이력 [projects]',
    '| 프로젝트명 | 프로젝트 사용 기술 |',
    '| --- | --- |',
    '| 차세대 결제 | Java, Spring |',
  ].join('\n')
  const ssEv = evidence.extractCompareEvidence(mdCompare, { basis: 'SKILLSET', name: 'Software Architect', job: 'Architect' })
  assert.equal(ssEv.length, 1)
  assert.equal(ssEv[0].section, '직무 및 스킬셋')
  assert.ok(ssEv[0].pairs.some(p => p.label === '스킬셋 수준' && p.value === 'Lv.2'))
  const skEv = evidence.extractCompareEvidence(mdCompare, { basis: 'MEMBER_SKILL', name: 'Java 숙련도' })
  assert.deepEqual(plain(skEv.map(x => x.section)), ['보유기술', '프로필', '프로젝트 수행이력'])

  // 3-1) Java 비교 근거에 JavaScript가 부분 문자열로 섞이지 않으며, 정확한 일치를 보조 매칭보다 우선한다 (PR #126 리뷰)
  const mdJavaJs = [
    '## 보유기술 [skills]',
    '| 보유 기술 | 숙련도 |',
    '| --- | --- |',
    '| Java | 하 |',
    '| JavaScript | 상 |',
    '| Java 개발 | 중 |',
    '| Linux 운영 | 상 |',
  ].join('\n')
  const javaOnly = evidence.extractCompareEvidence(mdJavaJs, { basis: 'MEMBER_SKILL', name: 'Java' })
  assert.deepEqual(plain(javaOnly.map(x => x.line)), [4])
  const linuxLoose = evidence.extractCompareEvidence(mdJavaJs, { basis: 'MEMBER_SKILL', name: 'Linux' })
  assert.deepEqual(plain(linuxLoose.map(x => x.line)), [7])
  const noJsLeak = evidence.extractCompareEvidence('## 보유기술 [skills]\n| 보유 기술 | 숙련도 |\n| --- | --- |\n| JavaScript | 상 |\n', { basis: 'MEMBER_SKILL', name: 'Java' })
  assert.deepEqual(plain(noJsLeak.map(x => x.line)), [])

  // 4) 표준 기준으로 연결선 판단 (#120-2): 보유기술 이름("Linux 운영")이 표준 이름("Linux")과 달라도 standardSkillId로 선을 잇는다
  server.route = ({ pathname, query, data }) => {
    if (pathname === '/api/v1/standard-entities' && query.type === 'MEMBER_SKILL') {
      return json(200, {
        items: [
          { standardId: 'MS003', name: 'Linux 운영', attributes: { category: '인프라', standardSkillId: 'S270' } },
          { standardId: 'MS004', name: 'JavaScript', attributes: { category: '프론트', standardSkillId: 'S003' } },
        ],
        page: 0, size: 100, totalElements: 2,
      })
    }
    if (pathname === '/api/v1/chat' && data.question === 'std_skill_link') {
      return json(200, {
        type: 'answer', status: 'OK',
        query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S270', 'S001'] } },
        resolved: [
          { text: 'Linux', field: 'skillIds', standardIds: ['S270'], status: 'linked', name: 'Linux' },
          { text: 'Java', field: 'skillIds', standardIds: ['S001'], status: 'linked', name: 'Java' },
        ],
        results: [
          { employeeId: 'V026', name: '김철수', careerYears: 10, memberSkillIds: ['MS003', 'MS004'], projects: [] },
        ],
        names: { S270: 'Linux', S001: 'Java', MS003: 'Linux 운영', MS004: 'JavaScript' },
      })
    }
    if (pathname === '/api/v1/chat' && data.question === 'followup_filters') {
      return json(200, {
        type: 'answer', status: 'OK',
        query: { intent: 'employee_search', branch: 'people', view: 'graph', filters: { skillIds: ['S001'], clientIds: ['C02'], minCareerYears: 5 } },
        resolved: [
          { text: '경력 5년 이상', field: 'minCareerYears', standardIds: [], status: 'linked', name: '경력 5년 이상' },
        ],
        results: [
          { employeeId: 'V010', name: '김이박', careerYears: 10, memberSkillIds: ['MS001'], projects: [{ projectId: 'P0010', name: 'SKT 코어', start: '2025-01', end: null, roleIds: ['R07'], skillIds: ['S001'], clientIds: ['C02'] }] },
        ],
        score: {
          conditions: [
            { key: 'c0', label: 'Java', kind: '기술', field: 'skillIds', ids: ['S001'] },
            { key: 'c1', label: 'SK텔레콤', kind: '고객사', field: 'clientIds', ids: ['C02'] },
            { key: 'c2', label: '경력 5년 이상', kind: '경력', field: 'minCareerYears', ids: [] },
          ],
          rows: [{ employeeId: 'V010', rank: 1, recommended: true, recommend: 0.9, scores: { c0: 0.9, c1: 0.8, c2: 1 } }],
          axes: ['c0', 'c1'],
        },
        names: { S001: 'Java', C02: 'SK텔레콤', MS001: 'Java' },
      })
    }
    if (pathname === '/api/v1/chat' && data.question === 'isolated_person') {
      return json(200, {
        type: 'answer', status: 'OK',
        query: { intent: 'employee_detail', branch: 'people', view: 'graph', expand: ['role'], filters: {}, target: { employeeName: 'V026' } },
        resolved: [{ text: 'V026', field: 'employeeName', standardIds: [], status: 'name', name: '김철수' }],
        results: [{ employeeId: 'V026', name: '김철수', careerYears: 10, memberSkillIds: [], projects: [] }],
        graph: { nodes: [], edges: [] },
        names: {},
      })
    }
  }

  const conv = chat.newConversation()
  const linkedRes = await chat.askChat('std_skill_link', [], conv)
  assert.ok(linkedRes.graph.edges.some(e => e.source === 'V026' && e.target === 'S270'))
  assert.ok(!linkedRes.graph.edges.some(e => e.source === 'V026' && e.target === 'S001'))
  assert.ok(linkedRes.reply.results[0].evidence[0].names.includes('Linux 운영'))

  // 5) 이어 묻기에서 앞 질문의 기술·고객사 조건을 태그와 관계 그래프 조건 노드에 모두 복원 (#120-7)
  const followUp = await chat.askChat('followup_filters', [], conv)
  assert.ok(followUp.reply.resolved.some(r => r.field === 'skillIds' && r.name === 'Java'))
  assert.ok(followUp.reply.resolved.some(r => r.field === 'clientIds' && r.name === 'SK텔레콤'))
  assert.ok(followUp.reply.resolved.some(r => r.field === 'minCareerYears' && r.name === '경력 5년 이상'))
  assert.ok(followUp.graph.nodes.some(n => n.id === 'S001' && n.role === 'condition'))
  assert.ok(followUp.graph.nodes.some(n => n.id === 'C02' && n.role === 'condition'))
  assert.ok(followUp.graph.edges.some(e => e.source === 'V010' && e.target === 'S001'))
  assert.ok(followUp.graph.edges.some(e => e.source === 'V010' && e.target === 'C02'))

  // 6) 검색 후 구성원 더블 클릭 등에서 결과에 펼칠 정보가 비어 구성원이 고립되면 구성원 관계 API로 보충
  const isolated = await chat.askChat('isolated_person', [], conv)
  assert.ok(isolated.graph.nodes.length > 1)
  assert.ok(isolated.graph.edges.some(e => e.source === 'V026'))
  assert.ok(isolated.graph.nodes.some(n => n.id === 'P0079' && n.role === 'expand'))
})

test('apiFetchAll starts only page zero first, then launches the remaining pages and preserves item order', { timeout: 2000 }, async () => {
  const { server, api } = await loggedIn()
  const path = '/api/v1/paged-fixture'
  const items = Array.from({ length: 305 }, (_, id) => id)
  const waiting = new Map()
  const firstStarted = Promise.withResolvers()
  const allStarted = Promise.withResolvers()
  server.route = ({ query }) => {
    const pending = Promise.withResolvers()
    waiting.set(query.page, () => pending.resolve(pageOf(items, query)))
    if (waiting.size === 1) firstStarted.resolve()
    if (waiting.size === 4) allStarted.resolve()
    assert.equal(query.kind, 'fixture')
    assert.equal(query.size, '100')
    return pending.promise
  }
  const result = api.apiFetchAll(path, { kind: 'fixture', page: 20, size: 1 })
  await firstStarted.promise
  assert.deepEqual([...waiting.keys()], ['0'])
  waiting.get('0')()
  await allStarted.promise
  assert.deepEqual([...waiting.keys()], ['0', '1', '2', '3'])
  for (const page of ['3', '2', '1']) waiting.get(page)()
  assert.deepEqual(plain(await result), items)
})

test('apiFetchAll handles empty, exact-size and server-capped pages', async () => {
  const { server, api } = await loggedIn()
  const path = '/api/v1/paged-fixture'
  for (const [itemCount, size, expectedPages] of [[0, 100, 1], [100, 100, 1], [200, 100, 2], [60, 25, 3]]) {
    const items = Array.from({ length: itemCount }, (_, id) => id)
    server.calls.length = 0
    server.route = ({ query }) => pageOf(items, { ...query, size })
    assert.deepEqual(plain(await api.apiFetchAll(path)), items)
    assert.equal(server.callsTo(path), expectedPages)
  }
})

test('apiFetchAll keeps fetching when later pages advertise more items', async () => {
  const { server, api } = await loggedIn()
  const path = '/api/v1/paged-fixture'
  for (const totals of [[150, 201, 201], [150, 201, 301, 301]]) {
    const items = Array.from({ length: totals.at(-1) }, (_, id) => id)
    server.calls.length = 0
    server.route = ({ query }) => pageOf(items.slice(0, totals[Number(query.page)]), query)

    const result = plain(await api.apiFetchAll(path))
    assert.equal(result.length, items.length)
    assert.deepEqual(result, items)
    assert.deepEqual(server.calls.filter(call => call.pathname === path).map(call => Number(call.query.page)),
      totals.map((_, page) => page))
  }
})

test('apiFetchAll does not request a newly discovered page under a different login', { timeout: 2000 }, async () => {
  const { server, api, auth } = await loggedIn()
  const path = '/api/v1/paged-fixture'
  const items = Array.from({ length: 201 }, (_, id) => id)
  const secondStarted = Promise.withResolvers()
  const releaseSecondPage = Promise.withResolvers()
  server.route = ({ pathname, query }) => {
    if (pathname !== path) return
    if (query.page === '0') return pageOf(items.slice(0, 150), query)
    if (query.page === '1') {
      secondStarted.resolve()
      return releaseSecondPage.promise.then(() => pageOf(items, query))
    }
    return pageOf(items, query)
  }

  const rejected = assert.rejects(api.apiFetchAll(path), { status: 401 })
  await secondStarted.promise
  await auth.login('other@sk.com', 'right')
  releaseSecondPage.resolve()
  await rejected
  assert.equal(server.callsTo(path), 2)
  await auth.getMe()
  assert.equal(server.calls.at(-1).headers.Authorization, 'Bearer access-2')
})

test('apiFetchAll reports the earliest failing page without waiting for later pages and stops at an empty page', { timeout: 5000 }, async () => {
  const { server, api } = await loggedIn()
  const path = '/api/v1/paged-fixture'
  const items = Array.from({ length: 305 }, (_, id) => id)
  const later = Promise.withResolvers()
  server.route = async ({ query }) => {
    if (query.page === '1') {
      await new Promise(resolve => setTimeout(resolve, 20))
      return problem(503, 'page one')
    }
    if (query.page === '2') return problem(500, 'page two')
    if (query.page === '3') return later.promise
    return pageOf(items, query)
  }
  try {
    await assert.rejects(api.apiFetchAll(path), { status: 503, message: 'page one' })
  } finally {
    later.resolve(problem(500, 'page three'))
  }
  server.route = ({ query }) => query.page === '1'
    ? json(200, { items: [], size: 100, page: 1, totalElements: items.length })
    : query.page === '2' ? problem(500, 'page two') : pageOf(items, query)
  assert.deepEqual(plain(await api.apiFetchAll(path)), items.slice(0, 100))
  server.calls.length = 0
  server.route = () => problem(403, 'first page')
  await assert.rejects(api.apiFetchAll(path), { status: 403, message: 'first page' })
  assert.equal(server.callsTo(path), 1)
})

test('graph and standards share in-flight lists, preserve caller failures, and retry or invalidate as needed', async () => {
  const { server, standards, graph, auth } = await loggedIn()
  const path = '/api/v1/standard-entities'
  const countDomains = () => server.calls.filter(call => call.pathname === path && call.query.type === 'DOMAIN').length
  let fail = true
  let name = 'fixture domain'
  server.route = ({ pathname, method, query }) => {
    if (pathname !== path) return null
    if (method === 'POST') return json(201, { standardId: 'D05', name: 'created domain' })
    if (query.type !== 'DOMAIN') return null
    return fail ? problem(503, 'fixture failure') : json(200, { items: [{ standardId: 'D05', name }], page: 0, size: 100, totalElements: 1 })
  }
  const screen = standards.getStandards('domain')
  const graphResult = graph.domainNames()
  await assert.rejects(screen, { status: 503 })
  assert.equal((await graphResult).size, 0)
  assert.equal(countDomains(), 1)
  fail = false
  assert.equal((await graph.domainNames()).get('D05'), name)
  await graph.loadGraph()
  assert.deepEqual(plain(await standards.getStandards('domain')), [['D05', name, '']])
  assert.equal(countDomains(), 2)
  await standards.createStandard('domain', ['created domain'])
  name = 'invalidated domain'
  assert.equal((await graph.domainNames()).get('D05'), name)
  assert.equal(countDomains(), 3)
  await auth.login('pm@sk.com', 'right')
  assert.equal((await graph.domainNames()).get('D05'), name)
  assert.equal(countDomains(), 4)
})

test('compare evidence uses same-job rows only when no named skillset matches, with original line numbers', () => {
  const { extractCompareEvidence } = app(fakeServer()).domain('evidence')
  const markdown = ['## 프로필', '| 총 경력 |', '| --- |', '| 10년 |',
    '## 직무 및 스킬셋 [jobs]', '| 직무 | 스킬셋 | 직무별 경력 |', '| --- | --- | --- |',
    '| Architect | Application Architect | 4년 |', '| Developer | Back-end | 6년 |'].join('\n')
  const fallback = extractCompareEvidence(markdown, { basis: 'SKILLSET', name: 'Software Architect', job: 'Architect' })
  assert.deepEqual(plain(fallback.map(item => [item.line, item.section])), [[8, '직무 및 스킬셋']])
  assert.equal(fallback[0].text, '직무: Architect · 스킬셋: Application Architect · 직무별 경력: 4년')
  const exact = extractCompareEvidence(markdown, { basis: 'SKILLSET', name: 'Back-end', job: 'Architect' })
  assert.deepEqual(plain(exact.map(item => item.line)), [9])
})

test('relation pagination continues past repeated neighbours when the cursor advances', async () => {
  const { server, graph } = await loggedIn()
  const node = id => ({ id: `EMPLOYEE:${id}`, type: 'EMPLOYEE', label: id })
  const edge = role => ({ source: 'PROJECT:P0079', target: 'EMPLOYEE:V026', type: role })
  const pages = {
    first: { nodes: [node('V026')], edges: [edge('PM')], nextCursor: 'c2' },
    c2: { nodes: [node('V026')], edges: [edge('PL')], nextCursor: 'c3' },
    c3: { nodes: [node('V174')], edges: [], nextCursor: null },
  }
  server.route = ({ pathname, query }) => pathname === '/api/v1/graph/nodes/PROJECT:P0079/neighbors'
    ? json(200, pages[query.cursor ?? 'first']) : null
  const result = await graph.loadRelations('P0079', 'proj', graph.RELATION_KINDS.proj[0], 20)
  assert.deepEqual(plain(result.nodes.map(node => node.id)), ['V026', 'V174'])
  assert.deepEqual(plain(result.edges.map(edge => edge.type)), ['PM', 'PL'])
  assert.equal(server.calls.filter(call => call.pathname.endsWith('/neighbors')).length, 3)
})
