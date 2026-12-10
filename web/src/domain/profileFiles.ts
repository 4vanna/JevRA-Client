import type { Processing, StageStatus } from './career'
import { selectPageRow, slicePage } from './listPage'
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
  retryAllowed: boolean; pendingReviewCount: number; pendingReviewCountUnknown?: boolean; relationCount?: number
  /** 같은 구성원의 새 버전 파일이 먼저 반영돼 이 파일은 그래프에 반영하지 않는다. */
  superseded?: boolean
}
export const fileStageLabels: Record<FileStageKey, string> = {
  approval: '승인', upload: '업로드', extract: '추출', normalize: '정규화', hrReview: 'HR 검토', store: 'DB 저장', graph: '그래프 반영',
}
export type FileState = 'running' | 'hrReview' | 'failed' | 'applied' | 'superseded'
export const fileStateLabels: Record<FileState, string> = { running: '처리 중', hrReview: 'HR 검토 대기', failed: '실패', applied: '반영 완료', superseded: '새 버전으로 대체됨' }
export function fileState(file: ProfileFile): FileState {
  if (file.superseded) return 'superseded'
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
  if (state === 'hrReview') return file.pendingReviewCountUnknown ? fileStateLabels.hrReview : `HR 검토 대기 ${file.pendingReviewCount}개`
  if (state === 'superseded') return fileStateLabels.superseded
  if (state === 'applied') return file.relationCount === undefined ? '반영 완료' : `반영 완료 · 관계 ${file.relationCount}개`
  const stage = file.stages.find(stage => stage.status === 'running')
  return stage ? `${fileStageLabels[stage.key]} 중` : '처리 대기'
}
export function fileSummary(files: ProfileFile[]) {
  const states = files.map(fileState)
  return { total: files.length, applied: states.filter(s => s === 'applied').length,
    hrReview: states.filter(s => s === 'hrReview').length, running: states.filter(s => s === 'running').length,
    failed: states.filter(s => s === 'failed').length, superseded: states.filter(s => s === 'superseded').length,
    submission: files.filter(f => f.source === 'submission').length, bulk: files.filter(f => f.source === 'bulk').length }
}
export function selectFilePage(files: ProfileFile[], source: FileSource | '', page: number, selectedId: string | null, pageSize = 8) {
  const filtered = files.filter(file => !source || file.source === source)
  const { items, pages, page: currentPage } = slicePage(filtered, Math.max(1, page), pageSize)
  // 다른 필터·페이지의 선택을 상세에 남기지 않는다. 없는 ID도 첫 행으로 복구한다.
  return { items, pages, page: currentPage, total: filtered.length, selected: selectPageRow(items, selectedId) ?? null }
}
export const fileContext = (fileId: string) => new URLSearchParams({ fileId }).toString()
export const processingStages = (processing: Processing): FileStage[] =>
  (['normalize', 'hrReview', 'store', 'graph'] as const).map(key => ({ key, status: processing.stages[key],
    ...(processing.failure?.stage === key ? { result: processing.failure.reason } : {}) }))

/* 서버 경력 파일 (#64, JEV-213). 목록(ProfileFileListItem)·상세(ProfileFileDetailResponse)를 같은 모양으로 받는다.
   목록에는 summary·failure 가 없고 graphSyncStatus 만, 상세에는 graphSync.status 가 있다. */
export type ServerFileStatus = 'QUEUED' | 'PROCESSING' | 'REVIEW_REQUIRED' | 'COMPLETED' | 'FAILED'
export type ServerGraphSync = 'NOT_REQUESTED' | 'PENDING' | 'RUNNING' | 'SYNCED' | 'FAILED' | 'SUPERSEDED'
export type ServerProfileFile = {
  fileId: string; submissionId?: string | null; employeeId: string; fileName: string; version: number
  status: ServerFileStatus; isActive?: boolean; autoRetryCount: number; uploadedAt: string | null; approvedAt?: string | null
  graphSyncStatus?: ServerGraphSync; graphSync?: { status: ServerGraphSync; updatedAt: string | null } | null
  summary?: { autoConfirmed: number; reviewRequired: number; hrConfirmed: number; excluded: number } | null
  failure?: { stage: string | null; code: string | null; message: string | null; retryable: boolean | null } | null
}
// processing_job.failure_stage (서버 V5 마이그레이션 CHECK 제약) → 화면 단계
const FAILED_AT: Record<string, FileStageKey> = { PARSE: 'extract', PREPROCESS: 'extract', JUDGE: 'normalize', RETRY: 'normalize', OUTPUT: 'normalize', SAVE: 'store' }
const GRAPH: Record<ServerGraphSync, StageStatus> = { NOT_REQUESTED: 'waiting', PENDING: 'running', RUNNING: 'running', SYNCED: 'done', FAILED: 'failed', SUPERSEDED: 'skipped' }
const STEPS: FileStageKey[] = ['normalize', 'hrReview', 'store', 'graph']

