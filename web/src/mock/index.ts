import type {
  FileItem, GraphData, ListResponse, MemberResult, ReviewDetail, ReviewItem,
} from '../types'
import files from './sample/files.json'
import reviews from './sample/reviews.json'
import reviewDetails from './sample/review-details.json'
import graph from './sample/graph.json'

// BE 연동 전 샘플 데이터. 내용과 필드 설명은 ./sample/README.md
export const mockFiles = (files as ListResponse<FileItem>).items
export const mockReviewItems = (reviews as ListResponse<ReviewItem>).items
export const mockReviewDetails = reviewDetails as Record<string, ReviewDetail>
export const mockGraph = graph as GraphData

// 1인 결과는 파일이 커서 필요할 때만 읽는다
const memberLoaders = import.meta.glob<MemberResult>('./sample/members/*.json', { import: 'default' })

export function loadMember(memberId: string): Promise<MemberResult | null> {
  const load = memberLoaders[`./sample/members/${memberId}.json`]
  return load ? load() : Promise.resolve(null)
}

/**
 * HR 검토 저장. 1순위 후보 그대로면 approved, 다른 후보를 고르면 rejected + correctedStandardId.
 * 목업 검토 이력은 로컬에 저장하며, 서버 연동 시 PATCH /api/reviews/:id로 교체한다.
 */
const reviewKey = 'jevra.hr.reviews'
type ReviewChange = { id: string; standardId: string; note: string; at: string }

function readReviewChanges(): ReviewChange[] {
  const data: unknown = JSON.parse(localStorage.getItem(reviewKey) ?? '[]')
  return Array.isArray(data) ? data.filter(row => row && typeof row.id === 'string'
    && typeof row.standardId === 'string' && typeof row.note === 'string' && typeof row.at === 'string') : []
}

try {
  for (const change of readReviewChanges()) applyReview(change.id, change.standardId, change.note, change.at)
} catch {
  // Keep sample reviews readable if browser storage is unavailable.
}

export function saveReview(id: string, standardId: string, note: string) {
  const at = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const previous = readReviewChanges()
  localStorage.setItem(reviewKey, JSON.stringify([...previous, { id, standardId, note, at }]))
  applyReview(id, standardId, note, at)
}

function applyReview(id: string, standardId: string, note: string, at: string) {
  const detail = mockReviewDetails[id]
  const item = mockReviewItems.find(r => r.id === id)
  if (!detail || !item) return
  const changed = standardId !== detail.standardId
  for (const r of [item, detail]) {
    r.status = changed ? 'rejected' : 'approved'
    r.correctedStandardId = changed ? standardId : null
    r.reviewedAt = at
  }
  detail.history.push({
    action: changed ? 'rejected' : 'approved', actor: 'hr', at,
    fromStandardId: detail.standardId, toStandardId: standardId, note,
  })
}

// HR 대시보드 사용자 목록 (가상 인물). 앞 8명은 샘플 프로필 V### 과 연결 (팀: 현재 발령 팀, 직무: 프로필 첫 번째 직무)
export interface UserRow { id: string; name: string; team: string; job: string; title: string; pm: boolean }

export const mockUsers: UserRow[] = [
  ['V015', '이도현', '공공서비스3팀', 'Domain Expert', '팀원', false],
  ['V023', '박서연', '서비스사업1팀', 'Biz. Supporting', '팀장', true],
  ['V062', '정하윤', 'Offering기획팀', 'Software Development', '팀원', false],
  ['V087', '김민재', 'Tech Center3팀', 'Biz. Supporting', '팀원', false],
  ['V094', '최수빈', '공공서비스1팀', 'Cloud/Infra Engineering', '팀장', true],
  ['V107', '윤지호', '서비스서비스2팀', 'Domain Expert', '팀원', false],
  ['V139', '한유진', '통신서비스2팀', 'Architect', '팀원', false],
  ['V195', '강현우', 'Test Center팀', 'Software Development', '팀원', false],
  ['U009', '오지민', 'AI개발팀', 'ML 엔지니어', '팀원', false],
  ['U010', '송다은', '보안팀', '보안 엔지니어', '팀원', false],
  ['U011', '문서준', '클라우드팀', '클라우드 아키텍트', '팀장', true],
  ['U012', '배하린', '기획팀', '서비스 기획자', '팀원', false],
  ['U013', '임태윤', '플랫폼팀', '백엔드 개발자', '팀원', false],
  ['U014', '조은서', '디자인팀', 'UX 디자이너', '팀장', false],
  ['U015', '신우진', '서비스개발팀', 'QA 엔지니어', '팀원', false],
  ['U016', '류채원', '데이터팀', '데이터 분석가', '팀원', false],
  ['U017', '홍준혁', '보안팀', '보안 컨설턴트', '팀원', false],
  ['U018', '권나연', '기획팀', 'PM', '팀장', true],
  ['U019', '황시우', 'AI개발팀', '데이터 사이언티스트', '팀원', false],
  ['U020', '안소율', '디자인팀', 'UI 디자이너', '팀원', false],
].map(([id, name, team, job, title, pm]) => ({ id, name, team, job, title, pm }) as UserRow)
