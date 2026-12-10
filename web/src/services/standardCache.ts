import { apiFetchAll, getSessionRevision } from './api'

/** 서버 StandardEntityItem */
export interface StandardEntity {
  standardId: string
  name: string
  attributes?: Record<string, unknown> | null
}

const cache = new Map<string, Promise<StandardEntity[]>>()

let session = getSessionRevision()

export function getServerStandards(type: string): Promise<StandardEntity[]> {
  const currentSession = getSessionRevision()
  if (session !== currentSession) {
    clearStandardCache()
    session = currentSession
  }
  const cached = cache.get(type)
  if (cached) return cached
  const request = apiFetchAll<StandardEntity>('/api/v1/standard-entities', { type })
  cache.set(type, request)
  // 무효화 뒤 새 요청이 시작되면 이전 요청의 실패가 새 항목을 지우지 않는다.
  void request.catch(() => { if (cache.get(type) === request) cache.delete(type) })
  return request
}

export function clearStandardCache(): void {
  cache.clear()
}
