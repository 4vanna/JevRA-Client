// local: 서버 호출 공통. 토큰은 메모리에만 (새로고침·앱 재시작하면 다시 로그인 — AuthContext도 메모리)
// Access 토큰은 30분이면 만료 → 401이면 refresh 토큰으로 한 번 새로 받아 같은 요청을 다시 보냄
// refresh 토큰은 한 번 쓰면 폐기(회전)되므로, 동시에 여러 요청이 401을 받아도 갱신은 하나만 (renewing 공유)
let token: string | null = null
let refreshToken: string | null = null
let renewing: Promise<boolean> | null = null
export const setTokens = (access: string | null, refresh: string | null) => { token = access; refreshToken = refresh }

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const BASE = import.meta.env.VITE_API_URL ?? ''

const send = (path: string, init: RequestInit) => fetch(BASE + path, {
  ...init,
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers },
})

function renew(): Promise<boolean> {
  renewing ??= (async () => {
    if (!refreshToken) return false
    const res = await send('/api/v1/auth/refresh', { method: 'POST', body: JSON.stringify({ refreshToken }) }).catch(() => null)
    if (!res?.ok) { setTokens(null, null); return false }   // refresh 도 만료(14일)·폐기 → 다시 로그인해야 함
    const body = await res.json() as { accessToken: string; refreshToken: string }
    setTokens(body.accessToken, body.refreshToken)
    return true
  })().finally(() => { renewing = null })
  return renewing
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await send(path, init)
  if (res.status === 401 && !path.startsWith('/api/v1/auth/') && await renew()) res = await send(path, init)
  if (!res.ok) throw new ApiError(res.status, await res.text())
  return (res.status === 204 ? null : await res.json()) as T
}
