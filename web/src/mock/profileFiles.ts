import { mockAccounts, directoryAccountIds } from './accounts'
import { readCareer, updateProcessing } from './career'
import { mockFiles, mockReviewItems } from './index'
import { restoreReviews } from './reviews'
import { careerTemplate } from '../domain/careerTemplate'
import { processingStages, fileState, canRetryFile, type ProfileFile } from '../domain/profileFiles'
import { statusOf, submissionEntries, type Processing } from '../domain/career'
import type { SourceRow } from '../types'

export const profileFilesKey = 'jevra.hr.profile-files.v1'
export type StoredProfileFile = ProfileFile & { retryOutcome?: 'success' | 'failure' }

function readBulk(): StoredProfileFile[] {
  const value: unknown = JSON.parse(localStorage.getItem(profileFilesKey) ?? '[]')
  if (!Array.isArray(value) || !value.every(item => item && typeof item.id === 'string' && item.source === 'bulk'
    && typeof item.memberId === 'string' && typeof item.name === 'string' && typeof item.title === 'string'
    && (item.receivedAt === null || typeof item.receivedAt === 'string')
    && Array.isArray(item.rows) && item.rows.every((row: SourceRow) => row && typeof row.rowId === 'string' && typeof row.line === 'number'
      && row.cells && Object.values(row.cells).every(cell => typeof cell === 'string'))
    && Array.isArray(item.stages) && item.stages.length > 0 && item.stages.every((stage: ProfileFile['stages'][number]) => stage
      && ['upload', 'extract', 'normalize', 'hrReview', 'store', 'graph'].includes(stage.key)
      && ['waiting', 'running', 'done', 'failed', 'skipped'].includes(stage.status))
    && typeof item.retries === 'number' && typeof item.manualRetries === 'number'
    && typeof item.retryAllowed === 'boolean' && typeof item.pendingReviewCount === 'number'
    && (!item.failure || (typeof item.failure.reason === 'string' && item.stages.some((stage: ProfileFile['stages'][number]) => stage.key === item.failure.stage))))) {
    throw new Error('저장된 경력 파일의 형식이 올바르지 않습니다.')
  }
  return value
}

