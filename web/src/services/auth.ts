import { USE_MOCK_AUTH } from '../config/api'
import { login as mockLogin } from '../mock/auth'
import type { User, UserRole } from '../types'
import { ApiError, apiFetch, endSession, startSession, type TokenResponse, type UserResponse } from './api'
import { getRefreshToken } from './session'

const ROLES: Record<string, UserRole> = { HR: 'hr', PM: 'pm', TEAM_LEAD: 'manager', EMPLOYEE: 'employee' }

function toUser({ id, name, role, employeeId }: UserResponse): User {
  if (!Object.hasOwn(ROLES, role)) throw new Error(`Unknown role: ${role}`)
  // 화면 데이터는 구성원 ID(예: V072) 기준이다. 연결되지 않은 계정만 계정 번호를 쓴다.
  return { id: employeeId ?? String(id), name, role: ROLES[role] }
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

/** 가입할 수 있는 회사 이메일(sk.com)인지. 서버도 같은 규칙으로 다시 확인한다. */
export const isCompanyEmail = (email: string) => /^[^\s@]+@sk\.com$/i.test(email.trim())

export type SignupRole = 'EMPLOYEE' | 'TEAM_LEAD' | 'PM' | 'HR'

/** 회원가입. 토큰은 주지 않으므로 가입 후 다시 로그인한다. 이미 가입된 이메일이면 ApiError(409) */
export async function signup(form: { name: string; email: string; password: string; role: SignupRole }): Promise<void> {
  if (USE_MOCK_AUTH) return // 테스트 로그인은 정해진 계정만 쓰므로 가입한 계정으로는 로그인할 수 없다.
  await apiFetch<UserResponse>('/api/v1/auth/signup', {
    method: 'POST', auth: false, body: { ...form, name: form.name.trim(), email: form.email.trim() },
  })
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
