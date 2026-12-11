import { API_BASE_URL } from '../config/api'
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from './session'

// 서버 API 공통 호출: 주소, 토큰, 재발급, 오류 처리를 여기서만 한다.

const TIMEOUT = 15_000

/**
 * 서버가 오류로 응답했다. message는 화면에 그대로 보여 줄 수 있다. code는 서버 오류 종류(예: CANNOT_DELETE_SELF)다.
 * details는 오류와 함께 온 나머지 값(예: 겹친 표준의 existingStandardId)이다.
 */
export class ApiError extends Error {
  readonly status: number
  readonly code?: string
  readonly details: Record<string, unknown>

  constructor(status: number, message: string, code?: string, details: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

/** 서버에 연결하지 못했거나, 응답을 기다리다 시간이 지났거나, 화면이 요청을 취소했다. */
export class NetworkError extends Error {
  readonly timedOut: boolean

  constructor(cause: unknown) {
    const name = typeof cause === 'object' && cause !== null && 'name' in cause ? (cause as { name?: unknown }).name : undefined
    // AbortError는 화면이 스스로 취소한 요청이다(시간 초과는 TimeoutError)
    const timedOut = name === 'TimeoutError'
    super(timedOut ? '응답 시간이 초과되었습니다.' : name === 'AbortError' ? '요청을 취소했습니다.' : '서버에 연결할 수 없습니다.', { cause })
    this.name = 'NetworkError'
    this.timedOut = timedOut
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
  /** HR이 지정한 현재 팀. 구성원과 연결되지 않았거나 팀이 없으면 null */
  team?: NamedRef | null
}

/** 서버의 ID·이름 쌍 (팀, 직무 등) */
export interface NamedRef {
  id: string
  name: string
}

/** 서버 목록 응답 */
export interface Page<T> {
  items: T[]
  page: number
  size: number
  totalElements: number
}

type Query = Record<string, string | number | null | undefined>

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  /** JSON 으로 보낼 값, 또는 파일을 담은 FormData */
  body?: unknown
  /** false면 토큰 없이 보내고, 401이어도 재발급하지 않는다 (로그인 등) */
  auth?: boolean
  /** 주소 뒤에 붙일 검색 조건. 값이 없는 항목은 빼고 보낸다. */
  query?: Query
  /** 요청 제한 시간(ms). 지정하지 않으면 기본 15초를 쓴다. */
  timeoutMs?: number
  signal?: AbortSignal
}

// 로그인·로그아웃할 때마다 바뀐다. 이전 로그인에서 보낸 요청이 새 로그인의 토큰을 쓰거나 지우지 않게 한다.
let login = 0
export const getSessionRevision = () => login
type RefreshTask = {
  access: Promise<string>
  /** 재발급이 서버에서 새 Refresh 토큰을 받았으면 그 토큰(세션이 이미 끝나 저장하지 못한 경우에도 이전 토큰만 폐기하기 위해) */
  refreshToken: Promise<string | null>
}
let refreshing: RefreshTask | null = null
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

/** 이 기기에서 로그인을 즉시 끝낸다. 서버에서 폐기할 이전 세션의 Refresh 토큰을 돌려준다. */
export async function endSession(): Promise<string | null> {
  const inflight = refreshing
  const token = getRefreshToken()
  // 로컬 세션은 즉시 종료해, 로그아웃 정리 중 다시 로그인해도 새 토큰을 지우거나 폐기하지 않게 한다.
  login++
  refreshing = null
  clearTokens()
  if (inflight) {
    // 재발급 중이었다면 서버가 새로 발급한 이전 세션의 토큰을 받아 그 토큰만 폐기한다.
    const rotated = await inflight.refreshToken
    return rotated ?? token
  }
  return token
}

export async function apiFetch<T>(path: string, options: Options = {}): Promise<T> {
  options.signal?.throwIfAborted()
  if (options.auth === false) return parse<T>(await send(path, options, null))

  const startedAt = login
  const stillCurrent = (token: string) => {
    if (startedAt !== login) throw new ApiError(401, defaultMessage(401))
    return token
  }
  const token = stillCurrent(getAccessToken() ?? await refresh())
  let response = await send(path, options, token)
  if (response.status === 401) {
    options.signal?.throwIfAborted()
    stillCurrent(token)
    // 기다리는 동안 다른 요청이 이미 재발급했으면 그 토큰을 쓴다.
    const current = getAccessToken()
    response = await send(path, options, stillCurrent(current && current !== token ? current : await refresh()))
    if (response.status === 401 && startedAt === login) expire()
  }
  return parse<T>(response)
}

const ALL_PAGE_SIZE = 100

/** 목록을 마지막 페이지까지 모두 받는다. 서버의 한 페이지 최대 크기는 100이다. */
export async function apiFetchAll<T>(path: string, query: Query = {}): Promise<T[]> {
  const startedAt = login
  const fetchPage = async (page: number) => {
    if (startedAt !== login) throw new ApiError(401, defaultMessage(401))
    return apiFetch<Page<T>>(path, { query: { ...query, page, size: ALL_PAGE_SIZE } })
  }
  const first = await fetchPage(0)
  if (!first.items.length || first.items.length >= first.totalElements) return first.items
  const size = first.size > 0 ? first.size : ALL_PAGE_SIZE
  const remaining = Math.ceil(first.totalElements / size) - 1
  const pages = Array.from({ length: remaining }, (_, index) => fetchPage(index + 1).then(
    value => ({ value }),
    (error: unknown) => ({ error }),
  ))

  // 요청은 동시에 시작하고 결과는 페이지 순서대로 처리한다. 앞 페이지의 오류를 먼저 알린다.
  const items = [...first.items]
  for (let page = 1; ; page++) {
    const pending = pages[page - 1]
    // 조회 중 전체 건수가 늘어나면 미리 요청한 범위를 넘어 계속 읽는다.
    const result = pending ? await pending : { value: await fetchPage(page) }
    if ('error' in result) throw result.error
    const { items: next, totalElements } = result.value
    items.push(...next)
    if (!next.length || items.length >= totalElements) return items
  }
}

/** 동시에 여러 번 불러도 재발급은 한 번만 한다. 서버는 이미 쓴 Refresh 토큰이 다시 오면 토큰을 모두 폐기한다. */
function refresh(): Promise<string> {
  if (!refreshing) {
    const current = requestRefresh()
    const clear = () => { if (refreshing === current) refreshing = null }
    current.access.then(clear, clear)
    refreshing = current
  }
  return refreshing.access
}

function requestRefresh(): RefreshTask {
  const startedAt = login
  const refreshToken = getRefreshToken()
  let resolveIssued!: (token: string | null) => void
  const issued = new Promise<string | null>(resolve => { resolveIssued = resolve })

  const access = (async () => {
    try {
      if (!refreshToken) throw new ApiError(401, defaultMessage(401))
      const response = await send('/api/v1/auth/refresh', { method: 'POST', body: { refreshToken } }, null)
      const tokens = await parse<TokenResponse>(response)
      resolveIssued(tokens.refreshToken)
      if (startedAt !== login) throw new ApiError(401, defaultMessage(401))
      saveTokens(tokens.accessToken, tokens.refreshToken)
      return tokens.accessToken
    } catch (error) {
      resolveIssued(null)
      // 연결 실패나 서버 오류는 로그인이 끝난 것이 아니므로 토큰을 남겨 다시 시도할 수 있게 한다.
      if (startedAt === login && error instanceof ApiError && (error.status === 400 || error.status === 401)) expire()
      throw error
    }
  })()

  return { access, refreshToken: issued }
}

function expire() {
  login++
  clearTokens()
  expiredListeners.forEach(listener => listener())
}

function withQuery(path: string, query: Query = {}): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value))
  }
  const search = params.toString()
  return search ? `${path}?${search}` : path
}

