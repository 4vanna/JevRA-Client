import type { UserRole } from '../types'

export const USER_ROLES: readonly UserRole[] = ['employee', 'manager', 'pm', 'hr']

/** 화면 역할과 서버 역할 이름. 반대 방향도 이 표 하나로 바꾼다. */
export const SERVER_ROLES: Record<UserRole, string> = { hr: 'HR', pm: 'PM', manager: 'TEAM_LEAD', employee: 'EMPLOYEE' }

export const fromServerRole = (role: string): UserRole | undefined => USER_ROLES.find(key => SERVER_ROLES[key] === role)

/** 서버 연결 시 teamId·jobId는 표준 ID다. 서버는 팀·직무를 이름이 아니라 ID로 받는다. */
export interface UserRow { id: string; name: string; team: string; teamId?: string | null; job: string; jobId?: string | null; title: string; role: UserRole }

/** 이전 PM 권한 데이터는 읽을 때 변환하고, 이후 저장부터 role만 사용한다. */
export function readUserRow(value: unknown): UserRow {
  if (!value || typeof value !== 'object') throw new Error('Invalid user')
  const row = value as Record<string, unknown>
  const { id, name, team, job, title } = row
  if (![id, name, team, job, title].every(field => typeof field === 'string') || !id) {
    throw new Error('Invalid user')
  }
  const role = row.role === undefined && typeof row.pm === 'boolean'
    ? row.pm ? 'pm' : 'employee'
    : row.role
  if (!USER_ROLES.includes(role as UserRole)) throw new Error('Invalid user role')
  const optionalId = (value: unknown) => typeof value === 'string' ? value : null
  return { id, name, team, teamId: optionalId(row.teamId), job, jobId: optionalId(row.jobId), title, role } as UserRow
}
