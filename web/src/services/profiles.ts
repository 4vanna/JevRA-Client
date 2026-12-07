import { USE_MOCK_AUTH } from '../config/api'
import { apiFetch } from './api'

/** 구성원의 승인된 경력 기술서(Markdown). 목업 모드(dev:mock)는 서버가 없어 null */
export async function getProfileMarkdown(employeeId: string): Promise<string | null> {
  if (USE_MOCK_AUTH) return null
  const { markdown } = await apiFetch<{ markdown: string }>(`/api/v1/employees/${encodeURIComponent(employeeId)}/profile`)
  return markdown
}
