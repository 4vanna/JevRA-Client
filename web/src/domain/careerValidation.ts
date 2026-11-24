import { groups, sections, type CareerEntries, type Field, type Section } from '../config/careerFields'

export type CareerFieldError = { group: Section; entryId: string; field: string; message: string }

/** 사용자가 입력을 고쳐야 하는 제출 오류. 연결 실패와 구분해 메시지를 그대로 안내한다. */
export class CareerSubmitError extends Error {
  name = 'CareerSubmitError'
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
  if (group !== 'profile' && !value(first.name)) return error(first.name, `${sections[group].title}의 ${first.name}을(를) 입력해 주세요.`)
  for (const { name, kind } of fields) {
    const date = value(name)
    if (kind !== 'date' || !date || (name === '종료일' && ongoing.includes(date))) continue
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
export function validateCareerEntries(entries: CareerEntries): CareerFieldError | null {
  for (const group of groups) {
    for (const row of entries[group] ?? []) {
      const error = validateCareerRow(group, row)
      if (error) return error
    }
  }
  return null
}
