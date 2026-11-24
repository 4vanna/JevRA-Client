import { mockFiles, loadMember } from '../mock'
import type { FileItem, MemberResult } from '../types'

export async function getFiles(): Promise<FileItem[]> {
  return structuredClone(mockFiles)
}

export async function getMemberResult(memberId: string): Promise<MemberResult | null> {
  return structuredClone(await loadMember(memberId))
}