/** 보존된 md에서 실제 표 행·행 번호를 읽는다. 추출 엔진을 호출하지 않는다. */
export function markdownRows(markdown: string, fileId: string): SourceRow[] {
  let fields: string[] = []
  let header = true
  const decode = (text: string) => text.replace(/<br\s*\/?>/gi, '\n').replace(/&#124;/g, '|').replace(/&amp;/g, '&')
  return markdown.split(/\r?\n/).flatMap((raw, index) => {
    const line = raw.trim()
    if (!line.startsWith('|') || !line.endsWith('|')) { header = true; return [] }
    const cells = line.slice(1, -1).split('|').map(cell => decode(cell.trim()))
    if (header) { fields = cells; header = false; return [] }
    if (cells.every(cell => /^:?-{3,}:?$/.test(cell)) || !cells.some(Boolean)) return []
    return [{ rowId: `${fileId}:${index + 1}`, line: index + 1, cells: Object.fromEntries(fields.map((field, i) => [field, cells[i] ?? ''])) }]
  })
}

export function readProfileFiles(): ProfileFile[] {
  restoreReviews()
  const ids = new Set(Object.keys(mockAccounts))
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (key?.startsWith('jevra.career.direct.')) ids.add(key.slice('jevra.career.direct.'.length))
  }
  const directory: { id: string; name: string }[] = JSON.parse(localStorage.getItem('jevra.hr.directory') ?? '[]')
  const submissions: ProfileFile[] = [...ids].flatMap(userId => {
    const directoryId = directoryAccountIds[userId as keyof typeof directoryAccountIds] ?? userId
    const name = directory.find(person => person.id === directoryId)?.name ?? mockAccounts[userId]?.name ?? userId
    return readCareer(userId).submissions.filter(item => statusOf(item) === 'approved' && item.processing).map(item => {
      const id = `submission:${userId}:${item.id}`
      const markdown = item.markdown ?? careerTemplate(submissionEntries(item))
      const processing = item.processing!
      return { id, source: 'submission' as const, memberId: userId, submissionId: item.id, name: `${name}_경력기술서.md`,
        title: `${name} · 제출 건`, receivedAt: item.approvedAt ?? item.createdAt, actor: item.approvedBy,
        markdown, rows: markdownRows(markdown, id), stages: [{ key: 'approval' as const, status: 'done' as const }, ...processingStages(processing)],
        retries: processing.retries, manualRetries: processing.manualRetries ?? 0, lastAttemptAt: processing.lastAttemptAt,
        failure: processing.failure, retryAllowed: processing.retryAllowed ?? false, pendingReviewCount: 0 }
    })
  })
  const bulk = readBulk()
  const legacy: ProfileFile[] = mockFiles.filter(file => !bulk.some(item => item.id === file.id)).map(file => ({
    id: file.id, source: 'bulk', memberId: file.memberId, name: file.name, title: file.name, receivedAt: file.uploadedAt,
    rows: [], stages: [{ key: 'upload', status: 'done' }, { key: 'extract', status: file.status === 'error' ? 'failed' : file.status === 'done' ? 'done' : 'running' },
      { key: 'normalize', status: file.status === 'done' ? 'done' : 'waiting' }, { key: 'hrReview', status: file.pendingReviewCount ? 'running' : 'skipped' }, { key: 'graph', status: 'waiting' }],
    retries: 0, manualRetries: 0, retryAllowed: false, pendingReviewCount: file.pendingReviewCount ?? 0,
    ...(file.errorMessage ? { failure: { stage: 'extract' as const, reason: file.errorMessage } } : {}),
  }))
  return [...submissions, ...bulk, ...legacy].map(withReviewResult)
    .sort((a, b) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '') || a.id.localeCompare(b.id))
}

/**
 * 판정 저장 결과를 목록·상세·요약에 같은 기준으로 표시한다. 읽기만 하고 저장소는 바꾸지 않는다.
 * 검토 대기 항목이 모두 끝난 파일은 남은 단계를 완료로 보여 준다(저장은 completeReviewedFiles).
 */
function withReviewResult(file: ProfileFile): ProfileFile {
  const related = mockReviewItems.filter(review => review.sources.some(source => source.fileId === file.id))
  if (!related.length) return file
  const pendingReviewCount = related.filter(review => review.status === 'pending').length
  if (fileState(file) !== 'hrReview' || pendingReviewCount > 0) return { ...file, pendingReviewCount }
  return { ...file, pendingReviewCount, stages: file.stages.map(stage => stage.key === 'hrReview' || stage.key === 'store' || stage.key === 'graph'
    ? { ...stage, status: 'done' as const, result: undefined } : stage) }
}

/**
 * HR 판정을 저장한 뒤 호출한다. 판정한 항목이 나온 파일 중 검토 대기가 모두 끝난 파일의 처리를 완료로 저장한다.
 * 실제 처리 엔진이 없는 로컬 구현이라 DB 저장·그래프 반영까지 바로 끝낸다(sendToHr와 같은 정책).
 */
export function completeReviewedFiles(fileIds: string[]) {
  const done = readProfileFiles().filter(file => fileIds.includes(file.id) && fileState(file) === 'applied')
  const bulk = readBulk()
  let bulkChanged = false
  for (const file of done) {
    if (file.source === 'submission' && file.submissionId) {
      const item = readCareer(file.memberId).submissions.find(item => item.id === file.submissionId)
      if (item?.processing && item.processing.stages.hrReview === 'running') {
        updateProcessing(file.memberId, item.id, { ...item.processing, stages: { normalize: 'done', hrReview: 'done', store: 'done', graph: 'done' } })
      }
      continue
    }
    const index = bulk.findIndex(item => item.id === file.id)
    if (index < 0 || fileState(bulk[index]) !== 'hrReview') continue
    bulk[index] = { ...bulk[index], pendingReviewCount: 0, stages: file.stages }
    bulkChanged = true
  }
  if (bulkChanged) localStorage.setItem(profileFilesKey, JSON.stringify(bulk))
}

