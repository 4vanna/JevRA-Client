import { groups, type CareerEntries } from './careerFields'

type SubmissionMeta = { id: string; createdAt: string | null }
type DirectSubmission = SubmissionMeta & { kind: 'direct'; entries: CareerEntries }
type FileSubmission = SubmissionMeta & { kind: 'file'; name: string; size: number }
type Submission = DirectSubmission | FileSubmission

const storageKey = (userId: string) => `jevra.career.direct.${userId}`

function parseEntries(source: unknown): CareerEntries {
  if (!source || typeof source !== 'object') return {}
  const entries: CareerEntries = {}
  for (const group of groups) {
    const rows = (source as Record<string, unknown>)[group]
    if (Array.isArray(rows)) {
      entries[group] = rows.filter(row => typeof row?.id === 'string' && row.values
        && typeof row.values === 'object' && Object.values(row.values).every(value => typeof value === 'string'))
    }
  }
  return entries
}

export function loadCareer(userId: string): { entries: CareerEntries; submissions: Submission[] } {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}')
    if (stored?.version === 1 && Array.isArray(stored.submissions)) {
      return { entries: parseEntries(stored.entries), submissions: stored.submissions }
    }
    // Earlier versions stored only the most recently submitted direct entry.
    const entries = parseEntries(stored)
    const hasEntries = Object.values(entries).some(rows => rows.length)
    return {
      entries,
      submissions: hasEntries ? [{ id: 'previous-direct', kind: 'direct', createdAt: null, entries }] : [],
    }
  } catch {
    return { entries: {}, submissions: [] }
  }
}

function storeCareer(userId: string, entries: CareerEntries, submissions: Submission[]) {
  localStorage.setItem(storageKey(userId), JSON.stringify({ version: 1, entries, submissions }))
}

export function saveDirectCareer(userId: string, entries: CareerEntries) {
  const { submissions } = loadCareer(userId)
  const hasEntries = Object.values(entries).some(rows => rows.length)
  if (hasEntries) {
    submissions.unshift({ id: crypto.randomUUID(), kind: 'direct', createdAt: new Date().toISOString(), entries })
  }
  storeCareer(userId, entries, submissions)
}

export function saveFileSubmission(userId: string, file: File) {
  const { entries, submissions } = loadCareer(userId)
  storeCareer(userId, entries, [
    { id: crypto.randomUUID(), kind: 'file', createdAt: new Date().toISOString(), name: file.name, size: file.size },
    ...submissions,
  ])
}
