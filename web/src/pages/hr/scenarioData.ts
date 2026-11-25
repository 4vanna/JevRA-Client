import type { CareerEntries } from '../../config/careerFields'

/* 발표 스크린샷용 시나리오: "현대차 커넥티드카 프로젝트 한 시니어 Java 개발자 추천해줘"
   ponytail: public/graph/profiles.js 의 실제 값(경력 원문, 정규화 확신도, 보유 기술, 이력)을 옮겨 적은 고정 데이터.
   이름은 예시, 적합도는 임의값. 실제 추천 API 붙으면 응답으로 교체 */

export const SCENARIO_Q = '현대차 커넥티드카 프로젝트 한 시니어 Java 개발자 추천해줘'
export const isScenario = (q: string) => /커넥티드\s?카/.test(q) && /java|자바/i.test(q)

export const PROJECT = { id: 'J10', name: '현대차 커넥티드카 서비스 플랫폼 구축', client: '현대자동차(주)', domain: '제조 대외', period: '2021.09–2023.02' }
export const TECHS = ['Java', 'Kafka', 'Kubernetes', 'AWS']

type Tech = [name: string, level: '상' | '중' | '하']
type Project = { name: string; client: string; domain: string; role: string; start: string; end: string; techs: string; perf: string; cov?: string }
type Person = {
  id: string; name: string; rank: number; score: number; grade: string; job: string; skillset: string; level: number
  years: number; tenure: number; jobCareer: string; grantDate: string
  raw: string; role: string; conf: number; route: string; client: [raw: string, conf: number]; techRaw: string; used: string[]
  techs: Tech[]; core: string; desc: string; projects: Project[]
  teams: [team: string, start: string, end: string, work: string][]
  acts: [name: string, kind: string, date: string][]; awards: [name: string, by: string, date: string][]
  judge: Judgment[] // 이 사람 경력 기록의 Jev 판정 (추천 근거)
  std: [kind: string, id: string, name: string][] // 표준 사전·규칙으로 매핑된 항목 (standard.yml 표준 ID, Jev 판정 아님)
}
/* Jev 판정 1건 = Choice 질문 1개: "원문은 표준 목록의 어느 것과 같은가". 고른 표준(std)과 확신도(conf → 처리 경로)만 둠
   (후보별 확률 분포는 정규화 검토 화면 몫) */
export type Judgment = { kind: string; raw: string; std: string; conf: number; route: string }

