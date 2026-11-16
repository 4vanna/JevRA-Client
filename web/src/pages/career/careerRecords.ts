import { readRows } from '../../mock/standards'
import { groups, type CareerEntries } from './careerFields'

export type CareerStatus = 'pending' | 'revision' | 'approved' | 'graph-error' | 'applied'
type SubmissionMeta = { id: string; createdAt: string | null; status?: CareerStatus; note?: string; normalized?: CareerEntries }
type DirectSubmission = SubmissionMeta & { kind: 'direct'; entries: CareerEntries }
type FileSubmission = SubmissionMeta & { kind: 'file'; name: string; size: number; extracted?: CareerEntries }
export type Submission = DirectSubmission | FileSubmission

export const careerStatusLabels: Record<CareerStatus, string> = {
  pending: '승인 대기', revision: '보완 요청', approved: '승인 완료', 'graph-error': '그래프 반영 실패', applied: '반영 완료',
}
export const statusOf = (item: Submission): CareerStatus => item.status ?? 'pending'
export const submissionEntries = (item: Submission) => item.kind === 'direct' ? item.entries : item.extracted ?? {}
export const submissionTitle = (item: Submission) => item.kind === 'file' ? item.name
  : item.entries.projects?.[0]?.values['프로젝트명'] || '경력 직접 입력'

const storageKey = (userId: string) => `jevra.career.direct.${userId}`
const seededDirect: CareerEntries = { projects: [{ id: 'demo-project', values: {
  프로젝트명: '차세대 구축', 고객사: '한빛은행', 도메인: '제1금융', '수행 역할': '백엔드 개발',
  시작일: '2024-04-01', 종료일: '2024-09-30', '프로젝트 사용 기술': 'Spring, Java',
  '고객 커버 범위': '계정계 API', '주요성과 및 수행 내용': '계정계 API 응답 개선 및 테스트 자동화',
} }] }
const seededFile: CareerEntries = { projects: [{ id: 'demo-file-project', values: {
  프로젝트명: '데이터 플랫폼 운영', 고객사: '사내', 도메인: '통신', '수행 역할': '데이터 엔지니어링',
  시작일: '2025-01-01', 종료일: '2025-10-31', '프로젝트 사용 기술': 'Python, SQL',
  '고객 커버 범위': '데이터 적재·운영', '주요성과 및 수행 내용': '파이프라인 운영 및 적재 안정화',
} }] }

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
  if (!raw && userId === 'employee') {
    return { entries: seededDirect, submissions: [
      { id: 'demo-direct', kind: 'direct', createdAt: null, entries: seededDirect, status: 'pending' },
    ] }
  }
  if (!raw && userId === 'pm') {
    return { entries: {}, submissions: [
      { id: 'demo-file', kind: 'file', createdAt: null, name: 'V0012_경력기술서.docx', size: 205824, extracted: seededFile, status: 'pending' },
    ] }
  }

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

export function loadCareer(userId: string) {
  try { return readCareer(userId) } catch { return { entries: {}, submissions: [] } }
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

export function appliedProjects(userId: string) {
  return loadCareer(userId).submissions.flatMap(submission => statusOf(submission) === 'applied'
    ? (submission.normalized?.projects ?? []).map(entry => ({ ...entry, submissionId: submission.id }))
    : [])
}
