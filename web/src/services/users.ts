import { loadDirectory, saveDirectory } from '../mock/directory'
import { directoryAccountIds } from '../mock/accounts'
import { readUserRow, type UserRow } from '../domain/users'
export type { UserRow } from '../domain/users'

export async function getUsers(): Promise<UserRow[]> {
  return structuredClone(loadDirectory())
}

export async function updateUser(id: string, value: UserRow | null): Promise<UserRow[]> {
  const current = loadDirectory()
  if (!current.some(row => row.id === id)) throw new Error('Missing user')
  const updated = value ? readUserRow({ ...value, id }) : null
  const next = updated ? current.map(row => row.id === id ? updated : row) : current.filter(row => row.id !== id)
  saveDirectory(next)
  return structuredClone(next)
}

/** 로그인 사용자의 소속 팀. 서버 `users/me`에 team이 오기 전까지는 HR 사용자 목록에서 찾는다. */
export async function getMyTeam(userId: string): Promise<string | null> {
  const id = Object.hasOwn(directoryAccountIds, userId) ? directoryAccountIds[userId as keyof typeof directoryAccountIds] : userId
  try { return loadDirectory().find(row => row.id === id)?.team || null }
  catch { return null }
}
