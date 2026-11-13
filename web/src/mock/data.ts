import type { FileItem, ReviewItem, GraphData } from '../types'

export const mockFiles: FileItem[] = [
  { id: 'f1', name: '김철수_경력프로필.md', uploadedAt: '2026-11-12 09:00', status: 'done' },
  { id: 'f2', name: '이영희_경력프로필.md', uploadedAt: '2026-11-12 09:15', status: 'done' },
  { id: 'f3', name: '박지훈_경력프로필.md', uploadedAt: '2026-11-12 09:30', status: 'processing' },
  { id: 'f4', name: '최수진_경력프로필.md', uploadedAt: '2026-11-12 09:45', status: 'error' },
]

export const mockReviewItems: ReviewItem[] = [
  {
    id: 'r1',
    entityType: 'company',
    originalText: 'SK하이닉스',
    standardCandidate: 'SK하이닉스(주)',
    confidence: 0.95,
    status: 'pending',
  },
  {
    id: 'r2',
    entityType: 'skill',
    originalText: 'Springboot',
    standardCandidate: 'Spring Boot',
    confidence: 0.88,
    status: 'pending',
  },
  {
    id: 'r3',
    entityType: 'project',
    originalText: '인사관리시스템 고도화',
    standardCandidate: 'P0042 인사관리시스템 고도화',
    confidence: 0.72,
    status: 'pending',
  },
  {
    id: 'r4',
    entityType: 'role',
    originalText: 'PL',
    standardCandidate: 'R05 프로젝트 리더',
    confidence: 0.91,
    status: 'approved',
  },
  {
    id: 'r5',
    entityType: 'company',
    originalText: '삼성전자 DS',
    standardCandidate: '삼성전자(주)',
    confidence: 0.65,
    status: 'rejected',
  },
]

export const mockGraph: GraphData = {
  nodes: [
    { id: 'e1', type: 'employee', label: '김철수' },
    { id: 'e2', type: 'employee', label: '이영희' },
    { id: 'p1', type: 'project', label: 'P0042 인사관리시스템 고도화' },
    { id: 'p2', type: 'project', label: 'P0051 클라우드 전환 프로젝트' },
    { id: 'c1', type: 'company', label: 'SK하이닉스(주)' },
    { id: 's1', type: 'skill', label: 'Spring Boot' },
  ],
  edges: [
    { source: 'e1', target: 'p1', relation: '참여' },
    { source: 'e2', target: 'p1', relation: '참여' },
    { source: 'e1', target: 'p2', relation: '참여' },
    { source: 'p1', target: 'c1', relation: '수행 대상' },
    { source: 'e1', target: 's1', relation: '보유' },
  ],
}
