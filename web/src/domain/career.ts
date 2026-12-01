import { groups, type CareerEntries, type Section } from '../config/careerFields'

/** 승인 상태. 승인 이후의 처리 진행 상황은 processing에 따로 둔다. */
export type CareerStatus = 'pending' | 'revision' | 'approved'
export type CareerDraft = { entries: CareerEntries; deletedRows: { group: Section; id: string }[]; revisionId?: string; issues?: CareerImportIssue[]; duplicateRows?: { group: Section; id: string }[]; importInfo?: { name: string; size: number } }
export type CareerImportIssue = { group: Section; entryId: string; field: string; message: string }
export type CareerImportResult = { entries: CareerEntries; issues: CareerImportIssue[]; duplicateRows: { group: Section; id: string }[]; importInfo: { name: string; size: number } }

export type StageKey = 'normalize' | 'hrReview' | 'store' | 'graph'
export type StageStatus = 'waiting' | 'running' | 'done' | 'failed' | 'skipped'
/** HR 전송(최종 승인) 이후 정규화 → HR 정규화 검토 → DB 저장 → 그래프 반영 단계별 상태 */
export type Processing = { stages: Record<StageKey, StageStatus>; failure?: { stage: StageKey; reason: string }; retries: number }

type SubmissionMeta = {
  template?: boolean; deletedRows?: CareerDraft['deletedRows']; importInfo?: CareerDraft['importInfo']; id: string; createdAt: string | null
  status?: CareerStatus; normalized?: CareerEntries
  /** 이전 형식의 검토 의견. 보완 요청 사유가 없을 때만 대신 보여준다. */
  note?: string
  revisionReason?: string; revisionAt?: string; revisionSeen?: boolean
  levelReason?: string; approvedAt?: string; processing?: Processing
}
type DirectSubmission = SubmissionMeta & { kind: 'direct'; entries: CareerEntries }
type FileSubmission = SubmissionMeta & { kind: 'file'; name: string; size: number; extracted?: CareerEntries }
export type Submission = DirectSubmission | FileSubmission

export const careerStatusLabels: Record<CareerStatus, string> = { pending: '승인 대기', revision: '보완 요청', approved: '승인 완료' }
export const stageKeys: StageKey[] = ['normalize', 'hrReview', 'store', 'graph']
export const stageLabels: Record<StageKey, string> = { normalize: '정규화', hrReview: 'HR 정규화 검토', store: 'DB 저장', graph: '그래프 반영' }
export const stageStatusLabels: Record<StageStatus, string> = { waiting: '대기', running: '처리 중', done: '완료', failed: '실패', skipped: '해당 없음' }
export const statusOf = (item: Submission): CareerStatus => item.status ?? 'pending'
export const revisionReasonOf = (item: Submission) => item.revisionReason ?? item.note ?? ''
/** 모든 처리 단계가 끝나 등록 경력에 반영됐는지 */
export const isApplied = (item: Submission) => item.processing?.stages.graph === 'done'

export type ProcessingState = 'running' | 'hrReview' | 'failed' | 'applied'
export const processingStateLabels: Record<ProcessingState, string> = { running: '처리 중', hrReview: 'HR 검토 대기', failed: '실패', applied: '반영 완료' }
export function processingState({ stages }: Processing): ProcessingState {
  if (stageKeys.some(key => stages[key] === 'failed')) return 'failed'
  if (stages.graph === 'done') return 'applied'
  return stages.hrReview === 'running' ? 'hrReview' : 'running'
}

/** 마이페이지 등에서 보여 주는 제출 건의 '추가 n줄 · 삭제 m줄' */
export function changeCounts(item: Submission) {
  const added = Object.values(submissionEntries(item)).reduce((sum, rows) => sum + (rows?.length ?? 0), 0)
  return { added, deleted: item.deletedRows?.length ?? 0 }
}

export type DiffRow = { kind: 'added' | 'deleted' | 'same'; id: string; values: Record<string, string>; levelFrom?: string }
export type SubmissionDiff = { first: boolean; groups: { group: Section; rows: DiffRow[] }[]; added: number; deleted: number; levelChanges: number }

