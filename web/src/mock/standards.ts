import { normalizeStandardText } from '../domain/standardText'
import './resetLegacySamples'
import catalog from '../config/standards.json'
import type { RegisterCategory } from '../config/standards'

export type Category = keyof typeof catalog

export const storageKey = (type: Category) => `jevra.standards.${type}`

export function readRows(type: Category): string[][] {
  const source = catalog[type]
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(type)) ?? '[]')
    if (Array.isArray(saved)) {
      return [...source.rows, ...saved.filter(
        (row): row is string[] => Array.isArray(row) && row.length === source.columns.length
          && row.every(value => typeof value === 'string'),
      )]
    }
  } catch {
    // The example catalog remains readable if browser storage is unavailable.
  }
  return source.rows
}

export function registerStandard(type: RegisterCategory, fields: string[]): string {
  const current = readRows(type)
  if (!fields[0]?.trim() || ((type === 'company' || type === 'skillset') && !fields[1]?.trim())) {
    throw new Error('이름과 필수 항목을 입력해 주세요.')
  }
  if (current.some(row => normalizeStandardText(row[1]) === normalizeStandardText(fields[0]))) {
    throw new Error('같은 이름의 표준이 이미 등록되어 있습니다.')
  }
  const prefix = { company: 'C', skillset: 'SS', project: 'P', skill: 'S', role: 'R', domain: 'D', job: 'J', grade: 'G', team: 'T' }[type]
  const digits = { company: 2, skillset: 2, project: 4, skill: 3, role: 2, domain: 2, job: 2, grade: 1, team: 3 }[type]
  const next = Math.max(0, ...current.map(row => Number(row[0].slice(prefix.length)) || 0)) + 1
  const id = `${prefix}${String(next).padStart(digits, '0')}`
  const added = current.slice(catalog[type].rows.length)
  localStorage.setItem(storageKey(type), JSON.stringify([...added, [id, ...fields]]))
  return id
}
