import { markdownUploadProblem } from '../domain/markdownUpload'
import { sourceRowCells } from './sourceRowCells'
import type { SourceRow } from '../types'
import { fromServerFile, type ProfileFile, type ServerProfileFile } from '../domain/profileFiles'
import { parseCareerTemplate } from '../domain/careerTemplate'
import { ApiError, apiFetch, apiFetchAll } from './api'

// 경력 파일 처리 현황 (#64, JEV-213). 서버: ProfileFileController (API-017, API-019~024).
const FILES = '/api/v1/profile-files'

/** 최신 접수 순. 서버 목록에는 판정 요약·실패 사유가 없어 검토 대기·실패 파일만 상세를 더 읽는다. */
export async function getProfileFiles(): Promise<ProfileFile[]> {
  const items = await apiFetchAll<ServerProfileFile>(FILES)
  // ponytail: 검토 대기·실패 파일 수만큼 상세 요청. 많아지면 서버 목록에 summary·failure 를 넣어 달라고 하기
  const needsDetail = (item: ServerProfileFile) => item.status === 'REVIEW_REQUIRED' || item.status === 'FAILED' || item.graphSyncStatus === 'FAILED'
  const files = await Promise.all(items.map(async item => needsDetail(item) ? await getProfileFile(item.fileId) ?? fromServerFile(item) : fromServerFile(item)))
  return files.sort((a, b) => (b.receivedAt ?? '').localeCompare(a.receivedAt ?? '') || a.id.localeCompare(b.id))
}

export async function getProfileFile(fileId: string): Promise<ProfileFile | null> {
  try { return fromServerFile(await apiFetch<ServerProfileFile>(`${FILES}/${encodeURIComponent(fileId)}`)) }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error }
}

/** 실패한 파일을 다시 처리한다. 서버는 작업을 접수만 하므로(202) 접수 뒤 상태를 다시 읽어 돌려준다.
 *  그래프 반영만 실패한 파일은 상태가 COMPLETED 라 재처리(processing-jobs)를 서버가 거절한다 → 그래프 반영만 다시 (API-026) */
export async function retryFileProcessing(fileId: string): Promise<ProfileFile> {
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
  const path = `${FILES}/${encodeURIComponent(fileId)}`
  const [rows, decisions] = await Promise.all([apiFetchAll<ServerRow>(`${path}/rows`),
    apiFetch<{ items: FileDecision[] }>(`${path}/decisions`)])   // page·size 없으면 전체
  return { file, markdown: null, decisions: decisions.items,
    rows: rows.map(row => ({ rowId: row.sourceRowId, line: row.line,
      cells: sourceRowCells(row.cells) })) }
}

/** 올리기 전 검사: md 확장자, 빈 파일, 서버 한도(1MiB), 경력 템플릿 형식 (팀원 md 업로드와 같은 검사). 통과하면 null */
export function checkUpload(name: string, size: number, text: string): string | null {
  const problem = markdownUploadProblem(name, size)
  if (problem) return problem
  if (!text.trim()) return '빈 파일이에요.'
  try { parseCareerTemplate(text) } catch { return '템플릿이 맞지 않아요. JevRA 경력 템플릿으로 작성한 md를 올려 주세요.' }
  return null
}

/** HR 경력 업로드 (API-017, HR 전용). 서버가 바로 경력 파일로 만들고 정규화를 시작한다. 실패하면 서버 메시지를 그대로 던진다. */
export async function uploadProfileFile(file: File, employeeId: string): Promise<{ fileId: string }> {
  const metadataProblem = markdownUploadProblem(file.name, file.size)
  if (metadataProblem) throw new Error(metadataProblem)
  const text = await file.text()
  const problem = checkUpload(file.name, file.size, text)
  if (problem) throw new Error(problem)
  const form = new FormData()
  form.append('file', file)
  const { fileId } = await apiFetch<{ fileId: string }>(FILES, { method: 'POST', body: form, query: { employeeId } })
  return { fileId }
}
