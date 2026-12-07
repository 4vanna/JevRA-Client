import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
import { readSeenRevisions, saveSeenRevisions } from '../mock/preferences'
import { USE_MOCK_AUTH } from '../config/api'
import { ApiError, apiFetch, apiFetchAll } from './api'
import type { User } from '../types'
import type { CareerEntries } from '../config/careerFields'
import { careerTemplate, parseCareerTemplate, populatedEntries, submissionMarkdown } from '../domain/careerTemplate'
import { CareerSubmitError, CareerValidationError, SameCareerError, trimDateFields, validateCareerEntries } from '../domain/careerValidation'
import { approvedMarkdown, currentSubmission, deletionTargets, hasCareerRows, statusOf, type CareerRecord, type CareerStatus, type DeletionTarget, type Processing, type StageStatus, type Submission, type CareerDraft, type CareerImportResult } from '../domain/career'

/** 서버 제출 상태. RESUBMITTED는 보완 요청 뒤 다시 내서 닫힌 건이다. */
type ServerSubmissionStatus = 'SUBMITTED' | 'REVISION_REQUESTED' | 'RESUBMITTED' | 'APPROVED_TO_HR'
/** 팀장 승인(HR 전송) 뒤 정규화·그래프 반영이 어디까지 왔는지 */
type ReflectionStatus = 'NOT_STARTED' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

/** 서버 ProfileSubmissionListItem. 상세(ProfileSubmissionDetailResponse)에는 제출한 md가 더 있다. */
interface ServerSubmission {
  submissionId: string
  status: ServerSubmissionStatus
  revisionReason: string | null
  levelGrantReason: string | null
  submittedAt: string
  approvedAt: string | null
  reflectionStatus: ReflectionStatus
  markdown?: string
}

/** 서버 LatestMarkdownResponse. 검토 중인 제출이 있으면 그 md, 없으면 승인된 md다. */
interface LatestMarkdown {
  employeeId: string
  source: 'SUBMISSION' | 'APPROVED' | 'NONE'
  submissionId: string | null
  markdown: string | null
}

const SERVER_STATUSES: Record<Exclude<ServerSubmissionStatus, 'RESUBMITTED'>, CareerStatus> = {
  SUBMITTED: 'pending', REVISION_REQUESTED: 'revision', APPROVED_TO_HR: 'approved',
}

/** 팀원 화면은 반영 완료 여부만 보므로 단계별 상태는 반영 상태에서 대략 만든다. */
function toProcessing(reflection: ReflectionStatus): Processing | undefined {
  const stages = (first: StageStatus, rest: StageStatus) => ({ normalize: first, hrReview: rest, store: rest, graph: rest })
  if (reflection === 'COMPLETED') return { stages: stages('done', 'done'), retries: 0 }
  if (reflection === 'PROCESSING') return { stages: stages('running', 'waiting'), retries: 0 }
  if (reflection === 'FAILED') return { stages: stages('failed', 'waiting'), retries: 0 }
  return undefined
}

/** 서버가 받은 md가 경력 템플릿 형식이 아니면 입력창을 채우지 않는다. */
function entriesOf(markdown: string | null | undefined) {
  if (!markdown) return {}
  try { return parseCareerTemplate(markdown) } catch { return {} }
}

function toSubmission(item: ServerSubmission, seen: readonly string[], markdown = item.markdown): Submission | null {
  if (item.status === 'RESUBMITTED') return null
  const status = SERVER_STATUSES[item.status]
  return {
    id: item.submissionId, kind: 'direct', template: true, createdAt: item.submittedAt, status,
    entries: entriesOf(markdown), ...(markdown !== undefined && { markdown }),
    ...(item.revisionReason && { revisionReason: item.revisionReason }),
    ...(status === 'revision' && { revisionSeen: seen.includes(item.submissionId) }),
    ...(item.levelGrantReason && { levelReason: item.levelGrantReason }),
    ...(item.approvedAt && { approvedAt: item.approvedAt }),
    ...(status === 'approved' && { processing: toProcessing(item.reflectionStatus) }),
  }
}

const isSubmission = (item: Submission | null): item is Submission => item !== null

/**
 * 제출 목록에는 md가 없어 검토 중인 제출의 md는 최신 md 조회로 채운다.
 * 승인된 경력은 최신 md가 승인본이면 그대로 쓰고, 검토 중인 제출이 있으면 따로 읽는다.
 */
