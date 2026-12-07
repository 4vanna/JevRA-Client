import './resetLegacySamples'
import { readRows } from './standards'
import { groups, type CareerEntries, type Section } from '../config/careerFields'
import { hasCareerRows, isApplied, stageKeys, statusOf, submissionEntries, type CareerStatus, type Processing, type StageStatus, type Submission, type CareerDraft, type CareerRecord } from '../domain/career'

const storageKey = (userId: string) => `jevra.career.direct.${userId}`
const statuses: CareerStatus[] = ['pending', 'revision', 'approved']
// 승인 상태와 처리 상태를 나누기 전에 저장된 값. 읽을 때 승인 완료 + 처리 단계로 바꾼다.
const legacyStatuses = ['graph-error', 'applied']
const stageStatuses: StageStatus[] = ['waiting', 'running', 'done', 'failed', 'skipped']

/** 저장소 값이 화면에서 쓰는 구조와 다르면 조회 실패로 알린다. 저장된 원본은 고치거나 지우지 않는다. */
class CareerStorageError extends Error {
  constructor() {
    super('저장된 경력 데이터의 형식이 올바르지 않습니다.')
    this.name = 'CareerStorageError'
  }
}

type Stored = Record<string, unknown>
const isObject = (value: unknown): value is Stored => typeof value === 'object' && value !== null && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const isSection = (value: unknown): value is Section => isString(value) && (groups as string[]).includes(value)
type RowRef = { group: Section; id: string }
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)
const arrayOf = <T>(value: unknown, check: (item: unknown) => item is T): value is T[] => Array.isArray(value) && value.every(check)
const isRowRef = (value: unknown): value is RowRef => isObject(value) && isSection(value.group) && isString(value.id)
const isRowRefs = (value: unknown) => arrayOf(value, isRowRef)
const isImportInfo = (value: unknown): value is NonNullable<CareerDraft['importInfo']> => isObject(value) && isString(value.name) && typeof value.size === 'number'

function isEntries(value: unknown): value is CareerEntries {
  return isObject(value) && groups.every(group => optional(value[group], rows => Array.isArray(rows) && rows.every(row =>
    isObject(row) && isString(row.id) && isObject(row.values) && Object.values(row.values).every(isString))))
}

const isProcessing = (value: unknown): value is Processing => isObject(value) && isObject(value.stages)
  && stageKeys.every(key => (stageStatuses as unknown[]).includes((value.stages as Stored)[key]))
  && typeof value.retries === 'number'
  && optional(value.retryAllowed, item => typeof item === 'boolean')
  && optional(value.manualRetries, item => typeof item === 'number')
  && optional(value.lastAttemptAt, isString)
  && optional(value.failure, failure => isObject(failure) && (stageKeys as unknown[]).includes(failure.stage) && isString(failure.reason))

function isSubmission(value: unknown): value is Submission {
  if (!isObject(value) || !isString(value.id) || !(value.createdAt === null || isString(value.createdAt))) return false
  const meta = optional(value.status, status => isString(status) && [...statuses, ...legacyStatuses].includes(status))
    && [value.note, value.revisionReason, value.revisionAt, value.levelReason, value.approvedAt, value.approvedBy].every(field => optional(field, isString))
    && optional(value.revisionSeen, item => typeof item === 'boolean') && optional(value.processing, isProcessing)
    && optional(value.template, item => typeof item === 'boolean')
    && optional(value.normalized, isEntries) && optional(value.deletedRows, isRowRefs)
    && optional(value.importInfo, isImportInfo) && optional(value.markdown, isString)
  if (value.kind === 'direct') return meta && isEntries(value.entries)
  return meta && value.kind === 'file' && isString(value.name) && typeof value.size === 'number' && optional(value.extracted, isEntries)
}

/** 12/1 이전 초안의 삭제 요청·확인 필요·이미 등록됨 값은 더 쓰지 않아 읽을 때 버린다. */
function toDraft(value: unknown): CareerDraft {
  if (!isObject(value) || !isEntries(value.entries) || !optional(value.revisionId, isString) || !optional(value.importInfo, isImportInfo)) {
    throw new CareerStorageError()
  }
  const { entries, revisionId, importInfo } = value
  return {
    entries,
    ...(isString(revisionId) ? { revisionId } : {}),
    ...(isImportInfo(importInfo) ? { importInfo } : {}),
  }
}