const P10: Project = { name: '커넥티드 카 플랫폼 구축', client: '현대차', domain: '제조 대외', role: '', start: '2021-09-01', end: '2023-02-28', techs: '', perf: '' }
export const PEOPLE: Person[] = [
  { id: 'P60', name: '김도윤', rank: 1, score: 94, grade: 'Expert', job: 'Architecture', skillset: 'Application Architecting', level: 2,
    years: 15, tenure: 10.8, jobCareer: '12년 0개월', grantDate: '2025-07-20',
    raw: '커넥티드 카 플랫폼 구축', role: '아키텍트; 표준 프레임워크 설계', conf: .97, route: '자동 반영', client: ['현대차', .94], techRaw: 'Java, kafka', used: ['Java', 'Kafka'],
    techs: [['Java', '상'], ['Kafka', '중'], ['AWS', '중'], ['Spring Boot', '하'], ['Kubernetes', '하']],
    core: 'Architecture 분야 15.0년 경력을 바탕으로 Application Architecting 및 Spring Boot, Kafka, AWS 기반 시스템 설계·구축 역량을 보유하고 있습니다.',
    desc: 'Application Architecting 관련 개발/설계/리딩 역량. 대형 차세대 사업에서 Application Architecting 경험을 보유.',
    projects: [
      { ...P10, role: '아키텍트; 표준 프레임워크 설계', techs: 'Java, Kafka', perf: 'Kafka 기반 CI/CD 파이프라인 고도화 및 확산' },
      { name: '신한 마이데이터', client: '(주)신한은행', domain: '제1금융 / Global', role: 'TA, AA', start: '2022-06-01', end: '2023-05-31', techs: 'AWS', perf: 'Kafka 기반 데이터 파이프라인 설계·구축' },
    ],
    teams: [['통신DT팀', '2021-09-01', '2023-02-28', '현대차 커넥티드카 서비스 플랫폼 구축 — 아키텍트'], ['Data Engineering2팀', '2022-06-01', '2023-05-31', '신한은행 마이데이터 플랫폼 구축 — TA, AA']],
    acts: [], awards: [['우수 PJT 포상', '부문장', '2023-01-09'], ['부문장 Recognition', '부문장', '2019-02-05']],
    judge: [
      { kind: '프로젝트', raw: '커넥티드 카 플랫폼 구축', std: `J10 ${PROJECT.name}`, conf: .97, route: '자동 반영' },
      { kind: '고객사', raw: '현대차', std: '현대자동차(주)', conf: .94, route: '자동 반영' },
    ],
    std: [['도메인', 'D05', '제조 대외'], ['기술', 'S001', 'Java'], ['기술', '', 'Kafka'], ['직무등급', 'G4', 'Expert']] },
  { id: 'P11', name: '이서준', rank: 2, score: 81, grade: 'Specialist', job: 'Architecture', skillset: 'Application Architecting', level: 1,
    years: 8.1, tenure: 6.3, jobCareer: '6년 5개월', grantDate: '2025-09-17',
    raw: '커넥티드 카 플랫폼 구축', role: 'AA', conf: .94, route: '자동 반영', client: ['현대차', .94], techRaw: '쿠버네티스, aws, Kafka, java', used: ['Kubernetes', 'AWS', 'Kafka', 'Java'],
    techs: [['Kubernetes', '상'], ['AWS', '상'], ['Java', '중'], ['Kafka', '중'], ['Spring Boot', '하']],
    core: 'Architecture 분야 8.1년 경력을 바탕으로 Application Architecting 및 Kafka, Java, Kubernetes 기반 시스템 설계·구축 역량을 보유하고 있습니다.',
    desc: 'Application Architecting 관련 개발/설계/리딩 역량. 대형 차세대 사업에서 Application Architecting 경험을 보유.',
    projects: [
      { ...P10, role: 'AA', techs: 'Kubernetes, AWS, Kafka, Java', perf: 'Kafka 기반 화면 프레임워크 운영 이관 완료', cov: '2개 이상 시스템간' },
      { name: '신한은행 MyData 플랫폼', client: '(주)신한은행', domain: '제1금융', role: 'AA', start: '2022-06-01', end: '2023-05-31', techs: 'Java', perf: 'Java 기반 API 서버 구현 및 안정화' },
    ],
    teams: [['금융사업1팀', '2022-06-01', '2023-05-31', '신한은행 마이데이터 플랫폼 구축 — AA']],
    acts: [], awards: [['CEO 표창', 'SK㈜ C&C CEO', '2025-09-20']],
    judge: [
      { kind: '프로젝트', raw: '커넥티드 카 플랫폼 구축', std: `J10 ${PROJECT.name}`, conf: .94, route: '자동 반영' },
      { kind: '고객사', raw: '현대차', std: '현대자동차(주)', conf: .94, route: '자동 반영' },
    ],
    std: [['도메인', 'D05', '제조 대외'], ['역할', 'R06', 'AA'], ['기술', 'S001', 'Java'], ['기술', 'S285', 'Kubernetes'], ['직무등급', 'G3', 'Specialist']] },
  { id: 'P19', name: '박지훈', rank: 0, score: 0, grade: 'Master', job: 'Cloud', skillset: 'Cloud Native Development', level: 3,
    years: 20.7, tenure: 16.8, jobCareer: '16년 10개월', grantDate: '2025-11-08',
    raw: 'CCS 플랫폼', role: 'Infra 구축', conf: .86, route: '재검토', client: ['현대자동차(주)', .88], techRaw: 'java / 쿠버네티스', used: ['Java', 'Kubernetes'],
    techs: [['AWS', '상'], ['Kubernetes', '상'], ['Terraform', '중'], ['Azure', '하']],
    core: 'Cloud 분야 20.7년 경력을 바탕으로 Cloud Native Development 및 AWS, Kubernetes, Azure 기반 시스템 설계·구축 역량을 보유하고 있습니다.',
    desc: 'Cloud Native Development 관련 개발/설계/리딩 역량. 다수 프로젝트에서 Cloud Native Development 경험을 보유.',
    projects: [
      { ...P10, name: 'CCS 플랫폼', client: '현대자동차(주)', role: 'Infra 구축', techs: 'Java, Kubernetes', perf: 'Kubernetes 기반 RAG 검색 서비스 고도화 및 확산', cov: '2개 이상 시스템간' },
      { name: 'OSS Cloud Migration', client: '에스케이텔레콤(주)', domain: '통신', role: 'TA', start: '2023-05-01', end: '2024-04-30', techs: 'Terraform, Linux, Kubernetes, Docker', perf: 'Kubernetes 기반 API 서버 운영 이관 완료' },
    ],
    teams: [['Cloud Native팀', '2023-05-01', '2024-04-30', '사내 OSS 클라우드 전환 — TA'], ['AI Platform팀', '2021-09-01', '2023-02-28', '현대차 커넥티드카 서비스 플랫폼 구축 — Infra 구축']],
    acts: [['사내 기술 심사', '사내 전문가 활동 · 심사활동', '2025-04-08']], awards: [['우수 PJT 포상', '부문장', '2022-02-16']],
    judge: [
      { kind: '프로젝트', raw: 'CCS 플랫폼', std: `J10 ${PROJECT.name}`, conf: .86, route: '재검토' },
      { kind: '고객사', raw: '현대자동차(주)', std: '현대자동차(주)', conf: .88, route: '재검토' },
    ],
    std: [['도메인', 'D05', '제조 대외'], ['기술', 'S285', 'Kubernetes'], ['직무등급', 'G5', 'Master']] },
]
export const holds = (p: Person) => p.techs.map(([t]) => t).filter(t => TECHS.includes(t))
export const EXCLUDED = [
  'P19 박지훈 · Master 20.7년 — Java 사용 O · 보유 X · 역할 Infra 구축 · 프로젝트명 "CCS 플랫폼" 재검토(0.86)',
  'P28 최민서 · P22 정하은 — Java 사용 O · 직무 Solution Sales (개발 직무 조건 불일치)',
]

