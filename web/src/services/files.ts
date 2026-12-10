import { loadMember } from '../mock'
import type { FileItem, MemberResult, SourceRow } from '../types'
import { addUploadedFile, readProfileFiles, retryProfileFile } from '../mock/profileFiles'
import { fileState, fromServerFile, type ProfileFile, type ServerProfileFile } from '../domain/profileFiles'
import { parseCareerTemplate } from '../domain/careerTemplate'
import { USE_MOCK_AUTH } from '../config/api'
import { ApiError, apiFetch, apiFetchAll } from './api'

// 경력 파일 처리 현황 (#64, JEV-213). 서버: ProfileFileController (API-017, API-019~024). dev:mock 은 브라우저 저장소 목업
const FILES = '/api/v1/profile-files'
/** 서버 업로드 한도 (spring.servlet.multipart.max-file-size=1MB) */
export const MAX_UPLOAD_BYTES = 1024 * 1024

export async function getFiles(): Promise<FileItem[]> {
  const profiles = await getProfileFiles()
  return profiles.map(file => ({ id: file.id, name: file.name, uploadedAt: file.receivedAt ?? '',
    memberId: file.memberId, status: fileState(file) === 'failed' ? 'error' : fileState(file) === 'applied' || fileState(file) === 'superseded' ? 'done' : 'processing',
    projectRowCount: file.rows.filter(row => row.cells['프로젝트명']).length, decisionCount: null,
    pendingReviewCount: file.pendingReviewCount, excludedCount: null, errorMessage: file.failure?.reason ?? null }))
}

export async function getMemberResult(memberId: string): Promise<MemberResult | null> {
  return structuredClone(await loadMember(memberId))
}

/** 최신 접수 순. 서버 목록에는 판정 요약·실패 사유가 없어 검토 대기·실패 파일만 상세를 더 읽는다. */
export async function getProfileFiles(): Promise<ProfileFile[]> {
  if (USE_MOCK_AUTH) return structuredClone(readProfileFiles())
  const items = await apiFetchAll<ServerProfileFile>(FILES)
  // ponytail: 검토 대기·실패 파일 수만큼 상세 요청. 많아지면 서버 목록에 summary·failure 를 넣어 달라고 하기
  const needsDetail = (item: ServerProfileFile) => item.status === 'REVIEW_REQUIRED' || item.status === 'FAILED' || item.graphSyncStatus === 'FAILED'
  const files = await Promise.all(items.map(async item => needsDetail(item) ? await getProfileFile(item.fileId) ?? fromServerFile(item) : fromServerFile(item)))
  return files.sort((a, b) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '') || a.id.localeCompare(b.id))
}

export async function getProfileFile(fileId: string): Promise<ProfileFile | null> {
  if (USE_MOCK_AUTH) return (await getProfileFiles()).find(file => file.id === fileId) ?? null
  try { return fromServerFile(await apiFetch<ServerProfileFile>(`${FILES}/${encodeURIComponent(fileId)}`)) }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error }
}

/** 실패한 파일을 다시 처리한다. 서버는 작업을 접수만 하므로(202) 접수 뒤 상태를 다시 읽어 돌려준다.
 *  그래프 반영만 실패한 파일은 상태가 COMPLETED 라 재처리(processing-jobs)를 서버가 거절한다 → 그래프 반영만 다시 (API-026) */
export async function retryFileProcessing(fileId: string): Promise<ProfileFile> {
  if (USE_MOCK_AUTH) return retryProfileFile(fileId)
  const current = await getProfileFile(fileId)
  if (!current) throw new Error('경력 파일을 찾을 수 없습니다.')
  const step = current.failure?.stage === 'graph' ? 'graph-sync-retries' : 'processing-jobs'
  await apiFetch(`${FILES}/${encodeURIComponent(fileId)}/${step}`, { method: 'POST' })
  const file = await getProfileFile(fileId)
  if (!file) throw new Error('경력 파일을 찾을 수 없습니다.')
  return file
}

/** 정규화 판정 한 건 (서버 DecisionItem 중 화면에 쓰는 칸) */
export type FileDecision = {
  decisionId: string; sourceRowId: string | null; line: number; rawText: string; entityType: string
  standardId: string | null; standardName: string | null; status: 'AUTO_CONFIRMED' | 'REVIEW_REQUIRED' | 'HR_CONFIRMED' | 'EXCLUDED'
  confidence: number | null
}
type ServerRow = { sourceRowId: string; line: number; section: string | null; cells: Record<string, unknown> }

/** 파일 원문(md)·읽어 낸 원문 행·정규화 판정. 서버는 md 원문을 이 화면에 주지 않아 행만 보여 준다. */
export async function getFileExtraction(fileId: string): Promise<{ file: ProfileFile; rows: SourceRow[]; markdown: string | null; decisions?: FileDecision[] } | null> {
  const file = await getProfileFile(fileId)
  if (!file) return null
  if (!USE_MOCK_AUTH) {
    const path = `${FILES}/${encodeURIComponent(fileId)}`
    const [rows, decisions] = await Promise.all([apiFetchAll<ServerRow>(`${path}/rows`),
      apiFetch<{ items: FileDecision[] }>(`${path}/decisions`)])   // page·size 없으면 전체
    return { file, markdown: null, decisions: decisions.items,
      rows: rows.map(row => ({ rowId: row.sourceRowId, line: row.line,
        cells: Object.fromEntries(Object.entries(row.cells ?? {}).map(([key, value]) => [key, value == null ? '' : String(value)])) })) }
  }
  const legacy = await loadMember(file.memberId)
  // 구성원 ID가 같아도 다른 버전 파일의 결과를 보여 주지 않는다.
  return { file, rows: file.rows.length ? file.rows : legacy?.fileId === file.id ? legacy.rows : [],
    markdown: file.markdown ?? null }
}

/** 올리기 전 검사: md 확장자, 빈 파일, 서버 한도(1MiB), 경력 템플릿 형식 (팀원 md 업로드와 같은 검사). 통과하면 null */
export function checkUpload(name: string, size: number, text: string): string | null {
  if (!name.toLowerCase().endsWith('.md')) return 'md 파일만 올릴 수 있어요.'
  if (!size || !text.trim()) return '빈 파일이에요.'
  if (size > MAX_UPLOAD_BYTES) return '1MB보다 큰 파일은 올릴 수 없어요.'
  try { parseCareerTemplate(text) } catch { return '템플릿이 맞지 않아요. JevRA 경력 템플릿으로 작성한 md를 올려 주세요.' }
  return null
}

/** HR 경력 업로드 (API-017, HR 전용). 서버가 바로 경력 파일로 만들고 정규화를 시작한다. 실패하면 서버 메시지를 그대로 던진다. */
export async function uploadProfileFile(file: File, employeeId: string): Promise<{ fileId: string }> {
  const problem = checkUpload(file.name, file.size, await file.text())
  if (problem) throw new Error(problem)
  if (USE_MOCK_AUTH) return addUploadedFile(file.name, employeeId, await file.text())
  const form = new FormData()
  form.append('file', file)
  const { fileId } = await apiFetch<{ fileId: string }>(FILES, { method: 'POST', body: form, query: { employeeId } })
  return { fileId }
}
