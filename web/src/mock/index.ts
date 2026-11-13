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