/** HR 업로드 목업: 올린 md를 일괄 이관 파일로 저장한다. 처리 엔진이 없어 정규화 중에서 멈춘다. */
export function addUploadedFile(name: string, memberId: string, markdown: string): { fileId: string } {
  const files = readBulk()
  const fileId = `upload:${memberId}:${Date.now()}`
  files.push({ id: fileId, source: 'bulk', memberId, name, title: `${memberId} · ${name}`, receivedAt: new Date().toISOString(),
    markdown, rows: markdownRows(markdown, fileId), retries: 0, manualRetries: 0, retryAllowed: false, pendingReviewCount: 0,
    stages: [{ key: 'upload', status: 'done' }, { key: 'extract', status: 'done' }, { key: 'normalize', status: 'running' },
      { key: 'hrReview', status: 'waiting' }, { key: 'store', status: 'waiting' }, { key: 'graph', status: 'waiting' }] })
  localStorage.setItem(profileFilesKey, JSON.stringify(files))
  return { fileId }
}

const retrying = new Set<string>()
/** 로컬 처리 대역. 실제 AI/DB/그래프 엔진은 실행하지 않는다. 그래프 실패는 완료된 앞 단계를 유지한다. */
export async function retryProfileFile(fileId: string): Promise<ProfileFile> {
  if (retrying.has(fileId)) throw new Error('이미 다시 처리 중입니다.')
  const file = readProfileFiles().find(item => item.id === fileId)
  if (!file || !canRetryFile(file)) throw new Error('다시 처리할 수 없는 상태입니다.')
  retrying.add(fileId)
  try {
    // 동시에 들어온 요청이 같은 실패 작업을 두 번 실행하지 않도록 요청 단위 잠금을 유지한다.
    await Promise.resolve()
    const at = new Date().toISOString()
    if (file.source === 'submission' && file.submissionId) {
      const item = readCareer(file.memberId).submissions.find(item => item.id === file.submissionId)!
      const previous = item.processing!
      const processing: Processing = { ...previous, failure: undefined, retryAllowed: false,
        manualRetries: (previous.manualRetries ?? 0) + 1, lastAttemptAt: at,
        stages: { normalize: 'done', hrReview: file.pendingReviewCount > 0 ? 'running' : previous.stages.hrReview === 'skipped' ? 'skipped' : 'done',
          store: file.pendingReviewCount > 0 ? 'waiting' : 'done', graph: file.pendingReviewCount > 0 ? 'waiting' : 'done' } }
      updateProcessing(file.memberId, item.id, processing)
    } else {
      const files = readBulk()
      const index = files.findIndex(item => item.id === fileId)
      if (index < 0) throw new Error('경력 파일을 찾을 수 없습니다.')
      const current = files[index]
      const failedAgain = current.retryOutcome === 'failure'
      const failedIndex = current.stages.findIndex(stage => stage.key === current.failure?.stage)
      files[index] = { ...current, manualRetries: current.manualRetries + 1, lastAttemptAt: at,
        retryAllowed: failedAgain, failure: failedAgain ? current.failure : undefined,
        stages: failedAgain ? current.stages : current.stages.map((stage, i) => i < failedIndex ? stage : { ...stage,
          status: stage.key === 'hrReview' && file.pendingReviewCount > 0 ? 'running' : (stage.key === 'store' || stage.key === 'graph') && file.pendingReviewCount > 0 ? 'waiting' : 'done', result: undefined }) }
      localStorage.setItem(profileFilesKey, JSON.stringify(files))
    }
    return structuredClone(readProfileFiles().find(item => item.id === fileId)!)
  } finally { retrying.delete(fileId) }
}
