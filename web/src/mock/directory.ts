import './resetLegacySamples'
import { mockUsers, type UserRow } from './index'

const key = 'jevra.hr.directory'

export function loadDirectory(): UserRow[] {
  const saved = localStorage.getItem(key)
  if (!saved) return mockUsers
  const rows: unknown = JSON.parse(saved)
  if (!Array.isArray(rows)) throw new Error('Invalid directory')
  return rows
}

export function saveDirectory(rows: UserRow[]) {
  localStorage.setItem(key, JSON.stringify(rows))
}
