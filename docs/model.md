# JevRa-Client 데이터 모델

> BE 연동 전까지는 `web/src/mock/data.ts`의 샘플 데이터를 사용합니다.
> 실제 API 연동 시 `web/src/api/` 에 엔드포인트 함수를 추가하세요.

---

## User / 사용자

```ts
type UserRole = 'hr' | 'pm' | 'employee' | 'manager'

interface User {
  id: string
  name: string
  role: UserRole
}
```

| 역할 | 접근 가능 화면 |
|---|---|
| `hr` | 대시보드, 정규화 검토, 인재 그래프 |
| `pm` | 인재 검색, 추천, 그래프 (추후 구현) |
| `employee` | 경력 입력, 내 기록 조회 (추후 구현) |
| `manager` | 팀원 조회, 성과 평가 (추후 구현) |

---

## FileItem / 경력 파일

```ts
type FileStatus = 'processing' | 'done' | 'error'

interface FileItem {
  id: string
  name: string
  uploadedAt: string   // "YYYY-MM-DD HH:mm"
  status: FileStatus
}
```

**사용 화면:** HR 대시보드 (`/hr`)  
**BE 엔드포인트 예정:** `GET /api/files`

---

## ReviewItem / 정규화 검토 항목

```ts
type ReviewStatus = 'pending' | 'approved' | 'rejected'
type EntityType = 'company' | 'skill' | 'role' | 'project'

interface ReviewItem {
  id: string
  entityType: EntityType
  originalText: string        // 원본 경력 파일의 표현
  standardCandidate: string   // AI가 제안한 표준 엔티티
  confidence: number          // 0.0 ~ 1.0
  status: ReviewStatus
}
```

**사용 화면:** HR 대시보드 검토 목록, 검토 상세 (`/hr`, `/hr/review/:id`)  
**BE 엔드포인트 예정:** `GET /api/reviews`, `GET /api/reviews/:id`, `PATCH /api/reviews/:id`

---

## GraphData / 인재 관계 그래프

```ts
type NodeType = 'employee' | 'project' | 'company' | 'skill'

interface GraphNode {
  id: string
  type: NodeType
  label: string
}

interface GraphEdge {
  source: string   // GraphNode.id
  target: string   // GraphNode.id
  relation: string // '참여' | '보유' | '수행 대상' | '함께 일함'
}

interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}
```

**사용 화면:** 그래프 (`/hr/graph`)  
**BE 엔드포인트 예정:** `GET /api/graph`

---

## 화면-데이터 매핑

| 경로 | 역할 | 사용 데이터 | 현재 상태 |
|---|---|---|---|
| `/login` | 전체 | — | 역할 선택으로 로그인 (Mock) |
| `/hr` | HR | FileItem[], ReviewItem[] | Mock |
| `/hr/review/:id` | HR | ReviewItem | Mock |
| `/hr/graph` | HR | GraphData | Mock (그래프 미구현) |
| `/pm` | PM | — | 기능 소개 플레이스홀더 |
| `/pm/graph` | PM | GraphData | Mock (그래프 미구현) |
