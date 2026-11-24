import { mockReviewItems, mockReviewDetails, loadMember } from '../mock'
import { restoreReviews, saveReview } from '../mock/reviews'
import { readRows } from '../mock/standards'
import { normalizeReview, type ReviewInput } from '../domain/reviews'
import type { ReviewDetail, ReviewHistory, ReviewItem, SourceRow } from '../types'

export async function getReviews(): Promise<ReviewItem[]> {
  restoreReviews()
  return mockReviewItems.map(normalizeReview)
}

export async function getReview(id: string): Promise<ReviewDetail | null> {
  restoreReviews()
  return Object.hasOwn(mockReviewDetails, id) ? normalizeReview(mockReviewDetails[id]) : null
}

export async function getReviewList() {
  return (await getReviews()).map(item => ({
    ...item,
    correctedStandardName: mockReviewDetails[item.id]?.candidates.find(c => c.standardId === item.correctedStandardId)?.name
      ?? readRows(item.entityType).find(row => row[0] === item.correctedStandardId)?.[1],
  }))
}

export async function submitReview(id: string, input: ReviewInput | string, note = ''): Promise<void> {
  saveReview(id, typeof input === 'string' ? { decision: 'link', standardId: input, note, actor: 'hr' } : input)
}

export interface ReviewHistoryEntry extends ReviewHistory {
  key: string
  reviewId: string
  originalText: string
  entityType: ReviewItem['entityType']
}

export async function getReviewHistory(): Promise<ReviewHistoryEntry[]> {
  restoreReviews()
  return Object.values(mockReviewDetails).flatMap(detail => normalizeReview(detail).history
    .filter(entry => entry.action !== 'created')
    .map((entry, index) => {
      const name = (id: string | null) => readRows(detail.entityType).find(row => row[0] === id)?.[1]
        ?? detail.candidates.find(row => row.standardId === id)?.name
      return { ...entry, key: `${detail.id}:${entry.id ?? index}`, reviewId: detail.id,
        originalText: detail.originalText, entityType: detail.entityType,
        fromStandardName: entry.fromStandardName ?? name(entry.fromStandardId),
        toStandardName: entry.toStandardName ?? name(entry.toStandardId),
      }
    })).reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
}

export interface ReviewContext {
  fileId: string
  fileName: string
  line: number
  row: SourceRow | null
  previousRow: SourceRow | null
  nextRow: SourceRow | null
}

export async function getReviewContexts(id: string): Promise<ReviewContext[]> {
  const detail = await getReview(id)
  if (!detail) return []
  const members = await Promise.all(detail.memberIds.map(loadMember))
  const sources = detail.sources.length ? detail.sources : [{ fileId: detail.context.fileId, line: detail.context.row.line, rowId: detail.context.row.rowId }]
  return sources.map(source => {
    const member = members.find(result => result?.fileId === source.fileId && result.rows.some(row => row.rowId === source.rowId))
    const index = member?.rows.findIndex(row => row.rowId === source.rowId) ?? -1
    if (member && index >= 0) return { fileId: source.fileId, fileName: member.fileName, line: source.line,
      row: member.rows[index], previousRow: member.rows[index - 1] ?? null, nextRow: member.rows[index + 1] ?? null }
    const context = detail.context
    if (context.fileId === source.fileId && context.row.rowId === source.rowId) return { ...structuredClone(context), line: source.line }
    return { fileId: source.fileId, fileName: source.fileId, line: source.line, row: null, previousRow: null, nextRow: null }
  })
}
