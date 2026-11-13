export type UserRole = 'hr' | 'pm' | 'employee' | 'manager'

export interface User {
  id: string
  name: string
  role: UserRole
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

export type ReviewStatus = 'pending' | 'approved' | 'rejected'
export type EntityType = 'company' | 'skill' | 'role' | 'project'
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
}

export interface StandardCandidate {
  standardId: string
  name: string
  score: number
  attrs: Record<string, unknown>
}

export interface SourceRow {
  rowId: string
  line: number
  cells: Record<string, string>
}

export interface ReviewHistory {
  action: 'created' | 'approved' | 'rejected'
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

export interface Decision {
  id: string
  entityType: EntityType
  field: 'project' | 'client' | 'role' | 'skills'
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
  decisions: Decision[]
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
  rows: MemberRow[]
}

export type NodeType = 'employee' | 'project' | 'company' | 'skill'

export interface GraphNode {
  id: string
  type: NodeType
  label: string
  standardId?: string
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
