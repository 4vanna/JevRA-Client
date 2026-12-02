import { groups, sections, type CareerEntries, type Field, type Section } from '../config/careerFields'

/** required는 행의 필수 항목이 비어 있는 오류다(E-05). */
export type CareerFieldError = { group: Section; entryId: string; field: string; message: string; required?: boolean }

/** 사용자가 입력을 고쳐야 하는 제출 오류. 연결 실패와 구분해 메시지를 그대로 안내한다. */
export class CareerSubmitError extends Error {
  name = 'CareerSubmitError'
}

/** 승인된 md와 내용이 같아 제출하지 않은 경우(E-09). 화면은 문구가 아니라 이 종류로 구분한다. */
export class SameCareerError extends CareerSubmitError {
  name = 'SameCareerError'
}

/** 화면이 오류 위치(그룹·행·필드)로 안내할 수 있도록 검증 오류 정보를 함께 전달한다. */
export class CareerValidationError extends CareerSubmitError {
  name = 'CareerValidationError'
  readonly issue: CareerFieldError
  constructor(issue: CareerFieldError) {
    super(issue.message)
    this.issue = issue
  }
}

const ongoing = ['현재', '진행 중']
const isCalendarDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value

export function validateCareerRow(group: Section, row: { id: string; values: Record<string, string> }): CareerFieldError | null {
  const fields: readonly Field[] = sections[group].fields
  const value = (name: string) => row.values[name]?.trim() ?? ''
  const error = (field: string, message: string) => ({ group, entryId: row.id, field, message })
  const [first] = fields
  if (group !== 'profile' && !value(first.name)) return { ...error(first.name, `${sections[group].title}의 ${first.name}을(를) 입력해 주세요.`), required: true }
  // 프로젝트 종료일은 필수이며, 진행 중인 프로젝트는 "현재" 대신 예정 종료일(미래 날짜 가능)을 적는다.
  const projectEnd = (name: string) => group === 'projects' && name === '종료일'
  for (const { name, kind } of fields) {
    if (kind !== 'date') continue
    const date = value(name)
    if (!date) {
      if (projectEnd(name)) return error(name, '프로젝트 종료일을 입력해 주세요. 진행 중이면 예정 종료일을 적어 주세요.')
      continue
    }
    if (name === '종료일' && ongoing.includes(date)) {
      if (projectEnd(name)) return error(name, '진행 중인 프로젝트는 예정 종료일을 YYYY-MM-DD로 입력해 주세요.')
      continue
    }
    if (!isCalendarDate(date)) return error(name, `${name} 날짜를 YYYY-MM-DD 형식의 실제 날짜로 확인해 주세요.`)
  }
  const start = value('시작일')
  const end = value('종료일')
  if (isCalendarDate(start) && isCalendarDate(end) && end < start) return error('종료일', '종료일은 시작일 이후여야 해요.')
  return null
}

/** 날짜는 검증과 같은 기준으로 앞뒤 공백을 제거해 저장한다. 다른 입력값은 입력한 그대로 둔다. */
export function trimDateFields(entries: CareerEntries): CareerEntries {
  return Object.fromEntries(groups.flatMap(group => {
    const rows = entries[group]
    if (!rows) return []
    const fields: readonly Field[] = sections[group].fields
    const dates = fields.flatMap(field => field.kind === 'date' ? [field.name] : [])
    return [[group, rows.map(row => ({ ...row, values: Object.fromEntries(Object.entries(row.values)
      .map(([name, value]) => [name, dates.includes(name) ? value.trim() : value])) }))]]
  }))
}

/** 제출할 행만 받아 섹션 순서대로 첫 번째 오류를 돌려준다. */
/** 필수 항목이 비어 있는 행 수 */
export const countMissingRequired = (entries: CareerEntries) =>
  groups.reduce((sum, group) => sum + (entries[group] ?? []).filter(row => validateCareerRow(group, row)?.required).length, 0)

export function validateCareerEntries(entries: CareerEntries): CareerFieldError | null {
  for (const group of groups) {
    for (const row of entries[group] ?? []) {
      const error = validateCareerRow(group, row)
      if (error) return error
    }
  }
  return null
}
