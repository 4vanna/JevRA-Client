// 이 기기에서만 기억하는 화면 설정 (저장소가 막혀도 기본값으로 동작)
const SIDEBAR_KEY = 'jevra.sidebar.closed'

export function readSidebarClosed(): boolean {
  try { return localStorage.getItem(SIDEBAR_KEY) === '1' } catch { return false }
}

export function saveSidebarClosed(closed: boolean) {
  try { localStorage.setItem(SIDEBAR_KEY, closed ? '1' : '0') } catch { /* 기억만 못 할 뿐 토글은 동작 */ }
}

// 보완 요청 알림을 확인한 제출 ID. 서버에 확인 여부가 없어 이 기기에서만 기억한다.
const seenRevisionsKey = (userId: string) => `jevra.career.revisionSeen.${userId}`

export function readSeenRevisions(userId: string): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(seenRevisionsKey(userId)) ?? '[]')
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === 'string') : []
  } catch { return [] }
}

export function saveSeenRevisions(userId: string, ids: string[]) {
  const next = [...new Set([...readSeenRevisions(userId), ...ids])]
  try { localStorage.setItem(seenRevisionsKey(userId), JSON.stringify(next)) } catch { /* 다음 접속 때 다시 알릴 뿐이다 */ }
}