async function send(path: string, { method = 'GET', body, query, timeoutMs, signal }: Options, token: string | null): Promise<Response> {
  // 파일(FormData)은 그대로 보낸다. Content-Type 은 브라우저가 경계(boundary)까지 넣어 정한다.
  const form = typeof FormData !== 'undefined' && body instanceof FormData
  const headers: Record<string, string> = {}
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  const timeout = AbortSignal.timeout(timeoutMs ?? TIMEOUT)
  try {
    return await fetch(API_BASE_URL + withQuery(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : form ? body as FormData : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    })
  } catch (error) {
    throw new NetworkError(error)
  }
}

// 서버 오류(ProblemDetail)의 기본 칸. 나머지는 ApiError.details로 넘긴다.
const PROBLEM_FIELDS = new Set(['type', 'title', 'status', 'detail', 'instance', 'code'])

async function parse<T>(response: Response): Promise<T> {
  let text = ''
  try { text = await response.text() } catch (error) {
    if (response.ok) throw new NetworkError(error)
  }
  let data: unknown
  try { data = text ? JSON.parse(text) : undefined } catch {
    // 응답은 왔지만 JSON이 아니다(중계 서버의 HTML 안내 등). 연결 실패와 구분해 알린다
    if (response.ok) throw new ApiError(response.status, '서버 응답을 읽지 못했습니다.', 'INVALID_RESPONSE')
  }
  if (response.ok) return data as T
  // 서버 오류는 ProblemDetail 형식이고, 401·403은 본문이 없을 수 있다.
  const body = (data ?? {}) as Record<string, unknown>
  const { detail, code } = body
  const details = Object.fromEntries(Object.entries(body).filter(([key]) => !PROBLEM_FIELDS.has(key)))
  throw new ApiError(response.status, typeof detail === 'string' && detail ? detail : defaultMessage(response.status),
    typeof code === 'string' && code ? code : undefined, details)
}

function defaultMessage(status: number): string {
  if (status === 401) return '로그인이 필요합니다.'
  if (status === 403) return '이 기능을 사용할 권한이 없습니다.'
  if (status >= 500) return '서버에 문제가 생겼습니다.'
  return '요청을 처리하지 못했습니다.'
}
