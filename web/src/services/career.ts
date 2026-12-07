import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
import type { User } from '../types'
import type { CareerEntries } from '../config/careerFields'
import { careerTemplate, parseCareerTemplate, populatedEntries, submissionMarkdown } from '../domain/careerTemplate'
import { CareerSubmitError, CareerValidationError, SameCareerError, trimDateFields, validateCareerEntries } from '../domain/careerValidation'
import { approvedMarkdown, currentSubmission, deletionTargets, hasCareerRows, statusOf, type CareerRecord, type DeletionTarget, type Submission, type CareerDraft, type CareerImportResult } from '../domain/career'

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

/** 로그인해 있는 동안 새 보완 요청을 다시 확인하는 간격 */
const REVISION_CHECK_MS = 30_000

/**
 * 로그인해 있는 동안 보완 요청을 다시 확인할 때마다 onCheck를 부르고, 그만 볼 때 쓸 해제 함수를 돌려준다.
 * 일정 간격으로 다시 확인하고, 로컬 구현에서는 다른 창에서 팀장이 보완 요청을 보내면 바로 부른다.
 * 서버에 실시간 알림이 생기면 이 함수만 바꾼다.
 */
export function watchRevisionNotices(userId: string, onCheck: () => void): () => void {
  const timer = setInterval(onCheck, REVISION_CHECK_MS)
  const stop = local.onCareerChange(userId, onCheck)
  return () => { clearInterval(timer); stop() }
}

/** 로그인 중에 새로 온 보완 요청. 이미 알린 건(known)은 빼고, 돌려준 건은 토스트로 알리므로 확인 처리해 다음 접속 모달에 다시 띄우지 않는다. */
export async function takeNewRevisionNotices(userId: string, known: readonly string[]): Promise<Submission[]> {
  const fresh = (await getRevisionNotices(userId)).filter(item => !known.includes(item.id))
  if (fresh.length) local.markRevisionsSeen(userId, fresh.map(item => item.id))
  return fresh
}

/** approved: 비교 기준인 승인된 최신 md. 없으면 첫 제출이다. */
export type QueueItem = SubmissionView & { person: User; registered: CareerRecord['registered']; approved: string | null }

export async function getManagerReports(): Promise<User[]> {
  return structuredClone(managerReports)
}

async function reportViews() {
  const people = await getManagerReports()
  const records = await Promise.all(people.map(async person => {
    const record = await getCareer(person.id)
    const approved = approvedMarkdown(record)
    return submissionViews(record).map(view => ({ person, registered: record.registered ?? {}, approved, ...view }))
  }))
  return records.flat()
}

/** 팀장 제출 검토 목록: 승인 대기·보완 요청 건 */
export async function getManagerQueue(): Promise<QueueItem[]> {
  return (await reportViews()).filter(({ submission }) => statusOf(submission) !== 'approved')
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

export type { CareerDraft, CareerImportResult } from '../domain/career'

export async function getCareerDraft(userId: string): Promise<CareerDraft | null> {
  return structuredClone(local.readCareerDraft(userId))
}

export async function saveCareerDraft(userId: string, draft: CareerDraft): Promise<void> {
  local.saveCareerDraft(userId, structuredClone(draft))
}

export async function getCareerTemplate(): Promise<string> {
  return careerTemplate()
}

/** 파일 종류·크기 오류. md 형식 오류와 달리 받은 파일 자체를 다시 골라야 한다. */
export class CareerFileError extends Error {
  name = 'CareerFileError'
}

/** md 업로드는 입력창을 채우기만 한다. 표준값 대조는 HR 전송 뒤 정규화가, 필수 항목·날짜 검사는 제출할 때 한다. */
export async function importCareerMarkdown(file: { name: string; size: number; text(): Promise<string> }): Promise<CareerImportResult> {
  if (!file.name.toLowerCase().endsWith('.md') || file.size <= 0 || file.size > 10 * 1024 * 1024) {
    throw new CareerFileError('10MB 이하의 비어 있지 않은 .md 파일을 선택해 주세요.')
  }
  return { entries: populatedEntries(parseCareerTemplate(await file.text())), importInfo: { name: file.name, size: file.size } }
}

export const sameMarkdownMessage = '승인된 경력과 내용이 같아요. 바뀐 내용이 있을 때 제출해 주세요.'

/**
 * 입력창 전체를 md 하나로 만들어 제출한다. 한 번에 한 건만 제출할 수 있어 승인 대기 중에는 막고,
 * 보완 요청 중이면 그 제출 건을 바꾼다. 승인된 md와 같으면 정규화 비용이 들지 않도록 막는다(서버는 해시로 다시 검사).
 */
export async function submitCareerTemplate(userId: string, draft: CareerDraft): Promise<void> {
  const record = await getCareer(userId)
  const current = currentSubmission(record)
  if (current && statusOf(current) === 'pending') throw new CareerSubmitError('승인 대기 중인 제출이 있어요. 팀장 검토가 끝난 뒤 다시 제출해 주세요.')
  const entries = trimDateFields(populatedEntries(draft.entries))
  if ((entries.profile?.length ?? 0) > 1) throw new CareerSubmitError('프로필 요약은 한 행만 입력해 주세요.')
  if (!hasCareerRows(entries)) throw new CareerSubmitError('제출할 경력을 입력해 주세요.')
  const invalid = validateCareerEntries(entries)
  if (invalid) throw new CareerValidationError(invalid)
  const markdown = submissionMarkdown(entries)
  if (markdown === approvedMarkdown(record)) throw new SameCareerError(sameMarkdownMessage)
  local.saveTemplateSubmission(userId, { entries, markdown, importInfo: draft.importInfo, revisionId: current?.id })
}
