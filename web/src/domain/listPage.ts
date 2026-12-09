export function pageForIndex(index: number, pageSize: number) {
  return Math.floor(Math.max(0, index) / pageSize) + 1
}

/** Cap at the last page. Callers handle lower bounds and URL parsing. */
export function slicePage<T>(rows: T[], page: number, pageSize: number) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const current = Math.min(page, pages)
  return { items: rows.slice((current - 1) * pageSize, current * pageSize), page: current, pages }
}

export function selectPageRow<T extends { id: string }>(rows: T[], id: string | null | undefined) {
  return rows.find(row => row.id === id) ?? rows[0]
}
