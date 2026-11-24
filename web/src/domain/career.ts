import type { CareerEntries, Section } from '../config/careerFields'

export type CareerStatus = 'pending' | 'revision' | 'approved' | 'graph-error' | 'applied'
export type CareerDraft = { entries: CareerEntries; deletedRows: { group: Section; id: string }[]; revisionId?: string; issues?: CareerImportIssue[]; duplicateRows?: { group: Section; id: string }[]; importInfo?: { name: string; size: number } }
export type CareerImportIssue = { group: Section; entryId: string; field: string; message: string }
export type CareerImportResult = { entries: CareerEntries; issues: CareerImportIssue[]; duplicateRows: { group: Section; id: string }[]; importInfo: { name: string; size: number } }
type SubmissionMeta = { template?: boolean; deletedRows?: CareerDraft['deletedRows']; importInfo?: CareerDraft['importInfo']; id: string; createdAt: string | null; status?: CareerStatus; note?: string; normalized?: CareerEntries }
type DirectSubmission = SubmissionMeta & { kind: 'direct'; entries: CareerEntries }
type FileSubmission = SubmissionMeta & { kind: 'file'; name: string; size: number; extracted?: CareerEntries }
export type Submission = DirectSubmission | FileSubmission

export const careerStatusLabels: Record<CareerStatus, string> = {
  pending: '승인 대기', revision: '보완 요청', approved: '승인 완료', 'graph-error': '그래프 반영 실패', applied: '반영 완료',
}
export const statusOf = (item: Submission): CareerStatus => item.status ?? 'pending'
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