/* 경력 입력 페이지와 같은 구조(CareerEntries = template.md 섹션)로 저장된 이력. 추천 카드의 펼친 이력이 이 데이터를 그림 */
export function careerOf(p: Person): CareerEntries {
  const rows = (list: Record<string, string>[]) => list.map((values, i) => ({ id: `${p.id}-${i}`, values }))
  return {
    jobs: rows([{ 직무: p.job, 직무등급: p.grade, 스킬셋: p.skillset, '스킬셋 수준': `Lv.${p.level}`, '직무별 경력': p.jobCareer, '스킬셋 부여일': p.grantDate, 설명: p.desc }]),
    competencies: rows([{ 핵심역량: p.core }]),
    projects: rows(p.projects.map(x => ({ 프로젝트명: x.name, 고객사: x.client, 도메인: x.domain, '수행 역할': x.role, 시작일: x.start, 종료일: x.end, '프로젝트 사용 기술': x.techs, '고객 커버 범위': x.cov ?? '', '주요성과 및 수행 내용': x.perf }))),
    skills: rows(p.techs.map(([t, l]) => ({ '보유 기술': t, 숙련도: l }))),
    assignments: rows(p.teams.map(([t, s, e, w]) => ({ '팀 이름': t, 시작일: s, 종료일: e, '수행 업무 및 조직 맥락': w }))),
    activities: rows(p.acts.map(([n, k, d]) => ({ 활동명: n, '구분 · 유형': k, '활동 기간': d }))),
    awards: rows(p.awards.map(([n, b, d]) => ({ 포상명: n, '수여 주체': b, 수상일: d }))),
  }
}

/* 그래프(iframe)에 보낼 근거 줄기: col 0 프로젝트 → 1 경력 기록 → 2 기술 → 3 사람. tech 는 그래프의 기존 기술 노드를 이름으로 찾아 씀
   badge: 노드 오른쪽 위 배지 (사람 = 추천 순위, 경력 기록 = Jev 확신도 — 처리 경로를 가르는 값) */
