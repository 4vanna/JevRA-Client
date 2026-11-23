import './resetLegacySamples'
import catalog from './standards.json'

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
