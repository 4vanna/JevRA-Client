import type { UserRole } from '../types'

export const USER_ROLES: readonly UserRole[] = ['employee', 'manager', 'pm', 'hr']

/** 화면 역할과 서버 역할 이름. 반대 방향도 이 표 하나로 바꾼다. */
export const SERVER_ROLES: Record<UserRole, string> = { hr: 'HR', pm: 'PM', manager: 'TEAM_LEAD', employee: 'EMPLOYEE' }

/** 로그인 뒤, 또는 권한 없는 화면에 왔을 때 가는 역할별 첫 화면 */
export const ROLE_HOME: Record<UserRole, string> = { hr: '/hr', pm: '/pm/graph', employee: '/me', manager: '/manager/review' }

export const fromServerRole = (role: string): UserRole | undefined => USER_ROLES.find(key => SERVER_ROLES[key] === role)

/** 서버 연결 시 teamId·jobId는 표준 ID다. 서버는 팀·직무를 이름이 아니라 ID로 받는다. */
export interface UserRow { id: string; name: string; team: string; teamId?: string | null; job: string; jobId?: string | null; title: string; role: UserRole }
