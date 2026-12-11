import { groups, type CareerEntries } from '../config/careerFields'
import type { CareerDraft } from '../domain/career'

const careerStorageKey = (userId: string) => `jevra.career.direct.${userId}`

/** 저장된 초안이 화면에서 쓰는 구조와 다르다. 읽을 때는 초안이 없는 것으로 보고, 저장된 원본은 다음 저장 전까지 고치거나 지우지 않는다. */
class CareerStorageError extends Error {
  constructor() {
    super('저장된 경력 데이터의 형식이 올바르지 않습니다.')
    this.name = 'CareerStorageError'
  }
}

type Stored = Record<string, unknown>
const isObject = (value: unknown): value is Stored => typeof value === 'object' && value !== null && !Array.isArray(value)
const isString = (value: unknown): value is string => typeof value === 'string'
const optional = (value: unknown, check: (value: unknown) => boolean) => value === undefined || check(value)
const isImportInfo = (value: unknown): value is NonNullable<CareerDraft['importInfo']> => isObject(value) && isString(value.name) && typeof value.size === 'number'

function isEntries(value: unknown): value is CareerEntries {
  return isObject(value) && groups.every(group => optional(value[group], rows => Array.isArray(rows) && rows.every(row =>
    isObject(row) && isString(row.id) && isObject(row.values) && Object.values(row.values).every(isString))))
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
  const raw = localStorage.getItem(careerStorageKey(userId))
  if (raw === null) return {}
  let stored: unknown
  try { stored = JSON.parse(raw) } catch { return {} }
  // 읽을 수 없는 값은 비어 있는 것으로 본다. 다음 임시 저장이 새 값으로 덮어쓴다
  return isObject(stored) ? stored : {}
}

/** 초안을 읽지 못하면(깨진 값, 막힌 저장소) 초안 없이 경력 입력을 열 수 있도록 null을 돌려준다. */
export function readCareerDraft(userId: string): CareerDraft | null {
  try {
    const { draft } = readStored(userId)
    return draft === undefined || draft === null ? null : toDraft(draft)
  } catch {
    return null
  }
}

export function saveCareerDraft(userId: string, draft: CareerDraft) {
  const key = careerStorageKey(userId)
  const stored = readStored(userId)
  // 이전 버전에서 같은 키에 보관했던 경력 데이터도 그대로 둔다.
  localStorage.setItem(key, JSON.stringify({ version: 1, entries: {}, submissions: [], registered: {}, ...stored, draft }))
}

/** 서버에 제출한 뒤 이 기기의 임시 저장을 지운다. */
export function clearCareerDraft(userId: string) {
  const stored = readStored(userId)
  if (!Object.hasOwn(stored, 'draft')) return
  delete stored.draft
  localStorage.setItem(careerStorageKey(userId), JSON.stringify(stored))
}