const GREEN = '#16a34a', GRAY = '#a8aba6', AMBER = '#d97706', YELLOW = '#facc15'  // 강조 근거 선·추천 순위 배지 (배지 글자는 어두운색)
export const scenarioGraph = {
  nodes: [
    { id: 'J10', type: 'proj', label: '현대차 커넥티드카 플랫폼 구축', col: 0, row: 0, main: true, tip: `${PROJECT.client} · ${PROJECT.period}` },
    ...PEOPLE.map((p, i) => ({ id: `C-${p.id}`, type: 'career', label: `"${p.raw}"`, col: 1, row: i - 1, color: p.route === '재검토' ? AMBER : undefined,
      badge: p.conf.toFixed(2), bc: p.route === '자동 반영' ? GREEN : AMBER, tip: `${p.name} 경력 기록 · Jev 확신도 ${p.conf.toFixed(2)} ${p.route}` })),
    ...TECHS.map((t, i) => ({ id: t, type: 'tech', label: t, col: 2, row: (i - 1.5) * .8 })),
    ...PEOPLE.map((p, i) => ({ id: p.id, type: 'person', label: `${p.name} · ${p.grade}`, col: 3, row: i - 1, color: p.rank ? undefined : GRAY,
      badge: p.rank ? String(p.rank) : '×', bc: p.rank ? YELLOW : GRAY, bt: p.rank ? '#3d3300' : undefined, tip: `${p.id} · ${p.job} · ${p.years}년 · ${p.rank ? `적합도 ${p.score}` : '제외'}` })),
  ],
  links: PEOPLE.flatMap(p => {
    const c = p.rank ? YELLOW : GRAY, dash = !p.rank
    return [
      { s: 'J10', t: `C-${p.id}`, color: c, dash, w: p.rank ? 2.5 : 1.2, p: p.id },
      ...p.used.map(t => ({ s: `C-${p.id}`, t, color: t === 'Java' && p.rank ? YELLOW : GRAY, dash, w: t === 'Java' && p.rank ? 2.5 : 1, p: p.id })),
      ...holds(p).map(t => ({ s: t, t: p.id, color: t === 'Java' ? YELLOW : GRAY, dash, w: t === 'Java' ? 2.5 : 1, p: p.id })),
    ]
  }),
}

// Jev 답변 형식: 제목 + 행 목록 블록
export type Block = { h: string; rows: string[] }

// 질의 해석: [조건, 질의 원문, 표준 항목, 확신도 또는 판정 방식]
export const QUERY = [
  ['프로젝트', '"현대차 커넥티드카 프로젝트"', `J10 ${PROJECT.name}`, '확신도 0.95'],
  ['기술', '"Java"', 'S001 Java', '표준명 일치'],
  ['등급', '"시니어"', 'G3 Specialist 이상', '규칙'],
  ['직무', '"개발자"', '개발·아키텍처 직무', '규칙'],
]
export const FUNNEL = ['J10 참여 이력 8명', 'Java 사용 기록 5명', '개발 직무 · Specialist 이상 2명']
export const RULE = '처리 기준: Jev 확신도 0.90 이상 자동 반영 · 0.80–0.90 재검토 · 0.80 미만 HR 확인'

// 그래프에서 노드를 누르면: 사람·경력 기록 → 해당 추천 카드 선택, 기술·프로젝트 → 근거 블록
export const personOf = (id: string) => PEOPLE.find(p => id === p.id || id === `C-${p.id}`)?.id
export function nodeBlocks(id: string): Block[] | null {
  if (id === 'J10') return [{ h: `프로젝트 · J10 ${PROJECT.name}`, rows: [`${PROJECT.client} · ${PROJECT.domain} · ${PROJECT.period}`, `참여 기록 기반 후보 ${PEOPLE.length}명 근거 경로 표시`, '사람·경력 기록 노드 선택 시 해당 경로만 강조'] }]
  if (!TECHS.includes(id)) return null
  return [{ h: `기술 · ${id} 근거 경로`, rows: PEOPLE.map(p => {
    const level = p.techs.find(([t]) => t === id)?.[1]
    return `${p.name}(${p.id}) ${p.rank ? `추천 ${p.rank}` : '제외'} — 프로젝트 사용 ${p.used.includes(id) ? 'O' : 'X'} · 보유 ${level ? `O (${level})` : 'X'}`
  }) }]
}
