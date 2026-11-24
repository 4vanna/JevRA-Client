import { readPrefill, savePrefill } from '../mock/profile'
import type { Prefill } from '../domain/profile'

export async function getProfile(userId: string): Promise<Prefill | null> {
  return structuredClone(readPrefill(userId))
}

export async function updateProfile(userId: string, values: string[], reason: string): Promise<void> {
  savePrefill(userId, values, reason)
}
