import { mockReviewItems, mockReviewDetails, saveReview } from '../mock'
import { readRows } from '../mock/standards'
import type { ReviewDetail, ReviewItem } from '../types'

export async function getReviews(): Promise<ReviewItem[]> {
  return structuredClone(mockReviewItems)
}

export async function getReview(id: string): Promise<ReviewDetail | null> {
  return structuredClone(Object.hasOwn(mockReviewDetails, id) ? mockReviewDetails[id] : null)
}

export async function getReviewList() {
  return mockReviewItems.map(item => ({
    ...structuredClone(item),
    correctedStandardName: mockReviewDetails[item.id]?.candidates.find(c => c.standardId === item.correctedStandardId)?.name
      ?? readRows(item.entityType).find(row => row[0] === item.correctedStandardId)?.[1],
  }))
}

export async function submitReview(id: string, standardId: string, note: string): Promise<void> {
  saveReview(id, standardId, note)
}
