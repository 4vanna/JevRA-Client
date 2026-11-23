import './resetLegacySamples'
import { readRows } from './standards'
import { groups, type CareerEntries } from '../config/careerFields'
import { statusOf, submissionEntries, type CareerStatus, type Submission } from '../domain/career'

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

export function readCareer(userId: string): { entries: CareerEntries; submissions: Submission[] } {
  const raw = localStorage.getItem(storageKey(userId))
  const stored = JSON.parse(raw ?? '{}')
  if (stored?.version === 1 && Array.isArray(stored.submissions)) {
    return { entries: parseEntries(stored.entries), submissions: stored.submissions }
  }
  const entries = parseEntries(stored)
  const hasEntries = Object.values(entries).some(rows => rows.length)
  return {
    entries,
    submissions: hasEntries ? [{ id: 'previous-direct', kind: 'direct', createdAt: null, entries }] : [],
  }
}

function storeCareer(userId: string, entries: CareerEntries, submissions: Submission[]) {
  localStorage.setItem(storageKey(userId), JSON.stringify({ version: 1, entries, submissions }))
}

function saveSubmission(userId: string, item: Submission, revisionId?: string) {
  const { entries, submissions } = readCareer(userId)
  const previous = revisionId ? submissions.find(row => row.id === revisionId) : undefined
  if (revisionId && (!previous || statusOf(previous) !== 'revision' || previous.kind !== item.kind)) {
    throw new Error('Submission cannot be revised')
  }
  const next = [{ ...item, id: previous?.id ?? item.id }, ...submissions.filter(row => row.id !== previous?.id)]
  storeCareer(userId, item.kind === 'direct' ? item.entries : entries, next)
}

export function saveDirectCareer(userId: string, entries: CareerEntries, revisionId?: string) {
  if (!revisionId && !Object.values(entries).some(rows => rows.length)) {
    storeCareer(userId, entries, readCareer(userId).submissions)
    return
  }
  saveSubmission(userId, { id: crypto.randomUUID(), kind: 'direct', createdAt: new Date().toISOString(), entries, status: 'pending' }, revisionId)
}

export function saveFileSubmission(userId: string, file: File, revisionId?: string) {
  saveSubmission(userId, { id: crypto.randomUUID(), kind: 'file', createdAt: new Date().toISOString(),
    name: file.name, size: file.size, status: 'pending' }, revisionId)
}

export function transitionSubmission(userId: string, id: string, status: CareerStatus, note?: string) {
  const { entries, submissions } = readCareer(userId)
  const item = submissions.find(row => row.id === id)
  if (!item) throw new Error('Missing submission')
  const current = statusOf(item)
  const allowed: Partial<Record<CareerStatus, CareerStatus[]>> = {
    pending: ['revision', 'approved'], approved: ['applied', 'graph-error'], 'graph-error': ['applied'],
  }
  if (!allowed[current]?.includes(status)) throw new Error('Invalid submission transition')
  const normalized = status === 'applied' ? normalizeEntries(submissionEntries(item)) : item.normalized
  const next = { ...item, status, note: note ?? item.note, normalized }
  storeCareer(userId, entries, submissions.map(row => row.id === id ? next : row))
  return next
}

function normalizeEntries(entries: CareerEntries): CareerEntries {
  const clean = (value: string) => value.normalize('NFKC').trim().replace(/[ \t]+/g, ' ')
  const aliases = new Map<string, string>()
  for (const [, name, legalName, abbreviation] of readRows('company')) {
    for (const value of [name, legalName, abbreviation]) {
      if (value) aliases.set(clean(value).toLowerCase(), name)
    }
  }
  const result: CareerEntries = {}
  for (const group of groups) {
    if (!entries[group]) continue
    result[group] = entries[group].map(entry => ({
      ...entry,
      values: Object.fromEntries(Object.entries(entry.values).map(([label, value]) => {
        const normalized = clean(value)
        return [label, label === '고객사' ? aliases.get(normalized.toLowerCase()) ?? normalized : normalized]
      })),
    }))
  }
  return result
}
