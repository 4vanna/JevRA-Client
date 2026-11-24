import type { UserRow } from '../domain/users'
import './resetLegacySamples'
import type {
  FileItem, GraphData, MemberResult, ReviewDetail, ReviewItem,
} from '../types'
// 기존 AI 샘플은 삭제했다. 새 계약과 샘플이 확정될 때까지 빈 상태를 제공한다.
export const mockFiles: FileItem[] = []
export const mockReviewItems: ReviewItem[] = []
export const mockReviewDetails: Record<string, ReviewDetail> = {}
export const mockGraph: GraphData = { nodes: [], edges: [] }

export function loadMember(_memberId: string): Promise<MemberResult | null> {
  void _memberId
  return Promise.resolve(null)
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
  if (!mockReviewDetails[id] || !mockReviewItems.some(item => item.id === id)) throw new Error('Missing review')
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

// 샘플 구성원은 새 데이터 계약 확정 후 별도로 생성한다.
export type { UserRow } from '../domain/users'
export const mockUsers: UserRow[] = []
