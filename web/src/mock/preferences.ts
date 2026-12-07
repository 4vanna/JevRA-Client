// 이 기기에서만 기억하는 화면 설정 (저장소가 막혀도 기본값으로 동작)
const SIDEBAR_KEY = 'jevra.sidebar.closed'

export function readSidebarClosed(): boolean {
  try { return localStorage.getItem(SIDEBAR_KEY) === '1' } catch { return false }
}

export function saveSidebarClosed(closed: boolean) {
  try { localStorage.setItem(SIDEBAR_KEY, closed ? '1' : '0') } catch { /* 기억만 못 할 뿐 토글은 동작 */ }
}

