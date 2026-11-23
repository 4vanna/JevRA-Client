import type { CareerEntries } from '../config/careerFields'

export type CareerStatus = 'pending' | 'revision' | 'approved' | 'graph-error' | 'applied'
type SubmissionMeta = { id: string; createdAt: string | null; status?: CareerStatus; note?: string; normalized?: CareerEntries }
type DirectSubmission = SubmissionMeta & { kind: 'direct'; entries: CareerEntries }
type FileSubmission = SubmissionMeta & { kind: 'file'; name: string; size: number; extracted?: CareerEntries }
export type Submission = DirectSubmission | FileSubmission

export const careerStatusLabels: Record<CareerStatus, string> = {
  pending: '승인 대기', revision: '보완 요청', approved: '승인 완료', 'graph-error': '그래프 반영 실패', applied: '반영 완료',
}
export const statusOf = (item: Submission): CareerStatus => item.status ?? 'pending'
export const submissionEntries = (item: Submission) => item.kind === 'direct' ? item.entries : item.extracted ?? {}
export const submissionTitle = (item: Submission) => item.kind === 'file' ? item.name
  : item.entries.projects?.[0]?.values['프로젝트명'] || '경력 직접 입력'

export type CareerRecord = { entries: CareerEntries; submissions: Submission[] }
