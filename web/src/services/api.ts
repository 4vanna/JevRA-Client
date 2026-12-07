import { API_BASE_URL } from '../config/api'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from './session'

// 서버 API 공통 호출: 주소, 토큰, 재발급, 오류 처리를 여기서만 한다.

const TIMEOUT = 15_000

/** 서버가 오류로 응답했다. message는 화면에 그대로 보여 줄 수 있다. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

/** 서버에 연결하지 못했거나 응답을 기다리다 시간이 지났다. */
export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('서버에 연결할 수 없습니다.', { cause })
    this.name = 'NetworkError'
  }
}

/** 로그인·재발급 응답 (서버 TokenResponse) */
export interface TokenResponse {
  accessToken: string
  refreshToken: string
  user: UserResponse
}

/** 서버 UserResponse */
export interface UserResponse {
  id: number
  email: string
  name: string
  role: string
  employeeId: string | null
}

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** 쿼리 파라미터. 값이 undefined이거나 빈 문자열이면 보내지 않는다. */
  query?: Record<string, string | number | boolean | undefined>
  /** false면 토큰 없이 보내고, 401이어도 재발급하지 않는다 (로그인 등) */
  auth?: boolean
}

// 로그인·로그아웃할 때마다 바뀐다. 이전 로그인에서 보낸 요청이 새 로그인의 토큰을 쓰거나 지우지 않게 한다.
let login = 0
let refreshing: Promise<string> | null = null
const expiredListeners = new Set<() => void>()

/** 재발급할 수 없어 로그인이 끝났을 때 부른다. */
export function onSessionExpired(listener: () => void): () => void {
  expiredListeners.add(listener)
  return () => { expiredListeners.delete(listener) }
}

export function startSession(tokens: TokenResponse) {
  login++
  refreshing = null
  saveTokens(tokens.accessToken, tokens.refreshToken)
}

/** 이 기기에서 로그인을 끝낸다. 서버에서 폐기할 Refresh 토큰을 돌려준다. */
export async function endSession(): Promise<string | null> {
  // 재발급 중이면 새 토큰을 받은 뒤에 끝내야 그 토큰도 폐기할 수 있다.
  await refreshing?.catch(() => {})
  const token = getRefreshToken()
  login++
  clearTokens()
  return token
}

export async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  if (options.auth === false) return parse<T>(await send(path, options, null))

  const startedAt = login
  const stillCurrent = (token: string) => {
    if (startedAt !== login) throw new ApiError(401, defaultMessage(401))
    return token
  }
  const token = stillCurrent(getAccessToken() ?? await refresh())
  let response = await send(path, options, token)
  if (response.status === 401) {
    stillCurrent(token)
    // 기다리는 동안 다른 요청이 이미 재발급했으면 그 토큰을 쓴다.
    const current = getAccessToken()
    response = await send(path, options, stillCurrent(current && current !== token ? current : await refresh()))
    if (response.status === 401 && startedAt === login) expire()
  }
  return parse<T>(response)
}

/** 동시에 여러 번 불러도 재발급은 한 번만 한다. 서버는 이미 쓴 Refresh 토큰이 다시 오면 토큰을 모두 폐기한다. */
function refresh(): Promise<string> {
  if (!refreshing) {
    const current = requestRefresh().finally(() => {
      if (refreshing === current) refreshing = null
    })
    refreshing = current
  }
  return refreshing
}

async function requestRefresh(): Promise<string> {
  const startedAt = login
  const refreshToken = getRefreshToken()
  try {
    if (!refreshToken) throw new ApiError(401, defaultMessage(401))
    const response = await send('/api/v1/auth/refresh', { method: 'POST', body: { refreshToken } }, null)
    const tokens = await parse<TokenResponse>(response)
    if (startedAt !== login) throw new ApiError(401, defaultMessage(401))
    saveTokens(tokens.accessToken, tokens.refreshToken)
    return tokens.accessToken
  } catch (error) {
    // 연결 실패나 서버 오류는 로그인이 끝난 것이 아니므로 토큰을 남겨 다시 시도할 수 있게 한다.
    if (startedAt === login && error instanceof ApiError && (error.status === 400 || error.status === 401)) expire()
    throw error
  }
}

function expire() {
  login++
  clearTokens()
  expiredListeners.forEach(listener => listener())
}

async function send(path: string, { method = 'GET', body, query }: Options, token: string | null): Promise<Response> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  try {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query ?? {})) if (value !== undefined && value !== '') params.set(key, String(value))
    return await fetch(API_BASE_URL + path + (params.size ? `?${params}` : ''), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    })
  } catch (error) {
    throw new NetworkError(error)
  }
}

async function parse<T>(response: Response): Promise<T> {
  let data: unknown
  try {
    const text = await response.text()
    data = text ? JSON.parse(text) : undefined
  } catch (error) {
    if (response.ok) throw new NetworkError(error)
  }
  if (response.ok) return data as T
  // 서버 오류는 ProblemDetail 형식이고, 401·403은 본문이 없을 수 있다.
  const detail = (data as { detail?: unknown } | null | undefined)?.detail
  throw new ApiError(response.status, typeof detail === 'string' && detail ? detail : defaultMessage(response.status))
}

function defaultMessage(status: number): string {
  if (status === 401) return '로그인이 필요합니다.'
  if (status === 403) return '이 기능을 사용할 권한이 없습니다.'
  if (status >= 500) return '서버에 문제가 생겼습니다.'
  return '요청을 처리하지 못했습니다.'
}
