import { startPolling } from '../domain/polling'
import * as local from '../mock/career'
import { managerReports } from '../mock/accounts'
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

function toSubmission(item: ServerSubmission, markdown = item.markdown): Submission | null {
  // 재제출로 닫힌 건(RESUBMITTED)과 화면이 아직 모르는 상태는 '승인 대기'로 잘못 보이지 않게 뺀다.
  const status: CareerStatus | undefined = SERVER_STATUSES[item.status as keyof typeof SERVER_STATUSES]
  if (!status) return null
  return {
    id: item.submissionId, kind: 'direct', template: true, createdAt: item.submittedAt, status,
    entries: entriesOf(markdown), ...(markdown !== undefined && { markdown }),
    ...(item.revisionReason && { revisionReason: item.revisionReason }),
    ...(item.levelGrantReason && { levelReason: item.levelGrantReason }),
    ...(item.approvedAt && { approvedAt: item.approvedAt }),
    ...(status === 'approved' && { processing: toProcessing(item.reflectionStatus) }),
  }
}

const isSubmission = (item: Submission | null): item is Submission => item !== null

/** 서버 EmployeeDetailResponse(API-035) 중 경력 입력에 쓰는 부분. 원본 경력 파일을 정규화해 저장한 경력이다. */
interface NormalizedProfile {
  career: { totalYears: number | null; tenureYears: number | null } | null
  jobSkillsets: { jobName: string | null; jobGradeName: string | null; skillsetName: string | null; level: number | null; careerMonths: number | null; grantedDate: string | null; description: string | null }[]
  currentSkills: { skillName: string | null; proficiency: number | null }[]
  participations: { projectName: string | null; clients: Named[]; domains: Named[]; roles: Named[]; skills: Named[]
    startDate: string | null; endDate: string | null; startMonth: string | null; endMonth: string | null; achievement: string | null }[]
  coreCompetencies: { sentence: string | null }[]
  certifications: { name: string | null; issuer: string | null; certType: string | null; acquiredDate: string | null }[]
  /** scope: 구분(사내·대외), activityType: 유형(강의·기술자문·기타) */
  expertActivities: { title: string | null; scope: string | null; activityType: string | null; startDate: string | null; endDate: string | null; description: string | null }[]
  awards: { title: string | null; awardedBy: string | null; awardDate: string | null; reason: string | null }[]
}
type Named = { name: string | null }

const months = (total: number) => `${Math.floor(total / 12)}년 ${total % 12}개월`
const names = (list: Named[] | null | undefined) => (list ?? []).map(item => item.name).filter(Boolean).join(', ')
const PROFICIENCY: Record<number, string> = { 1: '하', 2: '중', 3: '상' }

/**
 * 정규화된 경력을 경력 입력 칸으로 옮긴다. 발령 이력은 API-035에 없어 비운다.
 * 날짜가 월까지만 있으면(2024-02) 그대로 두어, 제출할 때 팀원이 날짜를 확인하게 한다.
 */
