import type { CareerEntries } from '../config/careerFields'
import type { Submission } from '../domain/career'
import { submissionMarkdown } from '../domain/careerTemplate'

// 팀장 제출 검토(Figma 08-1·08-3)를 목업으로 확인하는 샘플. 처음 한 번만 넣고, 이후 입력은 그대로 둔다.
const marker = 'jevra.mock.review-samples.2026-12-01'
const storageKey = (userId: string) => `jevra.career.direct.${userId}`

const row = (id: string, values: Record<string, string>) => ({ id, values })
const job = (id: string, skillset: string, level: string, grantedAt: string, grade = 'Pro') =>
  row(id, { 직무: 'Software Development', 직무등급: grade, 스킬셋: skillset, '스킬셋 수준': level, '스킬셋 부여일': grantedAt })
const project = (id: string, name: string, company: string, domain: string, role: string, start: string, end: string, skills: string, scope: string, result: string) =>
  row(id, { 프로젝트명: name, 고객사: company, 도메인: domain, '수행 역할': role, 시작일: start, 종료일: end, '프로젝트 사용 기술': skills, '고객 커버 범위': scope, '주요성과 및 수행 내용': result })

/** employee: 승인된 경력이 있고, 레벨 변경·프로젝트 추가를 제출한 상태 (08-1) */
const approved: CareerEntries = {
  profile: [row('pf', { '전체 경력': '6년', 근속연수: '4년' })],
  jobs: [job('j1', 'Backend Development', 'Lv.2', '2023-03-01'), job('j2', 'Data Engineering', 'Lv.2', '2024-01-01')],
  assignments: [
    row('a1', { '팀 이름': '플랫폼팀', 시작일: '2022-03-01', 종료일: '현재', '수행 업무 및 조직 맥락': '계정계 API 개발·운영, 결제 연동 담당' }),
    row('a2', { '팀 이름': '서비스개발팀', 시작일: '2021-01-04', 종료일: '2022-02-28', '수행 업무 및 조직 맥락': '주문 시스템 유지보수와 배포 자동화' }),
  ],
  projects: [
    project('p1', '새봄은행 차세대 계정계 구축', '새봄은행', '제1금융', '백엔드 개발', '2024-03-01', '2024-12-31', 'Java, Spring', '계정계 이체·조회 API', '이체 API 평균 응답 시간 40% 단축'),
    project('p2', '한빛카드 데이터 플랫폼 고도화', '한빛카드', '카드', '데이터 엔지니어', '2025-01-02', '2027-03-31', 'Python, Spark', '승인 데이터 적재', '일 배치 처리 시간 2시간 → 35분'),
  ],
  competencies: [row('c1', { 핵심역량: '금융권 계정계 API 설계·성능 개선 경험, 대용량 배치 운영' })],
  skills: [row('s1', { '보유 기술': 'Java', 숙련도: '상' }), row('s2', { '보유 기술': 'Spring', 숙련도: '상' }), row('s3', { '보유 기술': 'Python', 숙련도: '중' })],
  certificates: [row('ce1', { 자격증명: '정보처리기사', 발급기관: '한국산업인력공단', 구분: '국가기술', 취득일: '2019-08-23' })],
  activities: [row('ac1', { 활동명: '사내 기술 세미나', '구분 · 유형': '발표', '활동 기간': '2024-05', '활동 설명': '계정계 API 성능 개선 사례 공유' })],
}
const submitted: CareerEntries = {
  ...approved,
  jobs: [job('j3', 'Backend Development', 'Lv.3', '2025-11-20'), job('j2', 'Data Engineering', 'Lv.2', '2024-01-01')],
  projects: [...approved.projects!, project('p3', '차세대 구축', '한빛은행', '제1금융', '백엔드 개발', '2024-04-01', '2024-09-30', 'Spring, Java', '계정계 API', '계정계 API 응답 개선 및 테스트 자동화')],
}

/** pm: 승인된 경력 없이 처음 제출한 상태 (08-3) */
const first: CareerEntries = {
  profile: [row('pf', { '전체 경력': '4년', 근속연수: '3년' })],
  jobs: [job('j1', 'Data Engineering', 'Lv.2', '2024-02-01', 'Associate')],
  assignments: [row('a1', { '팀 이름': '데이터팀', 시작일: '2023-03-02', 종료일: '현재', '수행 업무 및 조직 맥락': '고객 데이터 적재와 사내 데이터 플랫폼 운영' })],
  projects: [
    project('p1', '데이터 플랫폼 운영', '사내', '통신', '데이터 엔지니어링', '2025-01-01', '2025-10-31', 'Python, SQL', '데이터 적재·운영', '파이프라인 운영 및 적재 안정화'),
    project('p2', '고객 데이터 마트 구축', '한빛텔레콤', '통신', '데이터 엔지니어링', '2023-06-01', '2024-12-31', 'Airflow, SQL', '고객·요금 데이터 마트', '마트 조회 속도 3배 개선'),
  ],
  competencies: [row('c1', { 핵심역량: '데이터 파이프라인 설계·운영, SQL 성능 튜닝' })],
  skills: [row('s1', { '보유 기술': 'Python', 숙련도: '상' }), row('s2', { '보유 기술': 'SQL', 숙련도: '상' }), row('s3', { '보유 기술': 'Airflow', 숙련도: '중' })],
  certificates: [row('ce1', { 자격증명: 'SQLD', 발급기관: '한국데이터산업진흥원', 구분: '국가공인', 취득일: '2022-12-16' })],
}

const pending = (id: string, entries: CareerEntries, createdAt: string): Submission =>
  ({ id, kind: 'direct', createdAt, status: 'pending', template: true, entries, markdown: submissionMarkdown(entries) })

export function seedReviewSamples() {
  try {
    if (localStorage.getItem(marker) === 'done') return
    const applied: Submission = {
      ...pending('sample-approved', approved, '2025-11-01T09:00:00.000Z'), status: 'approved', normalized: approved,
      levelReason: '샘플 승인', approvedAt: '2025-11-03T09:00:00.000Z',
      processing: { stages: { normalize: 'done', hrReview: 'skipped', store: 'done', graph: 'done' }, retries: 0 },
    }
    localStorage.setItem(storageKey('employee'), JSON.stringify({ version: 1, entries: submitted, registered: approved,
      submissions: [pending('sample-change', submitted, '2025-11-20T09:00:00.000Z'), applied] }))
    localStorage.setItem(storageKey('pm'), JSON.stringify({ version: 1, entries: first, registered: {},
      submissions: [pending('sample-first', first, '2025-11-21T09:00:00.000Z')] }))
    localStorage.setItem(marker, 'done')
  } catch {
    // 저장소를 쓸 수 없으면 빈 목록으로 실행한다.
  }
}
