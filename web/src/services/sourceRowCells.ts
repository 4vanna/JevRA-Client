export function sourceRowCells(cells: Record<string, unknown> | null | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(cells ?? {}).map(([key, value]) => [key, value == null ? '' : String(value)]))
}
