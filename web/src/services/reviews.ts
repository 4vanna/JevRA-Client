import { mockReviewItems, mockReviewDetails, loadMember } from '../mock'
import { restoreReviews, saveReview } from '../mock/reviews'
import { completeReviewedFiles } from '../mock/profileFiles'
import { readRows } from '../mock/standards'
import { normalizeReview, standardName, type ReviewInput } from '../domain/reviews'
import type { EntityType, ReviewDetail, ReviewHistory, ReviewItem, SourceRow } from '../types'
import { getFileExtraction } from './files'

export async function getReviews(): Promise<ReviewItem[]> {
  restoreReviews()
  return mockReviewItems.map(normalizeReview)
}

export async function getReview(id: string): Promise<ReviewDetail | null> {
  restoreReviews()
  return Object.hasOwn(mockReviewDetails, id) ? normalizeReview(mockReviewDetails[id]) : null
}

export async function getReviewList(fileId?: string) {
  const standards = new Map<EntityType, string[][]>()
  const rowsOf = (type: EntityType) => standards.get(type) ?? standards.set(type, readRows(type)).get(type)!
  return (await getReviews()).filter(item => !fileId || item.sources.some(source => source.fileId === fileId)).map(item => ({
    ...item,
    correctedStandardName: standardName({ ...item, candidates: mockReviewDetails[item.id]?.candidates }, rowsOf(item.entityType), item.correctedStandardId),
  }))
}

export async function submitReview(id: string, input: ReviewInput): Promise<void> {
  saveReview(id, input)
  // 이 판정으로 검토 대기가 모두 끝난 경력 파일은 처리 상태를 이어서 갱신한다.
  completeReviewedFiles([...new Set((mockReviewDetails[id]?.sources ?? []).map(source => source.fileId))])
}

export interface ReviewHistoryEntry extends ReviewHistory {
  key: string
  reviewId: string
  originalText: string
  entityType: ReviewItem['entityType']
}

export async function getReviewHistory(): Promise<ReviewHistoryEntry[]> {
  restoreReviews()
  return Object.values(mockReviewDetails).flatMap(detail => {
    const standards = readRows(detail.entityType)
    const name = (id: string | null) => standardName(detail, standards, id)
    return normalizeReview(detail).history
      .filter(entry => entry.action !== 'created')
      .map((entry, index) => ({ ...entry, key: `${detail.id}:${entry.id ?? index}`, reviewId: detail.id,
        originalText: detail.originalText, entityType: detail.entityType,
        fromStandardName: entry.fromStandardName ?? name(entry.fromStandardId),
        toStandardName: entry.toStandardName ?? name(entry.toStandardId),
      }))
  }).reverse().sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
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
  const files = await Promise.all([...new Set(sources.map(source => source.fileId))].map(id => getFileExtraction(id)))
  return sources.map(source => {
    const member = members.find(result => result?.fileId === source.fileId && result.rows.some(row => row.rowId === source.rowId))
    const index = member?.rows.findIndex(row => row.rowId === source.rowId) ?? -1
    if (member && index >= 0) return { fileId: source.fileId, fileName: member.fileName, line: source.line,
      row: member.rows[index], previousRow: member.rows[index - 1] ?? null, nextRow: member.rows[index + 1] ?? null }
    const file = files.find(file => file?.file.id === source.fileId)
    const fileIndex = file?.rows.findIndex(row => row.rowId === source.rowId) ?? -1
    if (file && fileIndex >= 0) return { fileId: source.fileId, fileName: file.file.name, line: source.line,
      row: file.rows[fileIndex], previousRow: file.rows[fileIndex - 1] ?? null, nextRow: file.rows[fileIndex + 1] ?? null }
    const context = detail.context
    if (context.fileId === source.fileId && context.row.rowId === source.rowId) return { ...structuredClone(context), line: source.line }
    return { fileId: source.fileId, fileName: source.fileId, line: source.line, row: null, previousRow: null, nextRow: null }
  })
}
