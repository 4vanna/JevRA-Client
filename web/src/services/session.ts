// 토큰 보관. Access 토큰은 메모리에만, Refresh 토큰은 새로고침까지만 유지하도록 sessionStorage에 둔다.
// localStorage는 창끼리 공유되는데, 서버는 이미 쓴 Refresh 토큰이 다시 오면 그 사용자의 토큰을 모두 폐기하므로 쓰지 않는다.
// 앱을 다시 켜도 로그인을 유지하려면 이 파일만 바꾼다(예: Electron safeStorage).
const KEY = 'jevra.auth.refresh'

let accessToken: string | null = null
let refreshToken: string | null = read()

function read(): string | null {
  try { return sessionStorage.getItem(KEY) } catch { return null }
}

export const getAccessToken = () => accessToken
export const getRefreshToken = () => refreshToken

export function saveTokens(access: string, refresh: string) {
  accessToken = access
  refreshToken = refresh
  try { sessionStorage.setItem(KEY, refresh) } catch { /* 저장소가 막혀도 새로고침 전까지는 동작 */ }
}

export function clearTokens() {
  accessToken = null
  refreshToken = null
  try { sessionStorage.removeItem(KEY) } catch { /* 메모리에서는 이미 지웠다 */ }
}
