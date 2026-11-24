import { loadDirectory, saveDirectory } from '../mock/directory'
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
