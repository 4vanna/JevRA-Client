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

// 샘플 구성원은 새 데이터 계약 확정 후 별도로 생성한다.
export type { UserRow } from '../domain/users'
export const mockUsers: UserRow[] = []
