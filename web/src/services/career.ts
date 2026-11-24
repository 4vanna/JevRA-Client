import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
import type { User } from '../types'
import { groups, sections, type Field, type CareerEntries } from '../config/careerFields'
import { careerTemplate, parseCareerTemplate, sameCareerRow } from '../domain/careerTemplate'
import { getStandards } from './standards'
import { statusOf, type CareerRecord, type CareerStatus, type Submission, type CareerDraft, type CareerImportResult, type CareerImportIssue } from '../domain/career'

export async function getCareer(userId: string): Promise<CareerRecord> {
  return structuredClone(local.readCareer(userId))
}

export async function getSubmission(userId: string, id: string): Promise<Submission | null> {
  return (await getCareer(userId)).submissions.find(item => item.id === id) ?? null
}

export async function submitDirectCareer(userId: string, entries: CareerEntries, revisionId?: string): Promise<void> {
  local.saveDirectCareer(userId, entries, revisionId)
}

export async function submitFileCareer(userId: string, file: File, revisionId?: string): Promise<void> {
  local.saveFileSubmission(userId, file, revisionId)
}

export async function updateSubmission(userId: string, id: string, status: CareerStatus, note?: string): Promise<Submission> {
  return structuredClone(local.transitionSubmission(userId, id, status, note))
}

export type QueueItem = { person: User; submission: Submission }

export async function getManagerReports(): Promise<User[]> {
  return structuredClone(managerReports)
}

export async function getManagerQueue(): Promise<QueueItem[]> {
  const people = await getManagerReports()
  const queues = await Promise.all(people.map(async person =>
    (await getCareer(person.id)).submissions.map(submission => ({ person, submission })),
  ))
  return queues.flat()
}

export async function getAppliedCandidates() {
  const queue = await getManagerQueue()
  return queue.flatMap(({ person, submission }) => statusOf(submission) === 'applied'
    ? (submission.normalized?.projects ?? []).map(({ id, values }) => ({
      id: `${submission.id}-${id}`, name: person.name, project: values['프로젝트명'], company: values['고객사'],
      skills: values['프로젝트 사용 기술'], role: values['수행 역할'],
      period: [values['시작일'], values['종료일']].filter(Boolean).join('–') || '기간 없음',
      status: '반영 완료', reference: '저장된 경력 · 프로젝트 수행이력',
    })) : [])
}

export type { CareerDraft, CareerImportResult, CareerImportIssue } from '../domain/career'

export async function getCareerDraft(userId: string): Promise<CareerDraft | null> {
  return structuredClone(local.readCareerDraft(userId))
}

export async function saveCareerDraft(userId: string, draft: CareerDraft): Promise<void> {
  local.saveCareerDraft(userId, structuredClone(draft))
}

export async function getCareerTemplate(): Promise<string> {
  return careerTemplate()
}

const populated = (entries: CareerEntries): CareerEntries => Object.fromEntries(Object.entries(entries).map(([group, rows]) =>
  [group, rows?.filter(row => Object.values(row.values).some(value => value.trim()))]))

function omitRegistered(entries: CareerEntries, registered: CareerEntries) {
  const result: CareerEntries = {}
  const duplicateRows: CareerImportResult['duplicateRows'] = []
  for (const group of groups) {
    const accepted: NonNullable<CareerEntries[typeof group]> = []
    for (const row of entries[group] ?? []) {
      if ([...(registered[group] ?? []), ...accepted].some(existing => sameCareerRow(existing.values, row.values))) duplicateRows.push({ group, id: row.id })
      else accepted.push(row)
    }
    if (accepted.length) result[group] = accepted
  }
  return { entries: result, duplicateRows }
}

export async function importCareerMarkdown(userId: string, file: { name: string; size: number; text(): Promise<string> }): Promise<CareerImportResult> {
  if (!file.name.toLowerCase().endsWith('.md') || file.size <= 0 || file.size > 10 * 1024 * 1024) {
    throw new Error('10MB 이하의 비어 있지 않은 .md 파일을 선택해 주세요.')
  }
  const parsed = populated(parseCareerTemplate(await file.text()))
  const record = await getCareer(userId)
  const { entries, duplicateRows } = omitRegistered(parsed, record.registered ?? {})
  const issues: CareerImportIssue[] = []
  const catalog = new Map<string, string[][]>()
  for (const group of groups) {
    for (const field of sections[group].fields as Field[]) {
      if (field.category && !catalog.has(field.category)) catalog.set(field.category, await getStandards(field.category))
      for (const row of entries[group] ?? []) {
        const value = row.values[field.name]?.trim()
        if (!value) continue
        if (field.category && !(catalog.get(field.category) ?? []).some(values => values.slice(0, 2).includes(value))) {
          issues.push({ group, entryId: row.id, field: field.name, message: '표준 목록에서 확인되지 않은 값입니다. 내용을 확인해 주세요.' })
        } else if (field.choices && !field.choices.includes(value)) {
          issues.push({ group, entryId: row.id, field: field.name, message: '선택 가능한 값인지 확인해 주세요.' })
        }
      }
    }
  }
  return { entries: parsed, issues, duplicateRows, importInfo: { name: file.name, size: file.size } }
}

export async function submitCareerTemplate(userId: string, draft: CareerDraft): Promise<void> {
  if (draft.issues?.length) throw new Error('업로드한 내용의 확인 필요 항목을 확인해 주세요.')
  const record = await getCareer(userId)
  const registered = record.registered ?? {}
  const { entries } = omitRegistered(populated(draft.entries), registered)
  if ((entries.profile?.length ?? 0) > 1) throw new Error('프로필 요약은 한 행만 입력해 주세요.')
  const deletedRows = draft.deletedRows.filter(({ group, id }) => registered[group]?.some(row => row.id === id))
  if (!Object.values(entries).some(rows => rows?.length) && !deletedRows.length) throw new Error('제출할 변경 사항을 입력해 주세요.')
  for (const group of groups) {
    const fields = sections[group].fields as Field[]
    for (const row of entries[group] ?? []) {
      if (group !== 'profile' && !row.values[fields[0].name]?.trim()) throw new Error(`${fields[0].name}을(를) 입력해 주세요.`)
      const start = row.values['시작일']
      const end = row.values['종료일']
      for (const field of fields) {
        const value = row.values[field.name]?.trim()
        if (value && field.kind === 'date' && !(field.name === '종료일' && ['현재', '진행 중'].includes(value))
          && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) {
          throw new Error(`${field.name} 날짜를 확인해 주세요.`)
        }
      }
      if (start && end && /^\d{4}-/.test(start) && /^\d{4}-/.test(end) && end < start) throw new Error('종료일은 시작일 이후여야 합니다.')
    }
  }
  local.saveTemplateSubmission(userId, { ...draft, entries, deletedRows })
}
