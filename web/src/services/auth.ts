import { API_BASE_URL, USE_MOCK_AUTH } from '../config/api'
import { login as mockLogin } from '../mock/auth'
import type { User } from '../types'
import { fromServerRole } from '../domain/users'
import { ApiError, apiFetch, endSession, startSession, type TokenResponse, type UserResponse } from './api'
import { getRefreshToken } from './session'

function toUser({ id, name, role, employeeId, team }: UserResponse): User {
  const screenRole = fromServerRole(role)
  if (!screenRole) throw new Error(`Unknown role: ${role}`)
  // 화면 데이터는 구성원 ID(예: V072) 기준이다. 연결되지 않은 계정만 계정 번호를 쓴다.
  return { id: employeeId ?? String(id), name, role: screenRole, team: team?.name ?? null }
}

/** 로그인. 이메일이나 비밀번호가 틀리면 ApiError(401), 연결하지 못하면 NetworkError */
export async function login(email: string, password: string): Promise<User> {
  if (USE_MOCK_AUTH) {
    const user = await mockLogin(email, password)
    if (!user) throw new ApiError(401, '테스트 계정이 아닙니다.')
    return user
  }
  const tokens = await apiFetch<TokenResponse>('/api/v1/auth/login', {
    method: 'POST', auth: false, body: { email: email.trim(), password },
  })
  const user = toUser(tokens.user)
  startSession(tokens)
  return user
}

// ---- Slack 로그인 (서버 README "Slack 로그인 연동", JevRA-Server #166·#175). HR이 미리 등록한 계정만 로그인된다 ----
export type SlackConfig = { enabled: boolean; clientId: string | null; teamId: string | null }
const SLACK_PENDING = 'jevra.slack.pending'   // 인가 화면을 연 요청의 state·nonce·redirectUri (콜백에서 한 번 쓰고 지움)
export const SLACK_CALLBACK = '/auth/slack/callback'

/** Electron 앱은 Slack 인가 화면을 기본 브라우저로 열고 jevra:// 딥링크로 돌아온다 (electron/main.ts, services/deepLink.ts) */
export const isElectron = () => typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron')

/** 서버에 Slack 로그인이 켜져 있으면 설정, 아니면(꺼짐·목업·연결 실패) null → 버튼을 숨긴다 */
export async function getSlackConfig(): Promise<SlackConfig | null> {
  if (USE_MOCK_AUTH) return null
  const config = await apiFetch<SlackConfig>('/api/v1/auth/slack/config', { auth: false }).catch(() => null)
  return config?.enabled && config.clientId ? config : null
}

/** 돌아올 주소. 서버·Slack App 양쪽에 등록된 값이어야 한다. Electron = 서버 중계 페이지(jevra:// 로 넘김, JevRA-Server #179), 웹 = 이 개발 서버 */
export const slackRedirectUri = () => `${isElectron() ? API_BASE_URL : location.origin}${SLACK_CALLBACK}`

/** Slack 인가 화면 주소. state·nonce 를 새로 만들어 보관한다 */
export function slackAuthorizeUrl(config: SlackConfig, redirectUri: string): string {
  const state = crypto.randomUUID(), nonce = crypto.randomUUID()
  sessionStorage.setItem(SLACK_PENDING, JSON.stringify({ state, nonce, redirectUri }))
  const query = new URLSearchParams({ response_type: 'code', scope: 'openid email profile', client_id: config.clientId!,
    redirect_uri: redirectUri, state, nonce, ...(config.teamId ? { team: config.teamId } : {}) })
  return `https://slack.com/openid/connect/authorize?${query}`
}

/** Slack 이 돌려보낸 콜백 주소 → 토큰 발급. state 가 보관한 값과 다르면 서버에 보내지 않는다.
 *  서버 오류: 400 등록 안 된 redirectUri · 401 잘못된 code·nonce·비활성 계정 · 403 다른 워크스페이스·미등록 이메일 · 409 다른 Slack 계정과 연결됨 · 503 미설정 */
export async function loginWithSlack(callbackUrl: string): Promise<User> {
  const params = new URL(callbackUrl).searchParams
  const saved = JSON.parse(sessionStorage.getItem(SLACK_PENDING) ?? 'null') as { state: string; nonce: string; redirectUri: string } | null
  const expired = new ApiError(401, 'Slack 로그인 요청이 만료되었습니다. 다시 시도해 주세요.')
  // 이전 요청의 콜백이 늦게 오면 지금 진행 중인 요청을 지우지 않는다. state 가 맞는 콜백만 보관한 요청을 (성공·실패 모두) 한 번 쓴다.
  if (!saved || params.get('state') !== saved.state) throw expired
  sessionStorage.removeItem(SLACK_PENDING)
  if (params.get('error')) throw new ApiError(401, 'Slack 로그인이 취소되었습니다.')
  const code = params.get('code')
  if (!code) throw expired
  const tokens = await apiFetch<TokenResponse>('/api/v1/auth/slack', {
    method: 'POST', auth: false, body: { code, redirectUri: saved.redirectUri, nonce: saved.nonce },
  })
  const user = toUser(tokens.user)
  startSession(tokens)
  return user
}

/** 이 기기에서는 항상 로그아웃한다. 서버에 연결하지 못하면 서버의 Refresh 토큰은 만료될 때까지 남는다. */
export async function logout(): Promise<void> {
  const refreshToken = await endSession()
  if (!refreshToken) return
  await apiFetch<void>('/api/v1/auth/logout', { method: 'POST', auth: false, body: { refreshToken } }).catch(() => {})
}

export async function getMe(): Promise<User> {
  return toUser(await apiFetch<UserResponse>('/api/v1/users/me'))
}

/** 새로고침 전에 로그인한 상태였는지 */
export const hasSession = () => !USE_MOCK_AUTH && getRefreshToken() !== null

export { onSessionExpired } from './api'
