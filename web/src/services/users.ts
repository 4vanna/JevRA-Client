import { loadDirectory, saveDirectory } from '../mock/directory'
import { USE_MOCK_AUTH } from '../config/api'
import { fromServerRole, readUserRow, SERVER_ROLES, type UserRow } from '../domain/users'
import { apiFetch, apiFetchAll, type NamedRef } from './api'
export type { UserRow } from '../domain/users'

/** 서버 AdminUserItem */
interface AdminUser {
  userId: number
  name: string
  role: string
  team: NamedRef | null
  job: NamedRef | null
  position: string | null
}

function toUserRow({ userId, name, role, team, job, position }: AdminUser): UserRow {
  const screenRole = fromServerRole(role)
  if (!screenRole) throw new Error(`Unknown role: ${role}`)
  return { id: String(userId), name, team: team?.name ?? '', teamId: team?.id ?? null, job: job?.name ?? '', jobId: job?.id ?? null, title: position ?? '', role: screenRole }
}

export async function getUsers(): Promise<UserRow[]> {
  if (USE_MOCK_AUTH) return structuredClone(loadDirectory())
  return (await apiFetchAll<AdminUser>('/api/v1/admin/users')).map(toUserRow)
}

/**
 * 바뀐 항목만 서버에 보낸다. 팀·직무를 보내면 서버가 소속 이력을 새로 만들기 때문이다. next가 null이면 삭제한다.
 * 비운 팀·직무·직책은 빈 문자열로 보낸다. 서버는 빈 문자열이면 값을 지우고, 항목이 없으면 그대로 둔다.
 * 목록은 다시 받지 않는다. 화면이 필요할 때 getUsers로 다시 읽는다.
 */
export async function updateUser(current: UserRow, next: UserRow | null): Promise<void> {
  if (USE_MOCK_AUTH) return updateLocalUser(current.id, next)
  const path = `/api/v1/admin/users/${encodeURIComponent(current.id)}`
  if (!next) {
    await apiFetch<void>(path, { method: 'DELETE' })
  } else {
    const changes: Record<string, string> = {}
    if (next.role !== current.role) changes.role = SERVER_ROLES[next.role]
    // 이름은 골랐는데 ID를 못 찾으면 보내지 않고 알린다(빼고 보내면 저장된 척만 한다).
    const standardId = (label: string, name: string, id?: string | null) => {
      if (!name) return ''
      if (!id) throw new Error(`${label} ID를 찾지 못해 저장하지 않았어요. 목록을 다시 불러와 주세요.`)
      return id
    }
    if (next.team !== current.team || next.teamId !== current.teamId) changes.teamId = standardId('팀', next.team, next.teamId)
    if (next.job !== current.job || next.jobId !== current.jobId) changes.jobId = standardId('직무', next.job, next.jobId)
    if (next.title.trim() !== current.title) changes.position = next.title.trim()
    if (Object.keys(changes).length) await apiFetch<AdminUser>(path, { method: 'PATCH', body: changes })
  }
}

function updateLocalUser(id: string, value: UserRow | null) {
  const current = loadDirectory()
  if (!current.some(row => row.id === id)) throw new Error('Missing user')
  const updated = value ? readUserRow({ ...value, id }) : null
  const next = updated ? current.map(row => row.id === id ? updated : row) : current.filter(row => row.id !== id)
  saveDirectory(next)
}
