import { mockReviewDetails, mockReviewItems } from './index'
import { readRows } from './standards'
import { normalizeReview, reviewAction, type ReviewInput } from '../domain/reviews'
import type { ReviewHistory } from '../types'

const key = 'jevra.hr.reviews'
type Change = { id: string; entry: ReviewHistory }
type LegacyChange = { id: string; standardId: string; note: string; at: string }

function changes(): (Change | LegacyChange)[] {
  const data: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
  if (!Array.isArray(data)) throw new Error('판정 이력 저장 형식을 확인해 주세요.')
  return data
}

function apply({ id, entry }: Change) {
  const detail = mockReviewDetails[id]
  const item = mockReviewItems.find(row => row.id === id)
  if (!detail || !item) return
  if (detail.history.some(row => entry.id ? row.id === entry.id : row.at === entry.at && row.toStandardId === entry.toStandardId)) return
  for (const row of [item, detail]) {
    row.status = entry.action === 'excluded' ? 'excluded' : entry.action === 'modified' ? 'modified' : 'approved'
    row.correctedStandardId = entry.toStandardId
    row.reviewedAt = entry.at
  }
  detail.history.push(structuredClone(entry))
}

export function restoreReviews() {
  for (const item of mockReviewItems) Object.assign(item, normalizeReview(item))
  for (const detail of Object.values(mockReviewDetails)) Object.assign(detail, normalizeReview(detail))
  for (const change of changes()) {
    if ('entry' in change) apply(change)
    else {
      const detail = mockReviewDetails[change.id]
      if (!detail) continue
      apply({ id: change.id, entry: {
        action: change.standardId === detail.standardId ? 'approved' : 'modified',
        actor: 'hr', at: change.at, fromStandardId: detail.standardId,
        toStandardId: change.standardId, note: change.note,
      } })
    }
  }
}

export function saveReview(id: string, input: ReviewInput) {
  restoreReviews()
  const detail = mockReviewDetails[id]
  if (!detail || !mockReviewItems.some(row => row.id === id)) throw new Error('Missing review')
  const action = reviewAction(detail, input)
  const standards = readRows(detail.entityType)
  const target = input.standardId && (standards.find(row => row[0] === input.standardId)
    ?? detail.candidates.find(row => row.standardId === input.standardId))
  if (input.decision !== 'exclude' && !target) throw new Error('연결할 표준을 찾을 수 없습니다.')
  if (input.decision === 'register' && !standards.some(row => row[0] === input.standardId)) throw new Error('등록된 표준을 찾을 수 없습니다.')
  const from = detail.status === 'excluded' ? null : detail.correctedStandardId ?? detail.standardId
  const name = (standardId: string | null) => standards.find(row => row[0] === standardId)?.[1]
    ?? detail.candidates.find(row => row.standardId === standardId)?.name
    ?? (standardId === detail.standardId ? detail.standardCandidate : undefined)
  const entry: ReviewHistory = {
    id: crypto.randomUUID(), action, actor: input.actor.trim(), at: new Date().toISOString(),
    fromStandardId: from, toStandardId: input.standardId,
    fromStandardName: name(from), toStandardName: name(input.standardId), note: input.note.trim(),
    scope: { occurrenceCount: detail.occurrenceCount, memberIds: [...detail.memberIds], sources: structuredClone(detail.sources) },
  }
  // Persist first: a failed write must not update the review or its history in memory.
  localStorage.setItem(key, JSON.stringify([...changes(), { id, entry }]))
  apply({ id, entry })
}
