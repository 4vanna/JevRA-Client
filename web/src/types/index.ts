export type UserRole = 'hr' | 'pm' | 'employee' | 'manager'

export interface User {
  id: string
  name: string
  role: UserRole
  /** 소속 팀 이름. 팀이 없으면 null */
  team?: string | null
}

export interface ListResponse<T> {
  items: T[]
  total: number
}

export type FileStatus = 'processing' | 'done' | 'error'

export interface FileItem {
  id: string
  name: string
  uploadedAt: string
  status: FileStatus
  memberId: string
  projectRowCount: number | null
  decisionCount: number | null
  pendingReviewCount: number | null
  excludedCount: number | null
  errorMessage: string | null
  isMock?: boolean
}

export type ReviewStatus = 'pending' | 'approved' | 'modified' | 'excluded' | 'rejected'
/** 정규화 검토 대상. 고객사·프로젝트·기술·역할 외 7종은 서버 검토에만 있다. */
export type EntityType = 'company' | 'skill' | 'role' | 'project' | 'domain' | 'job' | 'grade' | 'skillset' | 'memberSkill' | 'certificate' | 'team'
export type ReviewReason = 'undecidable' | 'new'

export interface SourceRef {
  fileId: string
  line: number
  rowId: string
  decisionId: string
}

export interface ReviewItem {
  id: string
  entityType: EntityType
  originalText: string
  standardCandidate: string
  confidence: number
  status: ReviewStatus
  standardId: string | null
  reviewReason: ReviewReason
  correctedStandardId: string | null
  occurrenceCount: number
  memberIds: string[]
  sources: SourceRef[]
  createdAt: string
  reviewedAt: string | null
  isMock?: boolean
  /** 서버 묶음 판정의 버전. 판정할 때 보내 다른 HR이 먼저 판정했는지 서버가 확인한다. */
  version?: number
  /** 1순위 후보와 다른 표준에 연결했을 때 그 표준 이름 (서버가 함께 준다) */
  correctedStandardName?: string
}

export interface StandardCandidate {
  standardId: string
  name: string
  score: number
  attrs: Record<string, unknown>
  reason?: string
}

export interface SourceRow {
  rowId: string
  line: number
  cells: Record<string, string>
}

export interface ReviewHistory {
  action: 'created' | 'approved' | 'modified' | 'registered' | 'excluded' | 'rejected'
  id?: string
  fromStandardName?: string
  toStandardName?: string
  scope?: Pick<ReviewItem, 'occurrenceCount' | 'memberIds' | 'sources'>
  actor: string
  at: string
  fromStandardId: string | null
  toStandardId: string | null
  note: string
}

export interface ReviewDetail extends ReviewItem {
  candidates: StandardCandidate[]
  reason: string
  context: {
    fileId: string
    fileName: string
    previousRow: SourceRow | null
    row: SourceRow
    nextRow: SourceRow | null
  }
  history: ReviewHistory[]
}

export type DecisionStatus = 'auto' | 'excluded' | 'pending' | 'approved' | 'rejected'
export type DecisionMethod = 'rule' | 'jev' | 'hr'
export type DecisionEntityType = EntityType | 'certificate' | 'issuer'

export interface Decision {
  id: string
  entityType: DecisionEntityType
  field: 'project' | 'client' | 'role' | 'skills' | 'cert_name' | 'cert_issuer'
  fragmentIndex: number
  originalText: string
  standardId: string | null
  standardName: string | null
  status: DecisionStatus
  reviewReason: ReviewReason | null
  method: DecisionMethod
  confidence: number
  candidateIds: string[]
  reason: string
  reviewId: string | null
  isMock?: boolean
}

export interface MemberRow extends SourceRow {
  periodGroup: string
  startDate: string | null
  endDate: string | null
  domainId: string | null
  domainName: string | null
  achievements: string | null
  decisions: Decision[]
}

export interface MemberJob {
  sourceRowIds: string[]
  jobId: string | null
  jobName: string
  gradeId: string | null
  gradeName: string
  skillsetId: string | null
  skillsetName: string
  skillsetLevel: number | null
  jobExperienceText: string | null
  jobExperienceMonths: number | null
  grantedOn: string | null
  descriptions: string[]
  levelReasons: string[]
}

export interface MemberAssignment {
  rowId: string
  teamId: string | null
  teamName: string
  startDate: string | null
  endDate: string | null
  isCurrent: boolean
}

export interface MemberSkill {
  rowId: string
  categoryId: string | null
  categoryName: string
  name: string
  proficiencyId: string | null
  proficiency: string
}

export interface MemberCertificate {
  rowId: string
  name: string
  categoryId: string | null
  category: string
  issuer: string
  obtainedOn: string | null
  decisions: Decision[]
}

export interface MemberActivity {
  rowId: string
  name: string
  scopeId: string | null
  scope: string
  categoryId: string | null
  category: string
  startDate: string | null
  endDate: string | null
  description: string | null
}

export interface MemberAward {
  rowId: string
  name: string
  issuer: string | null
  awardedOn: string | null
  reason: string | null
}

export interface MemberProfile {
  jobs: MemberJob[]
  assignments: MemberAssignment[]
  coreCompetencies: { rowId: string; text: string }[]
  skills: MemberSkill[]
  certificates: MemberCertificate[]
  activities: MemberActivity[]
  awards: MemberAward[]
}

export interface MemberResult {
  memberId: string
  fileId: string
  fileName: string
  summary: {
    totalYears: number | null
    tenureYears: number | null
    projectRowCount: number
    decisionCount: number
    statusCounts: Partial<Record<DecisionStatus, number>>
  }
  profile: MemberProfile
  rows: MemberRow[]
}

export type NodeType = 'employee' | 'project' | 'company' | 'skill'

export interface GraphNode {
  id: string
  type: NodeType
  label: string
  standardId?: string
  domainId?: string | null
  domainName?: string | null
}

export type GraphRelation = '참여' | '보유' | '수행 대상' | '함께 일함'

export interface GraphEdge {
  id: string
  source: string
  target: string
  relation: GraphRelation
  roles?: string[]
  startDate?: string | null
  endDate?: string | null
  sourceRowIds?: string[]
  origin?: 'jev' | 'hr'
  directed?: boolean
  projectIds?: string[]
  totalOverlapMonths?: number
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}
