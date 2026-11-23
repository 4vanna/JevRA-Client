import './resetLegacySamples'

import type { Prefill } from '../domain/profile'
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