function readStored(userId: string): Stored {
  const raw = localStorage.getItem(storageKey(userId))
  if (raw === null) return {}
  let stored: unknown
  try { stored = JSON.parse(raw) } catch { throw new CareerStorageError() }
  if (!isObject(stored)) throw new CareerStorageError()
  return stored
}

export function readCareer(userId: string): CareerRecord {
  const stored = readStored(userId)
  if (Object.hasOwn(stored, 'version')) {
    const { version, entries, submissions, registered } = stored
    if (version !== 1 || !isEntries(entries) || !arrayOf(submissions, isSubmission)
      || !optional(registered, isEntries)) throw new CareerStorageError()
    const current = submissions.map(migrateStatus)
    return { entries, submissions: current, registered: isEntries(registered) ? registered : registeredEntries(current) }
  }
  // 버전 정보가 없는 이전 직접 입력 형식은 경력 항목 자체를 저장했다.
  if (!isEntries(stored)) throw new CareerStorageError()
  const entries = pickEntries(stored)
  return {
    entries, registered: {},
    submissions: hasCareerRows(entries) ? [{ id: 'previous-direct', kind: 'direct', createdAt: null, entries }] : [],
  }
}

const pickEntries = (entries: CareerEntries): CareerEntries =>
  Object.fromEntries(groups.flatMap(group => entries[group] ? [[group, entries[group]]] : []))

const stagesWith = (status: StageStatus, overrides: Partial<Processing['stages']> = {}): Processing['stages'] =>
  ({ ...Object.fromEntries(stageKeys.map(key => [key, status])) as Processing['stages'], ...overrides })

/** 이전 형식의 '반영 완료'·'그래프 반영 실패'·처리 정보 없는 '승인 완료'를 승인 완료 + 처리 단계로 바꾼다. */
function migrateStatus(item: Submission): Submission {
  const status: string = item.status ?? 'pending'
  if (status === 'applied') return { ...item, status: 'approved', processing: item.processing ?? { stages: stagesWith('done', { hrReview: 'skipped' }), retries: 0 } }
  if (status === 'graph-error') return { ...item, status: 'approved', processing: item.processing ?? {
    stages: stagesWith('done', { hrReview: 'skipped', graph: 'failed' }), failure: { stage: 'graph', reason: '그래프 서버 연결 오류' }, retries: 0 } }
  if (status === 'approved' && !item.processing) return { ...item, processing: { stages: stagesWith('waiting', { normalize: 'running' }), retries: 0 } }
  return item
}

function registeredEntries(submissions: Submission[]): CareerEntries {
  const applied = submissions.find(isApplied)
  return pickEntries(applied?.normalized ?? (applied ? submissionEntries(applied) : {}))
}

function storeCareer(userId: string, entries: CareerEntries, submissions: Submission[], draft?: CareerDraft | null, registered?: CareerEntries) {
  const previous = readStored(userId)
  const nextDraft = draft === undefined ? previous.draft : draft
  const nextRegistered = registered ?? readCareer(userId).registered
  localStorage.setItem(storageKey(userId), JSON.stringify({ version: 1, entries, submissions, registered: nextRegistered, ...(nextDraft ? { draft: nextDraft } : {}) }))
}

export function readCareerDraft(userId: string): CareerDraft | null {
  const { draft } = readStored(userId)
  return draft === undefined || draft === null ? null : toDraft(draft)
}

export function saveCareerDraft(userId: string, draft: CareerDraft) {
  const record = readCareer(userId)
  storeCareer(userId, record.entries, record.submissions, draft)
}

/** 서버에 제출한 뒤 이 기기의 임시 저장을 지운다. */
export function clearCareerDraft(userId: string) {
  const record = readCareer(userId)
  storeCareer(userId, record.entries, record.submissions, null)
}

/** md 전체 제출을 저장한다. 서버 연동 후에는 승인 전 md를 제출 건 데이터에 두고, HR 전송 때 정식 md로 저장한다. */
export function saveTemplateSubmission(userId: string, draft: CareerDraft & { markdown: string }) {
  const record = readCareer(userId)
  const previous = draft.revisionId ? record.submissions.find(row => row.id === draft.revisionId) : undefined
  if (draft.revisionId && (!previous || statusOf(previous) !== 'revision')) throw new Error('Submission cannot be revised')
  const item: Submission = { id: previous?.id ?? crypto.randomUUID(), kind: 'direct', createdAt: new Date().toISOString(),
    status: 'pending', entries: draft.entries, template: true, markdown: draft.markdown, importInfo: draft.importInfo }
  storeCareer(userId, draft.entries, [item, ...record.submissions.filter(row => row.id !== previous?.id)], null)
}

