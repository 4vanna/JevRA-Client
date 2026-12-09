import { groups, type CareerEntries, type Section } from '../../config/careerFields'
import type { CareerDraft } from '../../domain/career'
import { populatedEntries, submissionMarkdown } from '../../domain/careerTemplate'
import { validateCareerEntries, type CareerFieldError } from '../../domain/careerValidation'

export type Entry = NonNullable<CareerEntries[Section]>[number]

export const formMessageId = 'career-form-message'
export const fieldInputId = (group: Section, id: string, field: string) => `${group}-${id}-${field}`
/** [+ 항목]으로 꺼낸 칸을 기억하는 키 */
export const shownKey = (id: string, field: string) => `${id}:${field}`

/** 받침에 맞춰 '을/를'을 붙인다. */
export const withObject = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return `${word}${code >= 0 && code <= 11171 && code % 28 ? '을' : '를'}`
}

/** 지운 행과 지울 때 그 앞·뒤에 있던 행 id */
export type RemovedRow = { row: Entry; preceding: string[]; following: string[] }

/**
 * 지울 행의 앞·뒤 행을 기억한다. 아직 되돌리지 않은 지운 행(pending)도 원래 위치에 따라 앞·뒤에 넣는다.
 * 그래야 C → B 순서로 지우고 C → B 순서로 되돌려도 B가 C 앞으로 돌아간다.
 */
export function removedRow(rows: Entry[], index: number, pending: RemovedRow[] = []): RemovedRow {
  const row = rows[index]
  const preceding = rows.slice(0, index).map(item => item.id)
  const following = rows.slice(index + 1).map(item => item.id)
  for (const item of pending) {
    if (item.preceding.includes(row.id)) following.push(item.row.id)
    else if (item.following.includes(row.id)) preceding.push(item.row.id)
  }
  return { row, preceding, following }
}

/**
 * 지운 행을 원래 자리에 되돌린 목록. 지울 때 뒤에 있던 행들 중 지금 가장 앞에 있는 행 앞에 넣고,
 * 모두 지워졌으면 맨 끝에 넣는다. 여러 행을 지운 뒤 순서와 상관없이 되돌려도 순서가 유지된다.
 */
export function restoreRow(rows: Entry[], row: Entry, followingIds: string[]): Entry[] {
  const indexes = followingIds.map(id => rows.findIndex(item => item.id === id)).filter(index => index >= 0)
  const result = [...rows]
  result.splice(indexes.length ? Math.min(...indexes) : rows.length, 0, row)
  return result
}

export const blankEntry = (): Entry => ({ id: crypto.randomUUID(), values: {} })

/** 입력창이 비어 보이지 않도록 섹션마다 빈 행을 채운다. 이전 형식의 전문성 항목은 새로 만들지 않는다. */
export function withEmptyRows(entries: CareerEntries): CareerEntries {
  return Object.fromEntries(groups.map(group => [group, entries[group]?.length ? entries[group]
    : group === 'expertise' ? [] : Array.from({ length: group === 'jobs' ? 2 : 1 }, blankEntry)]))
}

/** 내용이 있는 행 수. md 반영 결과 안내에 쓴다. */
export const countRows = (entries: CareerEntries) =>
  Object.values(populatedEntries(entries)).reduce((sum, rows) => sum + (rows?.length ?? 0), 0)

export type DraftProblem =
  | { kind: 'field'; error: CareerFieldError }
  | { kind: 'empty' }
  | { kind: 'same' }

/** 제출 전에 화면에서 안내할 첫 번째 문제를 찾는다. 필드 규칙은 서비스와 같은 공통 검증을 쓴다. */
export function checkDraft(draft: CareerDraft, approved: string | null = null): DraftProblem | null {
  const entries = populatedEntries(draft.entries)
  const error = validateCareerEntries(entries)
  if (error) return { kind: 'field', error }
  if (!countRows(entries)) return { kind: 'empty' }
  if (submissionMarkdown(entries) === approved) return { kind: 'same' }
  return null
}