const LEVEL = '스킬셋 수준'
const sameSkillset = (a: Record<string, string>, b: Record<string, string>) =>
  a['직무'] === b['직무'] && a['스킬셋'] === b['스킬셋'] && a[LEVEL] !== b[LEVEL]

/**
 * 템플릿 제출을 등록된 경력과 비교해 입력 순서대로 추가·삭제·유지 줄을 만든다.
 * 프로필 요약은 한 줄만 두므로 새 프로필이 오면 기존 줄은 삭제로 본다.
 * 레벨만 바뀐 스킬셋은 삭제 줄 바로 뒤에 새 줄을 붙여 보여 준다.
 */
export function submissionDiff(item: Submission, registered: CareerEntries = {}): SubmissionDiff {
  const additions = submissionEntries(item)
  const first = !item.template || !hasCareerRows(registered)
  const base = first ? {} : registered
  const removed = new Set((item.deletedRows ?? []).map(({ group, id }) => `${group}:${id}`))
  const result: SubmissionDiff = { first, groups: [], added: 0, deleted: 0, levelChanges: 0 }
  for (const group of groups) {
    const adds = [...(additions[group] ?? [])]
    const rows: DiffRow[] = []
    for (const row of base[group] ?? []) {
      const deleted = removed.has(`${group}:${row.id}`) || (group === 'profile' && adds.length > 0)
      rows.push({ kind: deleted ? 'deleted' : 'same', id: row.id, values: row.values })
      if (!deleted) continue
      result.deleted++
      const paired = group === 'jobs' ? adds.findIndex(add => sameSkillset(add.values, row.values)) : -1
      if (paired < 0) continue
      const [add] = adds.splice(paired, 1)
      rows.push({ kind: 'added', id: add.id, values: add.values, levelFrom: row.values[LEVEL] })
      result.added++
      result.levelChanges++
    }
    for (const add of adds) {
      rows.push({ kind: first ? 'same' : 'added', id: add.id, values: add.values })
      if (!first) result.added++
    }
    if (rows.length) result.groups.push({ group, rows })
  }
  return result
}
export const submissionEntries = (item: Submission) => item.kind === 'direct' ? item.entries : item.extracted ?? {}
export const hasCareerRows = (entries: CareerEntries) => Object.values(entries).some(rows => rows?.length)
export const submissionTitle = (item: Submission) => item.kind === 'file' ? item.name
  : item.entries.projects?.[0]?.values['프로젝트명']
    || (!hasCareerRows(item.entries) && item.deletedRows?.length ? '등록 경력 삭제 요청' : '경력 직접 입력')

export type CareerRecord = { entries: CareerEntries; submissions: Submission[]; registered?: CareerEntries }

type CareerRow = NonNullable<CareerEntries[Section]>[number]
/** values가 null이면 저장된 어떤 경력에서도 삭제 대상 행을 찾지 못한 경우다. */
export type DeletionTarget = { group: Section; id: string; values: CareerRow['values'] | null }

/**
 * 제출의 삭제 요청을 기존 경력 내용과 연결한다. 승인 전에는 현재 등록 경력에서 찾고,
 * 이미 반영되어 등록 경력에서 빠진 행은 다른 제출에 남은 스냅샷·원본에서 찾는다.
 */
export function deletionTargets(item: Submission, record: CareerRecord): DeletionTarget[] {
  const others = record.submissions.filter(other => other.id !== item.id)
  const sources = [record.registered ?? {}, ...others.map(other => other.normalized ?? {}), ...others.map(submissionEntries)]
  return (item.deletedRows ?? []).map(({ group, id }) => ({
    group, id,
    values: sources.map(entries => entries[group]?.find(row => row.id === id)).find(Boolean)?.values ?? null,
  }))
}

/** 현재 등록 경력의 보유기술을 기준으로 하고, 이전 형식의 전문성·보유 기술도 함께 표시한다. */
export function registeredSkillNames(registered: CareerEntries = {}): string[] {
  const names = [...registered.skills ?? [], ...registered.expertise ?? []].map(row => row.values['보유 기술']?.trim())
  return [...new Set(names.filter((name): name is string => Boolean(name)))]
}
