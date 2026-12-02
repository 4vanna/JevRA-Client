import type { Processing, StageStatus } from './career'
import type { SourceRow } from '../types'

/** 화면용 로컬 모델. 서버 DTO는 API 연결 단계에서 변환한다. */
export type FileSource = 'submission' | 'bulk'
export type FileStageKey = 'approval' | 'upload' | 'extract' | 'normalize' | 'hrReview' | 'store' | 'graph'
export type FileStage = { key: FileStageKey; status: StageStatus; result?: string }
export type ProfileFile = {
  id: string; source: FileSource; memberId: string; name: string; title: string
  receivedAt: string | null; actor?: string; submissionId?: string
  sha256?: string; duplicate?: boolean; markdown?: string; rows: SourceRow[]
  stages: FileStage[]; retries: number; manualRetries: number; lastAttemptAt?: string
  failure?: { stage: FileStageKey; reason: string }
  retryAllowed: boolean; pendingReviewCount: number; relationCount?: number
}
export const fileStageLabels: Record<FileStageKey, string> = {
  approval: '승인', upload: '업로드', extract: '추출', normalize: '정규화', hrReview: 'HR 검토', store: 'DB 저장', graph: '그래프 반영',
}
export type FileState = 'running' | 'hrReview' | 'failed' | 'applied'
export const fileStateLabels: Record<FileState, string> = { running: '처리 중', hrReview: 'HR 검토 대기', failed: '실패', applied: '반영 완료' }
export function fileState(file: ProfileFile): FileState {
  if (file.stages.some(stage => stage.status === 'failed')) return 'failed'
  if (file.stages.find(stage => stage.key === 'graph')?.status === 'done') return 'applied'
  if (file.stages.find(stage => stage.key === 'hrReview')?.status === 'running') return 'hrReview'
  return 'running'
}
export function canRetryFile(file: ProfileFile) {
  return fileState(file) === 'failed' && file.retryAllowed && Boolean(file.failure) && file.failure?.stage !== 'extract' && file.failure?.stage !== 'upload'
}
export function fileStateDescription(file: ProfileFile): string {
  const state = fileState(file)
  if (state === 'failed') return `${file.failure ? fileStageLabels[file.failure.stage] : '처리'} 실패 · 자동 재시도 ${file.retries}회`
  if (state === 'hrReview') return `HR 검토 대기 ${file.pendingReviewCount}개`
  if (state === 'applied') return file.relationCount === undefined ? '반영 완료' : `반영 완료 · 관계 ${file.relationCount}개`
  const stage = file.stages.find(stage => stage.status === 'running')
  return stage ? `${fileStageLabels[stage.key]} 중` : '처리 대기'
}
export function fileSummary(files: ProfileFile[]) {
  const states = files.map(fileState)
  return { total: files.length, applied: states.filter(s => s === 'applied').length,
    hrReview: states.filter(s => s === 'hrReview').length, running: states.filter(s => s === 'running').length,
    failed: states.filter(s => s === 'failed').length,
    submission: files.filter(f => f.source === 'submission').length, bulk: files.filter(f => f.source === 'bulk').length }
}
export function selectFilePage(files: ProfileFile[], source: FileSource | '', page: number, selectedId: string | null, pageSize = 8) {
  const filtered = files.filter(file => !source || file.source === source)
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.max(1, Math.min(pages, page))
  const items = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  // 다른 필터·페이지의 선택을 상세에 남기지 않는다. 없는 ID도 첫 행으로 복구한다.
  return { items, pages, page: currentPage, total: filtered.length, selected: items.find(item => item.id === selectedId) ?? items[0] ?? null }
}
export const fileContext = (fileId: string) => new URLSearchParams({ fileId }).toString()
export const processingStages = (processing: Processing): FileStage[] =>
  (['normalize', 'hrReview', 'store', 'graph'] as const).map(key => ({ key, status: processing.stages[key],
    ...(processing.failure?.stage === key ? { result: processing.failure.reason } : {}) }))