function normalizedEntries(profile: NormalizedProfile): CareerEntries {
  // 서버가 비어 있는 목록을 빼고 보내도 동작하게 한다.
  const rows = <T,>(list: T[] | null | undefined, values: (item: T) => Record<string, string | null | undefined>) =>
    (list ?? []).map(item => ({ id: crypto.randomUUID(), values: Object.fromEntries(Object.entries(values(item)).map(([key, value]) => [key, value ?? ''])) }))
  const entries: CareerEntries = {
    profile: profile.career ? rows([profile.career], ({ totalYears, tenureYears }) => ({
      '전체 경력': totalYears == null ? '' : months(Math.round(totalYears * 12)), 근속연수: tenureYears == null ? '' : months(Math.round(tenureYears * 12)) })) : [],
    jobs: rows(profile.jobSkillsets, job => ({ 직무: job.jobName, 직무등급: job.jobGradeName, 스킬셋: job.skillsetName, '스킬셋 수준': job.level == null ? '' : `Lv.${job.level}`,
      '직무별 경력': job.careerMonths == null ? '' : months(job.careerMonths), '스킬셋 부여일': job.grantedDate, 설명: job.description })),
    competencies: rows(profile.coreCompetencies, item => ({ 핵심역량: item.sentence })),
    skills: rows(profile.currentSkills, skill => ({ '보유 기술': skill.skillName, 숙련도: PROFICIENCY[skill.proficiency ?? 0] })),
    projects: rows(profile.participations, item => ({ 프로젝트명: item.projectName, 고객사: names(item.clients), 도메인: names(item.domains), '수행 역할': names(item.roles),
      시작일: item.startDate ?? item.startMonth, 종료일: item.endDate ?? item.endMonth, '프로젝트 사용 기술': names(item.skills), '고객 커버 범위': '',
      '주요성과 및 수행 내용': item.achievement })),
    certificates: rows(profile.certifications, item => ({ 자격증명: item.name, 발급기관: item.issuer, 구분: item.certType, 취득일: item.acquiredDate })),
    activities: rows(profile.expertActivities, item => ({ 활동명: item.title, '구분 · 유형': [item.scope, item.activityType].filter(Boolean).join(' · '),
      '활동 기간': item.startDate || item.endDate ? `${item.startDate ?? ''} ~${item.endDate ? ` ${item.endDate}` : ''}`.trim() : '', '활동 설명': item.description })),
    awards: rows(profile.awards, item => ({ 포상명: item.title, '수여 주체': item.awardedBy, 수상일: item.awardDate, '포상 사유': item.reason })),
  }
  // 값이 하나도 없는 행(경력 요약이 모두 비어 있는 경우 등)과 빈 묶음은 뺀다.
  return populatedEntries(entries)
}

/**
 * 앱으로 승인된 템플릿 md가 없는 기존 팀원은 처음부터 정규화된 경력이 들어 있는 상태로 본다.
 * 템플릿 md를 읽었으면 그대로 쓰고, 없거나 원본 형식이면 API-035의 정규화 경력을 쓴다. 조회할 수 없는 팀원이면 빈 경력이다.
 */
async function registeredEntries(employeeId: string, approvedMarkdown: string | null | undefined): Promise<CareerEntries> {
  const fromMarkdown = entriesOf(approvedMarkdown)
  if (hasCareerRows(fromMarkdown)) return fromMarkdown
  try {
    return normalizedEntries(await apiFetch<NormalizedProfile>(`/api/v1/employees/${encodeURIComponent(employeeId)}`))
  } catch (error) {
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) return {}
    throw error
  }
}

/** 계정에 팀원 번호가 연결되지 않아 경력 기능을 쓸 수 없다. */
export class CareerNotLinkedError extends Error {
  name = 'CareerNotLinkedError'
}
const isNotLinked = (error: unknown) => error instanceof ApiError && error.code === 'USER_EMPLOYEE_NOT_LINKED'

/**
 * 제출 목록에는 md가 없어 검토 중인 제출의 md는 최신 md 조회로 채운다.
 * 승인된 경력은 최신 md가 승인본이면 그대로 쓰고, 검토 중인 제출이 있으면 따로 읽는다.
 */
async function getServerCareer(): Promise<CareerRecord> {
  const [items, latest] = await Promise.all([
    apiFetchAll<ServerSubmission>('/api/v1/profile-submissions/me'),
    apiFetch<LatestMarkdown>('/api/v1/profiles/me/latest-markdown'),
  ])
  const approved = latest.source === 'SUBMISSION'
    ? (await apiFetch<{ markdown: string | null }>(`/api/v1/employees/${encodeURIComponent(latest.employeeId)}/profile`)).markdown
    : latest.markdown
  const submissions = items.map(item => toSubmission(item,
    latest.source === 'SUBMISSION' && item.submissionId === latest.submissionId ? latest.markdown ?? undefined : undefined)).filter(isSubmission)
  return { entries: {}, submissions, registered: await registeredEntries(latest.employeeId, approved) }
}