/** md 전체 제출은 등록 경력을 통째로 바꾸고, 이전 형식 제출은 삭제 요청·추가 행을 등록 경력에 합친다. */
function applyTemplate(userId: string, item: Submission): CareerEntries {
  if (item.markdown !== undefined) return submissionEntries(item)
  const base = structuredClone(readCareer(userId).registered ?? {})
  for (const { group, id } of item.deletedRows ?? []) base[group] = (base[group] ?? []).filter(row => row.id !== id)
  const additions = submissionEntries(item)
  for (const group of groups) {
    if (!additions[group]?.length) continue
    if (group === 'profile') base[group] = additions[group]
    else base[group] = [...(base[group] ?? []), ...additions[group]!]
  }
  return base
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
  if (!revisionId && !hasCareerRows(entries)) {
    storeCareer(userId, entries, readCareer(userId).submissions)
    return
  }
  saveSubmission(userId, { id: crypto.randomUUID(), kind: 'direct', createdAt: new Date().toISOString(), entries, status: 'pending' }, revisionId)
}

export function saveFileSubmission(userId: string, file: File, revisionId?: string) {
  saveSubmission(userId, { id: crypto.randomUUID(), kind: 'file', createdAt: new Date().toISOString(),
    name: file.name, size: file.size, status: 'pending' }, revisionId)
}

function updateSubmission(userId: string, id: string, change: (item: Submission) => Submission, registered?: (item: Submission) => CareerEntries) {
  const { entries, submissions } = readCareer(userId)
  const item = submissions.find(row => row.id === id)
  if (!item) throw new Error('Missing submission')
  if (statusOf(item) !== 'pending') throw new Error('Invalid submission transition')
  const next = change(item)
  storeCareer(userId, entries, submissions.map(row => row.id === id ? next : row), undefined, registered?.(next))
  return next
}

export function requestRevision(userId: string, id: string, reason: string) {
  return updateSubmission(userId, id, item => ({ ...item, status: 'revision', revisionReason: reason, revisionAt: new Date().toISOString(), revisionSeen: false }))
}

/**
 * HR 전송(최종 승인). 실제 정규화·DB·그래프 처리 엔진이 없어 로컬 구현은 처리를 바로 끝내고
 * HR 정규화 검토는 '해당 없음'으로 둔다. 서버 연동 시에는 서버가 단계별 상태를 갱신한다.
 */
export function sendToHr(userId: string, id: string, levelReason: string) {
  return updateSubmission(userId, id, item => ({
    ...item, status: 'approved', levelReason, approvedAt: new Date().toISOString(),
    normalized: normalizeEntries(item.template ? applyTemplate(userId, item) : submissionEntries(item)),
    processing: { stages: stagesWith('done', { hrReview: 'skipped' }), retries: 0 },
  }), item => item.normalized ?? {})
}

/** 다른 창에서 이 사용자의 경력 데이터가 바뀌면 알린다. storage 이벤트는 값을 바꾼 창에는 오지 않는다. */
export function onCareerChange(userId: string, listener: () => void): () => void {
  const handle = (event: StorageEvent) => { if (event.key === storageKey(userId)) listener() }
  window.addEventListener('storage', handle)
  return () => window.removeEventListener('storage', handle)
}

export function markRevisionsSeen(userId: string, ids: string[]) {
  const { entries, submissions } = readCareer(userId)
  storeCareer(userId, entries, submissions.map(row => ids.includes(row.id) ? { ...row, revisionSeen: true } : row))
}

/** HR 재처리는 승인 상태와 md를 바꾸지 않는다. 과거 버전을 다시 처리해 최신 등록 경력을 덮어쓰지 않는다. */
export function updateProcessing(userId: string, id: string, processing: Processing) {
  const record = readCareer(userId)
  const item = record.submissions.find(item => item.id === id)
  if (!item || statusOf(item) !== 'approved') throw new Error('승인된 제출을 찾을 수 없습니다.')
  const next = { ...item, processing }
  const latest = record.submissions.find(item => statusOf(item) === 'approved')
  const registered = latest?.id === id && isApplied(next) ? item.normalized ?? submissionEntries(item) : record.registered
  storeCareer(userId, record.entries, record.submissions.map(item => item.id === id ? next : item), undefined, registered)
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
