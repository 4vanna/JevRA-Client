import type { UserRole } from '../types'

export const ROLE_LABEL: Record<UserRole, string> = { hr: 'HR', pm: 'PM', employee: '사원', manager: '상급자' }

const profiles = {
  hr: ['인사팀', 'HR 매니저', 'Pro', 'Lv.3'],
  pm: ['서비스개발팀', 'Software Development', 'Pro', 'Lv.3'],
}

export function profileFields(role?: UserRole) {
  const values = role === 'hr' || role === 'pm' ? profiles[role] : []
  return ['소속 팀', '직무', '직무등급', '스킬셋 수준'].map((label, index) =>
    [label, values[index] ?? '–'] as const,
  )
}
