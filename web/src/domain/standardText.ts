export function normalizeStandardText(value: string): string {
  return value.trim().normalize('NFKC').toLowerCase()
}
