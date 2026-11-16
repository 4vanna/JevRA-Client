import type { UserRole } from '../types'

export const ROLE_LABEL: Record<UserRole, string> = { hr: 'HR', pm: 'PM', employee: '사원', manager: '상급자' }

const profiles = {
  hr: ['인사팀', 'HR 매니저', 'Pro', 'Lv.3'],
  employee: ['플랫폼팀', 'Software Development', 'Pro', 'Lv.3'],
  manager: ['플랫폼팀', 'Software Development', 'Pro', 'Lv.4'],
  pm: ['서비스개발팀', 'Software Development', 'Pro', 'Lv.3'],
}

type Prefill = { values: string[]; reason: string }
const key = (userId: string) => `jevra.profile.prefill.${userId}`

export function readPrefill(userId: string): Prefill | null {
  try {
    const data = JSON.parse(localStorage.getItem(key(userId)) ?? 'null')
    return Array.isArray(data?.values) && data.values.every((value: unknown) => typeof value === 'string') ? data : null
  } catch { return null }
}

export function savePrefill(userId: string, values: string[], reason: string) {
  localStorage.setItem(key(userId), JSON.stringify({ values, reason }))
}

export function profileFields(role?: UserRole, userId?: string) {
  const values = (userId ? readPrefill(userId)?.values : undefined) ?? (role ? profiles[role] : [])
  return ['소속 팀', '직무', '직무등급', '스킬셋 수준'].map((label, index) =>
    [label, values[index] ?? '–'] as const,
  )
}