/** 서버 파일 상태 + 그래프 반영 상태 → 화면 처리 단계(정규화·HR 검토·저장·그래프). 원문 읽기(추출)에서 실패하면 추출 단계를 앞에 붙인다. */
export function serverStages(status: ServerFileStatus, graph: ServerGraphSync, failedAt?: FileStageKey): FileStage[] {
  if (status === 'FAILED') {
    const at = failedAt ?? 'normalize', keys = at === 'extract' ? ['extract' as const, ...STEPS] : STEPS, i = keys.indexOf(at)
    return keys.map((key, k) => ({ key, status: k < i ? 'done' : k === i ? 'failed' : 'waiting' }))
  }
  const done = { QUEUED: 0, PROCESSING: 0, REVIEW_REQUIRED: 1, COMPLETED: 3 }[status]  // 끝난 단계 수
  return STEPS.map((key, k) => ({ key, status: k < done ? 'done' : key === 'graph' && status === 'COMPLETED' ? GRAPH[graph]
    : k === done && status !== 'QUEUED' ? 'running' : 'waiting' }))
}

/** 서버 파일 → 화면 모델. 원문 행은 따로 읽는다(rows). 그래프 반영 실패도 실패로 보여 준다.
 *  다시 처리: 정규화까지의 실패는 재처리(processing-jobs, 서버가 재시도 불가로 표시한 실패 제외),
 *  그래프 반영만 실패한 파일(상태 COMPLETED)은 그래프 반영 재시도(graph-sync-retries, 활성 파일만) */
export function fromServerFile(file: ServerProfileFile): ProfileFile {
  const graph = file.graphSync?.status ?? file.graphSyncStatus ?? 'NOT_REQUESTED'
  const failedAt = file.status === 'FAILED' ? FAILED_AT[file.failure?.stage ?? ''] ?? 'normalize'
    : file.status === 'COMPLETED' && graph === 'FAILED' ? 'graph' : undefined
  // 더 최신 버전이 먼저 반영되면 서버는 이 파일을 완료로 두되 활성 파일로 바꾸지 않고 그래프 반영도 요청하지 않는다.
  const superseded = file.status === 'COMPLETED' && file.isActive === false && (graph === 'NOT_REQUESTED' || graph === 'SUPERSEDED')
  const stages = serverStages(file.status, graph, failedAt)
  return {
    id: file.fileId, source: file.submissionId ? 'submission' : 'bulk', memberId: file.employeeId, submissionId: file.submissionId ?? undefined,
    name: file.fileName, title: `${file.employeeId} · ${file.submissionId ? '제출 건' : file.fileName}`,
    receivedAt: file.approvedAt ?? file.uploadedAt, rows: [],
    stages: superseded ? stages.map(stage => stage.key === 'graph' ? { ...stage, status: 'skipped' } : stage) : stages,
    retries: file.autoRetryCount, manualRetries: 0,
    ...(failedAt ? { failure: { stage: failedAt, reason: file.failure?.message || file.failure?.code
      || (failedAt === 'graph' ? '그래프 반영에 실패했어요.' : '처리하지 못했어요.') } } : {}),
    retryAllowed: failedAt === 'graph' ? file.isActive !== false : Boolean(failedAt) && file.failure?.retryable !== false,
    pendingReviewCount: file.summary?.reviewRequired ?? 0,
    ...(file.status === 'REVIEW_REQUIRED' && !file.summary ? { pendingReviewCountUnknown: true } : {}),
    ...(superseded ? { superseded } : {}),
  }
}
