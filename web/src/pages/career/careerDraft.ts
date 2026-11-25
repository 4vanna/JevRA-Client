import { groups, type CareerEntries, type Section } from '../../config/careerFields'
import type { CareerDraft, CareerImportIssue } from '../../domain/career'
import { validateCareerEntries, type CareerFieldError } from '../../domain/careerValidation'

export type Entry = NonNullable<CareerEntries[Section]>[number]

export const formMessageId = 'career-form-message'
export const fieldInputId = (group: Section, id: string, field: string) => `${group}-${id}-${field}`

export const blankEntry = (): Entry => ({ id: crypto.randomUUID(), values: {} })
export const isMeaningful = (row: Entry) => Object.values(row.values).some(value => value.trim())
export const isDuplicate = (draft: CareerDraft, group: Section, id: string) =>
  draft.duplicateRows?.some(row => row.group === group && row.id === id) ?? false

/** 입력창이 비어 보이지 않도록 섹션마다 빈 행을 채운다. 이전 형식의 전문성 항목은 새로 만들지 않는다. */
export function withEmptyRows(entries: CareerEntries): CareerEntries {
  return Object.fromEntries(groups.map(group => [group, entries[group]?.length ? entries[group]
    : group === 'expertise' ? [] : Array.from({ length: group === 'jobs' ? 2 : 1 }, blankEntry)]))
}

/** 내용이 있고 이미 등록된 경력과 겹치지 않는, 실제로 제출될 행. */
export function submittableEntries(draft: CareerDraft): CareerEntries {
  return Object.fromEntries(groups.map(group =>
    [group, (draft.entries[group] ?? []).filter(row => isMeaningful(row) && !isDuplicate(draft, group, row.id))]))
}

export const countAdditions = (draft: CareerDraft) =>
  Object.values(submittableEntries(draft)).reduce((sum, rows) => sum + rows.length, 0)

export type DraftProblem =
  | { kind: 'field'; error: CareerFieldError }
  | { kind: 'issues'; first: CareerImportIssue; count: number }
  | { kind: 'empty' }

/** 제출 전에 화면에서 안내할 첫 번째 문제를 찾는다. 필드 규칙은 서비스와 같은 공통 검증을 쓴다. */
export function checkDraft(draft: CareerDraft): DraftProblem | null {
  const error = validateCareerEntries(submittableEntries(draft))
  if (error) return { kind: 'field', error }
  const [first] = draft.issues ?? []
  if (first) return { kind: 'issues', first, count: draft.issues?.length ?? 0 }
  if (!countAdditions(draft) && !draft.deletedRows.length) return { kind: 'empty' }
  return null
}
