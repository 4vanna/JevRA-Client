import type { UserRole } from '../types'

export const ROLE_LABEL: Record<UserRole, string> = { hr: 'HR', pm: 'PM', employee: '일반 구성원', manager: '팀장' }

export type Prefill = { values: string[]; reason: string }

export function profileFields(profile: Prefill | null) {
  return ['소속 팀', '직무', '직무등급', '스킬셋 수준'].map((label, index) =>
    [label, profile?.values[index] ?? '–'] as const,
  )
}
