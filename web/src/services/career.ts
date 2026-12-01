import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
import type { User } from '../types'
import { groups, sections, type Field, type CareerEntries } from '../config/careerFields'
import { careerTemplate, parseCareerTemplate, sameCareerRow } from '../domain/careerTemplate'
import { getStandards } from './standards'
import { CareerSubmitError, CareerValidationError, trimDateFields, validateCareerEntries } from '../domain/careerValidation'
import { deletionTargets, hasCareerRows, statusOf, type CareerRecord, type DeletionTarget, type Submission, type CareerDraft, type CareerImportResult, type CareerImportIssue } from '../domain/career'

export async function getCareer(userId: string): Promise<CareerRecord> {
  return structuredClone(local.readCareer(userId))
}

export async function getSubmission(userId: string, id: string): Promise<Submission | null> {
  return (await getCareer(userId)).submissions.find(item => item.id === id) ?? null
}

/** 제출과 함께 삭제 요청 대상의 기존 경력 내용을 돌려준다. */
export type SubmissionView = { submission: Submission; deletions: DeletionTarget[] }

const submissionViews = (record: CareerRecord): SubmissionView[] =>
  record.submissions.map(submission => ({ submission, deletions: deletionTargets(submission, record) }))

export async function getSubmissionView(userId: string, id: string): Promise<SubmissionView | null> {
  return submissionViews(await getCareer(userId)).find(view => view.submission.id === id) ?? null
}

export async function submitDirectCareer(userId: string, entries: CareerEntries, revisionId?: string): Promise<void> {
  local.saveDirectCareer(userId, entries, revisionId)
}

export async function submitFileCareer(userId: string, file: File, revisionId?: string): Promise<void> {
  local.saveFileSubmission(userId, file, revisionId)
}

/** 사유가 비어 있으면 저장하지 않는다. 화면 검증과 별개로 서비스에서도 확인한다. */
function requiredReason(reason: string, message: string) {
  const trimmed = reason.trim()
  if (!trimmed) throw new CareerSubmitError(message)
  return trimmed
}

/** 보완 요청: 보완 요청 사유만 받는다. */
export async function requestRevision(userId: string, id: string, reason: string): Promise<Submission> {
  return structuredClone(local.requestRevision(userId, id, requiredReason(reason, '보완 요청 사유를 입력해 주세요.')))
}

/** HR 전송(최종 승인): 레벨 부여 사유만 받는다. */
export async function sendToHr(userId: string, id: string, levelReason: string): Promise<Submission> {
  return structuredClone(local.sendToHr(userId, id, requiredReason(levelReason, '레벨 부여 사유를 입력해 주세요.')))
}

/** 아직 확인하지 않은 보완 요청 */
export async function getRevisionNotices(userId: string): Promise<Submission[]> {
  return (await getCareer(userId)).submissions.filter(item => statusOf(item) === 'revision' && item.revisionSeen === false)
}

export async function markRevisionNoticesSeen(userId: string, ids: string[]): Promise<void> {
  local.markRevisionsSeen(userId, ids)
}

export type QueueItem = SubmissionView & { person: User; registered: CareerRecord['registered'] }

export async function getManagerReports(): Promise<User[]> {
  return structuredClone(managerReports)
}

async function reportViews() {
  const people = await getManagerReports()
  const records = await Promise.all(people.map(async person => {
    const record = await getCareer(person.id)
    return submissionViews(record).map(view => ({ person, registered: record.registered ?? {}, ...view }))
  }))
  return records.flat()
}

/** 팀장 제출 검토 목록: 승인 대기·보완 요청 건 */
export async function getManagerQueue(): Promise<QueueItem[]> {
  return (await reportViews()).filter(({ submission }) => statusOf(submission) !== 'approved')
}

/** 승인 후 처리 상태 목록: HR 전송(최종 승인)한 건, 최근 승인 순 */
export async function getProcessingList(): Promise<QueueItem[]> {
  return (await reportViews()).filter(({ submission }) => statusOf(submission) === 'approved')
    .sort((a, b) => (b.submission.approvedAt ?? '').localeCompare(a.submission.approvedAt ?? ''))
}

/** 제출 이력이 아닌 구성원별 현재 등록 경력의 프로젝트로 후보를 만든다. */
export async function getAppliedCandidates() {
  const people = await getManagerReports()
  const records = await Promise.all(people.map(async person => ({ person, record: await getCareer(person.id) })))
  return records.flatMap(({ person, record }) => (record.registered?.projects ?? []).map(({ id, values }) => ({
    id: `${person.id}:projects:${id}`, name: person.name, project: values['프로젝트명'], company: values['고객사'],
    skills: values['프로젝트 사용 기술'], role: values['수행 역할'],
    period: [values['시작일'], values['종료일']].filter(Boolean).join('–') || '기간 없음',
    status: '반영 완료', reference: '저장된 경력 · 프로젝트 수행이력',
  })))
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
  if (draft.issues?.length) throw new CareerSubmitError('업로드한 내용의 확인 필요 항목을 확인해 주세요.')
  const record = await getCareer(userId)
  const registered = record.registered ?? {}
  const entries = trimDateFields(omitRegistered(populated(draft.entries), registered).entries)
  if ((entries.profile?.length ?? 0) > 1) throw new CareerSubmitError('프로필 요약은 한 행만 입력해 주세요.')
  const deletedRows = draft.deletedRows.filter(({ group, id }) => registered[group]?.some(row => row.id === id))
  if (!hasCareerRows(entries) && !deletedRows.length) {
    throw new CareerSubmitError(draft.deletedRows.length ? '선택한 삭제 대상이 이미 등록된 경력에 없어요. 화면을 새로 불러와 다시 확인해 주세요.' : '제출할 변경 사항을 입력해 주세요.')
  }
  const invalid = validateCareerEntries(entries)
  if (invalid) throw new CareerValidationError(invalid)
  local.saveTemplateSubmission(userId, { ...draft, entries, deletedRows })
}