async function getServerCareer(userId: string): Promise<CareerRecord> {
  const [items, latest] = await Promise.all([
    apiFetchAll<ServerSubmission>('/api/v1/profile-submissions/me'),
    apiFetch<LatestMarkdown>('/api/v1/profiles/me/latest-markdown'),
  ])
  const approved = latest.source === 'SUBMISSION'
    ? (await apiFetch<{ markdown: string | null }>(`/api/v1/employees/${encodeURIComponent(latest.employeeId)}/profile`)).markdown
    : latest.markdown
  const seen = readSeenRevisions(userId)
  const submissions = items.map(item => toSubmission(item, seen,
    latest.source === 'SUBMISSION' && item.submissionId === latest.submissionId ? latest.markdown ?? undefined : undefined)).filter(isSubmission)
  return { entries: {}, submissions, registered: entriesOf(approved) }
}

export async function getCareer(userId: string): Promise<CareerRecord> {
  if (!USE_MOCK_AUTH) return getServerCareer(userId)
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
  if (!USE_MOCK_AUTH) {
    try {
      const submission = toSubmission(await apiFetch<ServerSubmission>(`/api/v1/profile-submissions/${encodeURIComponent(id)}`), readSeenRevisions(userId))
      return submission && { submission, deletions: [] }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  }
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
  const submissions = USE_MOCK_AUTH ? (await getCareer(userId)).submissions
    : (await apiFetchAll<ServerSubmission>('/api/v1/profile-submissions/me', { status: 'REVISION_REQUESTED' }))
      .map(item => toSubmission(item, readSeenRevisions(userId))).filter(isSubmission)
  return submissions.filter(item => statusOf(item) === 'revision' && item.revisionSeen === false)
}

export async function markRevisionNoticesSeen(userId: string, ids: string[]): Promise<void> {
  if (USE_MOCK_AUTH) local.markRevisionsSeen(userId, ids)
  else saveSeenRevisions(userId, ids)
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
  const stop = USE_MOCK_AUTH ? local.onCareerChange(userId, onCheck) : () => {}
  return () => { clearInterval(timer); stop() }
}

/** 로그인 중에 새로 온 보완 요청. 이미 알린 건(known)은 빼고, 돌려준 건은 토스트로 알리므로 확인 처리해 다음 접속 모달에 다시 띄우지 않는다. */
export async function takeNewRevisionNotices(userId: string, known: readonly string[]): Promise<Submission[]> {
  const fresh = (await getRevisionNotices(userId)).filter(item => !known.includes(item.id))
  if (fresh.length) await markRevisionNoticesSeen(userId, fresh.map(item => item.id))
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
const pendingMessage = '승인 대기 중인 제출이 있어요. 팀장 검토가 끝난 뒤 다시 제출해 주세요.'

/**
 * 입력창 전체를 md 하나로 만들어 제출한다. 한 번에 한 건만 제출할 수 있어 승인 대기 중에는 막고,
 * 보완 요청 중이면 그 제출 건을 바꾼다. 승인된 md와 같으면 정규화 비용이 들지 않도록 막는다(서버는 해시로 다시 검사).
 */
export async function submitCareerTemplate(userId: string, draft: CareerDraft): Promise<void> {
  const record = await getCareer(userId)
  const current = currentSubmission(record)
  if (current && statusOf(current) === 'pending') throw new CareerSubmitError(pendingMessage)
  const entries = trimDateFields(populatedEntries(draft.entries))
  if ((entries.profile?.length ?? 0) > 1) throw new CareerSubmitError('프로필 요약은 한 행만 입력해 주세요.')
  if (!hasCareerRows(entries)) throw new CareerSubmitError('제출할 경력을 입력해 주세요.')
  const invalid = validateCareerEntries(entries)
  if (invalid) throw new CareerValidationError(invalid)
  const markdown = submissionMarkdown(entries)
  if (markdown === approvedMarkdown(record)) throw new SameCareerError(sameMarkdownMessage)
  if (!USE_MOCK_AUTH) {
    await submitServerMarkdown(markdown)
    local.clearCareerDraft(userId)
    return
  }
  local.saveTemplateSubmission(userId, { entries, markdown, importInfo: draft.importInfo, revisionId: current?.id })
}

/** 보완 요청 뒤 재제출도 같은 API다. 서버가 보완 요청 건을 닫고 새 제출을 만든다. 임시 저장은 서버에 없어 브라우저에 둔다. */
async function submitServerMarkdown(markdown: string): Promise<void> {
  try {
    await apiFetch('/api/v1/profile-submissions', { method: 'POST', body: { markdown } })
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    if (error.code === 'SUBMISSION_IDENTICAL_TO_APPROVED') throw new SameCareerError(sameMarkdownMessage)
    if (error.code === 'SUBMISSION_ALREADY_PENDING') throw new CareerSubmitError(pendingMessage)
    if (error.code === 'PAYLOAD_TOO_LARGE') throw new CareerSubmitError('경력 내용이 1MB를 넘어 제출할 수 없어요. 내용을 줄여 다시 제출해 주세요.')
    throw error
  }
}
