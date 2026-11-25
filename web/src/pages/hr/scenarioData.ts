/* 발표 스크린샷용 시나리오: "현대차 커넥티드카 프로젝트 한 시니어 Java 개발자 추천해줘"
   ponytail: public/graph/profiles.js 의 J10 실제 값(경력 원문, 정규화 확신도, 보유 기술)을 옮겨 적은 고정 데이터. 매칭 점수만 임의값. 실제 추천 API 붙으면 삭제 */

export const SCENARIO_Q = '현대차 커넥티드카 프로젝트 한 시니어 Java 개발자 추천해줘'
export const isScenario = (q: string) => /커넥티드\s?카/.test(q) && /java|자바/i.test(q)

export const PROJECT = { name: '현대차 커넥티드카 서비스 플랫폼 구축', sub: 'J10 · 현대자동차(주) · 2021.09–2023.02' }
const TECHS = ['Java', 'Kafka', 'Kubernetes', 'AWS']
export const PEOPLE = [
  { id: 'P60', rank: 1, grade: 'Expert', job: 'Architecture', years: 15, java: '상', score: 94, raw: '커넥티드 카 플랫폼 구축', role: '아키텍트; 표준 프레임워크 설계', conf: .97, route: '자동 반영',
    client: ['현대차', .94] as const, techRaw: 'Java, kafka', used: ['Java', 'Kafka'], holds: ['Java', 'Kafka', 'Kubernetes', 'AWS'], perf: 'Kafka 기반 CI/CD 파이프라인 고도화 및 확산' },
  { id: 'P11', rank: 2, grade: 'Specialist', job: 'Architecture', years: 8.1, java: '중', score: 81, raw: '커넥티드 카 플랫폼 구축', role: 'AA', conf: .94, route: '자동 반영',
    client: ['현대차', .94] as const, techRaw: '쿠버네티스, aws, Kafka, java', used: ['Kubernetes', 'AWS', 'Kafka', 'Java'], holds: ['Java', 'Kafka', 'Kubernetes', 'AWS'], perf: 'Kafka 기반 화면 프레임워크 운영 이관 완료' },
  { id: 'P19', rank: 0, grade: 'Master', job: 'Cloud', years: 20.7, java: '없음', score: 0, raw: 'CCS 플랫폼', role: 'Infra 구축', conf: .86, route: '재검토',
    client: ['현대자동차(주)', .88] as const, techRaw: 'java / 쿠버네티스', used: ['Java', 'Kubernetes'], holds: ['Kubernetes', 'AWS'], perf: 'Kubernetes 기반 RAG 검색 서비스 고도화 및 확산' },
]
export const EXCLUDED = [
  'P19 · Master 20.7년: 이 프로젝트에서 Java를 썼지만 역할이 Infra 구축이고 보유 기술에 Java가 없어요. 프로젝트명 "CCS 플랫폼" 정규화도 재검토(0.86) 상태예요.',
  'P28 · P22: Java 사용 이력은 있지만 직무가 Solution Sales라 개발자 후보에서 뺐어요.',
]

/* 그래프(iframe)에 보낼 근거 줄기: col 0 프로젝트 → 1 경력 기록 → 2 기술 → 3 사람. tech 는 그래프의 기존 기술 노드를 이름으로 찾아 씀 */
const GREEN = '#16a34a', GRAY = '#a8aba6'
export const scenarioGraph = {
  nodes: [
    { id: 'J10', type: 'proj', label: '현대차 커넥티드카 플랫폼 구축', col: 0, row: 0, main: true },
    ...PEOPLE.map((p, i) => ({ id: `C-${p.id}`, type: 'career', label: `"${p.raw}" · Jev ${p.conf.toFixed(2)}`, col: 1, row: i - 1, color: p.route === '재검토' ? '#d97706' : undefined })),
    ...TECHS.map((t, i) => ({ id: t, type: 'tech', label: t, col: 2, row: (i - 1.5) * .8 })),
    ...PEOPLE.map((p, i) => ({ id: p.id, type: 'person', label: `${p.rank ? `추천 ${p.rank}` : '제외'} · ${p.id} ${p.grade}`, col: 3, row: i - 1, color: p.rank ? undefined : GRAY })),
  ],
  links: PEOPLE.flatMap(p => {
    const c = p.rank ? GREEN : GRAY, dash = !p.rank
    return [
      { s: 'J10', t: `C-${p.id}`, color: c, dash, w: p.rank ? 2.5 : 1.2 },
      ...p.used.map(t => ({ s: `C-${p.id}`, t, color: t === 'Java' && p.rank ? GREEN : GRAY, dash, w: t === 'Java' && p.rank ? 2.5 : 1 })),
      ...p.holds.map(t => ({ s: t, t: p.id, color: t === 'Java' ? GREEN : GRAY, dash, w: t === 'Java' ? 2.5 : 1 })),
    ]
  }),
}
