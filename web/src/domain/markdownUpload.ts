/** 서버 경력 파일 업로드 한도 (1 MiB). */
export const MAX_UPLOAD_BYTES = 1024 * 1024

export function markdownUploadProblem(name: string, size: number): string | null {
  if (!name.toLowerCase().endsWith('.md')) return 'md 파일만 올릴 수 있어요.'
  if (size <= 0) return '빈 파일이에요.'
  if (size > MAX_UPLOAD_BYTES) return '1MB보다 큰 파일은 올릴 수 없어요.'
  return null
}
