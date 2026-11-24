import type { ReviewDetail, ReviewHistory, ReviewItem } from '../types'

export type ReviewDecision = 'link' | 'register' | 'exclude'
export interface ReviewInput {
  decision: ReviewDecision
  standardId: string | null
  note: string
  actor: string
}

/** Older rejected entries represented a changed standard, not exclusion. */
export function normalizeReview<T extends ReviewItem>(item: T): T {
  const copy = structuredClone(item)
  if (copy.status === 'rejected') copy.status = copy.correctedStandardId ? 'modified' : 'excluded'
  if ('history' in copy) {
    (copy as T & { history: ReviewHistory[] }).history = (copy as unknown as ReviewDetail).history.map(entry => ({
      ...entry,
      action: entry.action === 'rejected' ? (entry.toStandardId ? 'modified' : 'excluded') : entry.action,
    }))
  }
  return copy
}

export function reviewAction(item: ReviewItem, input: ReviewInput): ReviewHistory['action'] {
  if (!['link', 'register', 'exclude'].includes(input.decision)) throw new Error('잘못된 판정입니다.')
  if (!input.actor.trim()) throw new Error('검토자가 필요합니다.')
  if (input.decision === 'exclude') {
    if (input.standardId) throw new Error('제외 판정에는 표준을 연결할 수 없습니다.')
    if (!input.note.trim()) throw new Error('엔티티로 만들지 않는 사유를 입력해 주세요.')
    return 'excluded'
  }
  if (!input.standardId) throw new Error('연결할 표준을 선택해 주세요.')
  if (input.decision === 'register') return 'registered'
  const previous = item.status === 'excluded' ? null : item.correctedStandardId ?? item.standardId
  const changed = input.standardId !== previous
  if (changed && !input.note.trim()) throw new Error('표준을 수정하는 사유를 입력해 주세요.')
  return changed ? 'modified' : 'approved'
}

export const REVIEW_STATUS: Record<ReviewItem['status'], string> = {
  pending: '검토 대기', approved: '연결 완료', modified: '수정 연결', excluded: '만들지 않음', rejected: '이전 판정',
}
export const REVIEW_ACTION: Record<ReviewHistory['action'], string> = {
  created: '검토 생성', approved: '연결', modified: '연결 · 표준 수정', registered: '신규 등록', excluded: '만들지 않음', rejected: '이전 판정',
}
