import { loadDirectory, saveDirectory } from '../mock/directory'
import type { UserRow } from '../domain/users'
export type { UserRow } from '../domain/users'

export async function getUsers(): Promise<UserRow[]> {
  return structuredClone(loadDirectory())
}

export async function updateUser(id: string, value: UserRow | null): Promise<UserRow[]> {
  const current = loadDirectory()
  if (!current.some(row => row.id === id)) throw new Error('Missing user')
  const next = value ? current.map(row => row.id === id ? { ...value, id } : row) : current.filter(row => row.id !== id)
  saveDirectory(next)
  return structuredClone(next)
}