export async function getCareer(userId: string): Promise<CareerRecord> {
  if (!USE_MOCK_AUTH) {
    try { return await getServerCareer() } catch (error) {
      if (isNotLinked(error)) return { entries: {}, submissions: [], registered: {}, unlinked: true }
      throw error
    }
  }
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
      const submission = toSubmission(await apiFetch<ServerSubmission>(`/api/v1/profile-submissions/${encodeURIComponent(id)}`))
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

/** 다른 창이나 다른 팀장이 먼저 처리해 지금은 보완 요청·HR 전송을 할 수 없다. 목록을 다시 불러와야 한다. */
export class ReviewConflictError extends Error {
  name = 'ReviewConflictError'
}

/** 팀장 처리 결과. 화면은 상태만 쓰므로 나머지는 비워 둔다. */
const reviewed = (id: string, status: CareerStatus): Submission => ({ id, kind: 'direct', createdAt: null, status, entries: {} })

async function reviewOnServer(id: string, action: 'request-revision' | 'approve', body: Record<string, string>) {
  try {
    await apiFetch(`/api/v1/team-lead/profile-submissions/${encodeURIComponent(id)}/${action}`, { method: 'POST', body })
  } catch (error) {
    if (!(error instanceof ApiError)) throw error
    if (error.code === 'SUBMISSION_INVALID_STATE' || error.status === 404) throw new ReviewConflictError('이미 처리됐거나 없는 제출이에요. 목록을 새로 불러왔어요.')
    if (error.code === 'CLIENT_DUPLICATE_FILE') throw new CareerSubmitError('같은 내용의 경력 파일이 이미 등록돼 있어 HR로 전송하지 않았어요.')
    throw error
  }
}

/** 보완 요청: 보완 요청 사유만 받는다. */
export async function requestRevision(userId: string, id: string, reason: string): Promise<Submission> {
  const trimmed = requiredReason(reason, '보완 요청 사유를 입력해 주세요.')
  if (!USE_MOCK_AUTH) {
    await reviewOnServer(id, 'request-revision', { reason: trimmed })
    return reviewed(id, 'revision')
  }
  return structuredClone(local.requestRevision(userId, id, trimmed))
}

/** HR 전송(최종 승인): 레벨 부여 사유만 받는다. */
export async function sendToHr(userId: string, id: string, levelReason: string): Promise<Submission> {
  const trimmed = requiredReason(levelReason, '레벨 부여 사유를 입력해 주세요.')
  if (!USE_MOCK_AUTH) {
    await reviewOnServer(id, 'approve', { levelGrantReason: trimmed })
    return reviewed(id, 'approved')
  }
  return structuredClone(local.sendToHr(userId, id, trimmed))
}

/**
 * 아직 다시 제출하지 않은 보완 요청. 확인했다고 사라지지 않고, 다시 제출해야 빠진다.
 * 팀원 번호가 없는 계정이면 CareerNotLinkedError를 던져 더 확인하지 않게 한다.
 */
export async function getRevisionNotices(userId: string): Promise<Submission[]> {
  const submissions = USE_MOCK_AUTH ? (await getCareer(userId)).submissions
    : (await apiFetchAll<ServerSubmission>('/api/v1/profile-submissions/me', { status: 'REVISION_REQUESTED' }).catch(error => {
      throw isNotLinked(error) ? new CareerNotLinkedError('계정에 팀원 번호가 연결되지 않았습니다.') : error
    })).map(item => toSubmission(item)).filter(isSubmission)
  return submissions.filter(item => statusOf(item) === 'revision')
}

/** 로그인해 있는 동안 새 보완 요청을 다시 확인하는 간격 */
const REVISION_CHECK_MS = 30_000

/**
 * 로그인해 있는 동안 보완 요청을 다시 확인할 때마다 onCheck를 부르고, 그만 볼 때 쓸 해제 함수를 돌려준다.
 * 일정 간격으로 다시 확인하고, 로컬 구현에서는 다른 창에서 팀장이 보완 요청을 보내면 바로 부른다.
 * 서버에 실시간 알림이 생기면 이 함수만 바꾼다.
 */
export function watchRevisionNotices(userId: string, onCheck: () => void): () => void {
  const stopPolling = startPolling(onCheck, REVISION_CHECK_MS, 'interval')
  const stop = USE_MOCK_AUTH ? local.onCareerChange(userId, onCheck) : () => {}
  return () => { stopPolling(); stop() }
}

type Person = Pick<User, 'id' | 'name'>
/** 팀장 제출 목록의 한 줄. 서버 목록에는 제출 내용이 없어 고른 건만 getManagerReview로 읽는다. */
export type QueueEntry = { person: Person; submission: Submission }
/** approved: 비교 기준인 승인된 최신 md. 없으면 첫 제출이다. */
export type QueueItem = SubmissionView & { person: Person; registered: CareerRecord['registered']; approved: string | null }

/** 서버 TeamLeadSubmissionListItem. 상세(TeamLeadSubmissionDetailResponse)에는 제출 md와 승인된 md가 더 있다. */
interface LeadSubmission {
  submissionId: string
  employeeId: string
  employeeName: string
  status: ServerSubmissionStatus
  submittedAt: string
  reviewedAt: string | null
  revisionReason?: string | null
  submittedMarkdown?: string
  approvedMarkdown?: string | null
}

const LEAD_PATH = '/api/v1/team-lead/profile-submissions'

function toQueueEntry(item: LeadSubmission): QueueEntry | null {
  const submission = toSubmission({ ...item, revisionReason: item.revisionReason ?? null, levelGrantReason: null, approvedAt: null,
    reflectionStatus: 'NOT_STARTED' }, item.submittedMarkdown)
  if (!submission) return null
  // 보완 요청 건은 팀장이 보완을 요청한 날을 보여 준다.
  if (submission.status === 'revision' && item.reviewedAt) submission.revisionAt = item.reviewedAt
  return { person: { id: item.employeeId, name: item.employeeName }, submission }
}
const isEntry = (entry: QueueEntry | null): entry is QueueEntry => entry !== null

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

/** 팀장 제출 검토 목록: 승인 대기·보완 요청 건. 서버는 팀장이 맡은 팀원의 제출만 준다. */
export async function getManagerQueue(): Promise<QueueEntry[]> {
  if (!USE_MOCK_AUTH) {
    const lists = await Promise.all(['SUBMITTED', 'REVISION_REQUESTED'].map(status => apiFetchAll<LeadSubmission>(LEAD_PATH, { status })))
    return lists.flat().map(toQueueEntry).filter(isEntry)
  }
  return (await reportViews()).filter(({ submission }) => statusOf(submission) !== 'approved')
}

/** 고른 제출의 내용과 비교 기준(승인된 md). 없거나 맡지 않은 팀원의 제출이면 null이다. */
export async function getManagerReview(id: string): Promise<QueueItem | null> {
  if (USE_MOCK_AUTH) return (await reportViews()).find(({ submission }) => submission.id === id) ?? null
  let detail: LeadSubmission
  try {
    detail = await apiFetch<LeadSubmission>(`${LEAD_PATH}/${encodeURIComponent(id)}`)
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403)) return null
    throw error
  }
  const entry = toQueueEntry(detail)
  if (!entry) return null
  // 승인된 템플릿 md가 없으면(원본 형식 포함) 정규화된 경력과 비교한다. 그것도 없으면 첫 제출로 보고 강조 없이 보여 준다.
  const registered = await registeredEntries(detail.employeeId, detail.approvedMarkdown)
  return { ...entry, deletions: [], registered, approved: hasCareerRows(registered) ? careerTemplate(registered) : null }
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
  // 서버는 승인 대기·같은 내용을 직접 검사하므로 제출 전에 경력을 다시 읽지 않는다. 같은 내용은 화면이 제출 전에 한 번 더 막는다.
  const record = USE_MOCK_AUTH ? await getCareer(userId) : null
  const current = record ? currentSubmission(record) : undefined
  if (current && statusOf(current) === 'pending') throw new CareerSubmitError(pendingMessage)
  const entries = trimDateFields(populatedEntries(draft.entries))
  if ((entries.profile?.length ?? 0) > 1) throw new CareerSubmitError('프로필 요약은 한 행만 입력해 주세요.')
  if (!hasCareerRows(entries)) throw new CareerSubmitError('제출할 경력을 입력해 주세요.')
  const invalid = validateCareerEntries(entries)
  if (invalid) throw new CareerValidationError(invalid)
  const markdown = submissionMarkdown(entries)
  if (record && markdown === approvedMarkdown(record)) throw new SameCareerError(sameMarkdownMessage)
  if (!USE_MOCK_AUTH) {
    await submitServerMarkdown(markdown)
    // 서버는 이미 제출을 받았으므로 임시 저장을 지우지 못해도 제출 실패로 알리지 않는다.
    try { local.clearCareerDraft(userId) } catch { /* 다음 입력 때 승인 대기로 잠겨 남은 초안은 쓰이지 않는다 */ }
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
