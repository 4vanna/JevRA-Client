export type UserRole = 'hr' | 'pm' | 'employee' | 'manager'

export interface User {
  id: string
  name: string
  role: UserRole
}

export type FileStatus = 'processing' | 'done' | 'error'

export interface FileItem {
  id: string
  name: string
  uploadedAt: string
  status: FileStatus
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected'
export type EntityType = 'company' | 'skill' | 'role' | 'project'

export interface ReviewItem {
  id: string
  entityType: EntityType
  originalText: string
  standardCandidate: string
  confidence: number
  status: ReviewStatus
}

export type NodeType = 'employee' | 'project' | 'company' | 'skill'

export interface GraphNode {
  id: string
  type: NodeType
  label: string
}

export interface GraphEdge {
  source: string
  target: string
  relation: string
}

export interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}
