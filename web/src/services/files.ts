import { loadMember } from '../mock'
import type { FileItem, MemberResult } from '../types'
import { readProfileFiles, retryProfileFile } from '../mock/profileFiles'
import { fileState, type ProfileFile } from '../domain/profileFiles'

export async function getFiles(): Promise<FileItem[]> {
  const profiles = await getProfileFiles()
  return profiles.map(file => ({ id: file.id, name: file.name, uploadedAt: file.receivedAt ?? '',
    memberId: file.memberId, status: fileState(file) === 'failed' ? 'error' : fileState(file) === 'applied' ? 'done' : 'processing',
    projectRowCount: file.rows.filter(row => row.cells['프로젝트명']).length, decisionCount: null,
    pendingReviewCount: file.pendingReviewCount, excludedCount: null, errorMessage: file.failure?.reason ?? null }))
}

export async function getMemberResult(memberId: string): Promise<MemberResult | null> {
  return structuredClone(await loadMember(memberId))
}

export async function getProfileFiles(): Promise<ProfileFile[]> {
  return structuredClone(readProfileFiles())
}

export async function getProfileFile(fileId: string): Promise<ProfileFile | null> {
  return (await getProfileFiles()).find(file => file.id === fileId) ?? null
}

export async function retryFileProcessing(fileId: string): Promise<ProfileFile> {
  return retryProfileFile(fileId)
}

export async function getFileExtraction(fileId: string) {
  const file = await getProfileFile(fileId)
  if (!file) return null
  const legacy = await loadMember(file.memberId)
  // 구성원 ID가 같아도 다른 버전 파일의 결과를 보여 주지 않는다.
  return { file, rows: file.rows.length ? file.rows : legacy?.fileId === file.id ? legacy.rows : [],
    markdown: file.markdown ?? null }
}
