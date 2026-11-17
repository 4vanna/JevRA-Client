# JevRa-Client 데이터 모델

> BE 연동 전까지는 `web/src/mock/`의 샘플 데이터를 사용합니다.
> - `web/src/mock/index.ts`: 화면에서 import하는 진입점 (`mockFiles`, `mockReviewItems`, `mockReviewDetails`, `mockGraph`, `loadMember`)
> - `web/src/mock/sample/*.json`: AI팀이 가상 프로필(V001~V200)과 정규화 정답지로 만든 샘플. 파일별 상세 설명은 `web/src/mock/sample/README.md`
>
> 타입 정의는 `web/src/types/index.ts`에 있습니다. 실제 API 연동 시 `web/src/api/`에 엔드포인트 함수를 추가하세요.
> 필드 이름은 BE API 명세가 확정되면 바뀔 수 있습니다.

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
| `hr` | 대시보드, 정규화 검토, 인재 그래프, 경력 입력 |
| `pm` | 인재 그래프, 경력 입력 (인재 검색·추천은 추후 구현) |
| `employee` | 경력 입력, 내 기록 조회 (추후 구현) |
| `manager` | 팀원 조회, 성과 평가 (추후 구현) |

---

## 공통

```ts
interface ListResponse<T> {
  items: T[]
  total: number
}

type EntityType = 'company' | 'skill' | 'role' | 'project'   // 고객사 · 기술 · 수행역할 · 프로젝트
```

- 목록 응답은 `ListResponse` 모양입니다. 페이지네이션은 BE와 합의 후 추가합니다.
- 샘플 데이터에는 `isMock: true`가 붙어 있습니다. 확신도·후보·판정 근거 등은 규칙으로 만든 가짜 값입니다.

---

## FileItem / 경력 파일

```ts
type FileStatus = 'processing' | 'done' | 'error'

interface FileItem {
  id: string                         // 파일 ID (예: V023)
  name: string                       // 원본 파일명
  uploadedAt: string                 // "YYYY-MM-DD HH:mm"
  status: FileStatus
  memberId: string                   // 직원 ID
  projectRowCount: number | null     // 프로젝트 이력 행 수 (done일 때만)
  decisionCount: number | null       // 정규화 판정 수
  pendingReviewCount: number | null  // HR 검토 대기 수
  excludedCount: number | null       // 정규화 제외 수
  errorMessage: string | null        // error일 때 화면에 띄울 문장
}
```

**사용 화면:** HR 대시보드 (`/hr`)
**샘플:** `mock/sample/files.json`
**BE 엔드포인트 예정:** `GET /api/files`

---

## MemberResult / 1인 정규화 결과

파일 하나(직원 한 명)의 프로필 정보와 프로젝트 이력 행, 행 안의 값마다 내린 정규화 판정입니다.
칸마다 처리 수준이 다릅니다.

| 처리 | 칸 |
|---|---|
| 그대로 (표준 목록에서 고르는 닫힌값) | 직무·직무등급·스킬셋·스킬셋 수준, 팀, 도메인, 보유기술 표의 분류·기술·숙련도, 자격 구분, 전문가활동 사내/대외·유형, 포상 수여 주체 |
| 전처리만 (형식 정리) | 날짜, 경력 기간, 주요성과, 핵심역량, 직무·스킬셋 설명, 레벨사유, 전문가활동명·설명, 포상명·사유 |
| 정규화 판정 (`decisions`) | 프로젝트·고객사·수행역할·보유기술 (프로젝트 행), 자격명·발급기관 (자격증) |
| 저장 안 함 | 고객커버범위, 수행업무 및 조직 맥락. 직무 표준 정의·스킬셋 표준 역할 범위는 표준 목록에서 ID로 찾습니다 |

닫힌값의 ID는 표준 목록과 이름이 같을 때 붙고, 없으면 `null`입니다.

```ts
type DecisionStatus = 'auto' | 'excluded' | 'pending' | 'approved' | 'rejected'
type DecisionMethod = 'rule' | 'jev' | 'hr'
type ReviewReason = 'undecidable' | 'new'

interface MemberResult {
  memberId: string
  fileId: string
  fileName: string
  summary: {
    totalYears: number | null        // 전체 경력 (년)
    tenureYears: number | null       // 근속연수 (년)
    projectRowCount: number
    decisionCount: number
    statusCounts: Partial<Record<DecisionStatus, number>>
  }
  profile: MemberProfile
  rows: MemberRow[]
}

interface MemberRow {
  rowId: string                      // "파일ID:줄번호"
  line: number                       // 원본 Markdown 줄 번호
  cells: Record<string, string>      // 원본 표 칸 그대로 (프로젝트·도메인·고객사·수행역할·주요성과·고객커버범위·보유기술·시작일·종료일)
  periodGroup: string                // 최근 5년 / 5~10년 전 / 10년 이전
  startDate: string | null           // "YYYY-MM"
  endDate: string | null             // "YYYY-MM", 진행 중이면 null
  domainId: string | null            // 도메인 표준 ID (D01~D10). 해당없음·빈칸이면 null
  domainName: string | null          // 도메인 이름 (예: 공공, 통신)
  achievements: string | null        // 주요성과 원문 (<br> 포함)
  decisions: Decision[]
}

type DecisionEntityType = EntityType | 'certificate' | 'issuer'   // + 자격명 · 발급기관

interface Decision {
  id: string
  entityType: DecisionEntityType
  field: 'project' | 'client' | 'role' | 'skills' | 'cert_name' | 'cert_issuer'   // 원본 칸
  fragmentIndex: number              // 한 칸에 값이 여러 개일 때 순서
  originalText: string               // 원본 표현
  standardId: string | null          // 연결된 표준 ID (P0001 · C01 · S001 · R01 · CE001 · CI01)
  standardName: string | null        // 표준 공식명
  status: DecisionStatus
  reviewReason: ReviewReason | null  // pending일 때 사유
  method: DecisionMethod
  confidence: number                 // 0.0 ~ 1.0
  candidateIds: string[]             // 비교한 표준 후보
  reason: string                     // 판정 근거 문장
  reviewId: string | null            // 검토 항목이 있으면 ReviewItem.id
}
```

| status | 뜻 | 그래프 반영 |
|---|---|---|
| `auto` | AI가 표준 엔티티에 자동 연결 | O |
| `excluded` | 그 칸의 대상이 아님 (기술 칸의 업무 서술, 역할 칸의 직책 등) | X |
| `pending` | HR 검토 대기 | X |
| `approved` | HR이 AI 제안을 승인 | O |
| `rejected` | HR이 AI 제안을 거절하고 다른 표준으로 수정 (`standardId`는 수정된 값) | O |

| method | 뜻 |
|---|---|
| `rule` | 표기가 같거나 규칙으로 결정 |
| `jev` | AI(Jev) 판정 |
| `hr` | HR 검토로 확정 |

### MemberProfile / 프로필 정보

프로필 파일에서 프로젝트 수행이력 외의 섹션입니다. 섹션이 비어 있으면 빈 배열입니다. 날짜는 "YYYY-MM-DD"입니다.

```ts
interface MemberProfile {
  jobs: MemberJob[]                  // 직무 및 스킬셋 (경력 요약 표 + 직무 및 스킬셋 표를 합침)
  assignments: MemberAssignment[]    // 입사 후 발령/이동 이력 (최신순)
  coreCompetencies: { rowId: string; text: string }[]   // 핵심역량 문장
  skills: MemberSkill[]              // 보유기술 표 (프로젝트 행의 보유기술 칸과 별개)
  certificates: MemberCertificate[]  // 자격증
  activities: MemberActivity[]       // 전문가활동
  awards: MemberAward[]              // 포상
}

interface MemberJob {
  sourceRowIds: string[]             // [경력 요약 표 행, 직무 및 스킬셋 표 행]
  jobId: string | null;      jobName: string        // 직무 (J01~)
  gradeId: string | null;    gradeName: string      // 직무등급 (G1~)
  skillsetId: string | null; skillsetName: string   // 스킬셋 (SS01~)
  skillsetLevel: number | null       // 스킬셋 수준 1~5
  jobExperienceText: string | null   // 직무별 경력 원문 (예: "14년 0개월")
  jobExperienceMonths: number | null
  grantedOn: string | null           // 스킬셋 부여일
  descriptions: string[]             // 설명 (줄 단위)
  levelReasons: string[]             // 레벨사유 (줄 단위)
}

interface MemberAssignment {
  rowId: string
  teamId: string | null; teamName: string
  startDate: string | null; endDate: string | null   // 현재 팀이면 endDate null
  isCurrent: boolean
}

interface MemberSkill {
  rowId: string
  categoryId: string | null; categoryName: string   // 기술 분류 (TC01~)
  name: string
  proficiencyId: string | null; proficiency: string  // 숙련도 상·중·하 (PF1~)
}

interface MemberCertificate {
  rowId: string
  name: string                       // 자격명
  categoryId: string | null; category: string        // 구분 (국가인증·Vendor인증 등, CT1~)
  issuer: string                     // 발급기관
  obtainedOn: string | null          // 취득일
  decisions: Decision[]              // 자격명 · 발급기관 정규화 판정
}

interface MemberActivity {
  rowId: string
  name: string                       // 활동명
  scopeId: string | null; scope: string              // 사내·사외 (ES1~)
  categoryId: string | null; category: string        // 강의·기술자문 등 (EA1~)
  startDate: string | null; endDate: string | null
  description: string | null
}

interface MemberAward {
  rowId: string
  name: string                       // 포상명
  issuer: string | null              // 수여 주체
  awardedOn: string | null           // 수상일
  reason: string | null              // 포상 사유
}
```

**사용 화면:** 1인 정규화 결과 (화면 미구현)
**샘플:** `mock/sample/members/V###.json` (8명). 파일이 커서 `loadMember(memberId)`로 필요할 때만 읽습니다.
**BE 엔드포인트 예정:** `GET /api/files/:id/normalization`

---

## ReviewItem / 정규화 검토 항목

같은 유형 + 같은 표기(대소문자·공백 무시)로 나온 검토 대상을 한 항목으로 묶습니다.

```ts
type ReviewStatus = 'pending' | 'approved' | 'rejected'

interface ReviewItem {
  id: string
  entityType: EntityType
  originalText: string               // 원본 경력 파일의 표현
  standardCandidate: string          // AI가 제안한 표준 엔티티 이름. new면 ""
  confidence: number                 // 0.0 ~ 1.0
  status: ReviewStatus
  standardId: string | null          // standardCandidate의 표준 ID. new면 null
  reviewReason: ReviewReason         // undecidable: 후보 중 하나로 못 고름 · new: 표준 목록에 없음
  correctedStandardId: string | null // rejected일 때 HR이 고른 표준 ID
  occurrenceCount: number            // 같은 표현이 나온 횟수
  memberIds: string[]                // 이 표현이 나온 직원
  sources: SourceRef[]               // 나온 위치 전부
  createdAt: string
  reviewedAt: string | null
}

interface SourceRef {
  fileId: string
  line: number
  rowId: string
  decisionId: string                 // Decision.id
}
```

### ReviewDetail / 검토 상세

`ReviewItem`의 모든 필드에 아래가 추가됩니다.

```ts
interface ReviewDetail extends ReviewItem {
  candidates: StandardCandidate[]    // 표준 후보 비교 (점수 높은 순)
  reason: string                     // 판정 근거 문장
  context: {                         // 첫 번째 발생 위치의 원문 앞뒤 행
    fileId: string
    fileName: string
    previousRow: SourceRow | null
    row: SourceRow
    nextRow: SourceRow | null
  }
  history: ReviewHistory[]           // 오래된 순
}

interface StandardCandidate {
  standardId: string
  name: string
  score: number
  attrs: Record<string, unknown>     // 프로젝트: businessType·stage·domainId·domainName·projectYear·contractStart·contractEnd·clients
                                     // 고객사: legalName·groupName / 기술: kind / 역할: 없음
}

interface SourceRow {
  rowId: string
  line: number
  cells: Record<string, string>
}

interface ReviewHistory {
  action: 'created' | 'approved' | 'rejected'
  actor: string                      // 'jev' 또는 HR 사용자 ID
  at: string
  fromStandardId: string | null
  toStandardId: string | null
  note: string
}
```

**사용 화면:** HR 대시보드 검토 목록, 검토 상세 (`/hr`, `/hr/review/:id`)
**샘플:** `mock/sample/reviews.json`, `mock/sample/review-details.json` (검토 ID → 상세)
**BE 엔드포인트 예정:** `GET /api/reviews`, `GET /api/reviews/:id`, `PATCH /api/reviews/:id`

---

## GraphData / 인재 관계 그래프

확정된 판정(`auto`·`approved`·`rejected`)만 그래프에 들어갑니다. 역할은 노드가 아니라 `참여` 관계의 속성입니다.

```ts
type NodeType = 'employee' | 'project' | 'company' | 'skill'
type GraphRelation = '참여' | '보유' | '수행 대상' | '함께 일함'

interface GraphNode {
  id: string                         // 직원은 V###, 나머지는 표준 ID
  type: NodeType
  label: string
  standardId?: string
  domainId?: string | null           // 프로젝트 노드만. 표준 프로젝트의 도메인
  domainName?: string | null
}

interface GraphEdge {
  id: string
  source: string                     // GraphNode.id
  target: string                     // GraphNode.id
  relation: GraphRelation
  // 관계별 속성 (아래 표)
  roles?: string[]
  startDate?: string | null
  endDate?: string | null
  sourceRowIds?: string[]
  origin?: 'jev' | 'hr'
  directed?: boolean
  projectIds?: string[]
  totalOverlapMonths?: number
}

interface GraphData {
  nodes: GraphNode[]
  edges: GraphEdge[]
}
```

| relation | 방향 | 속성 |
|---|---|---|
| `참여` | 직원 → 프로젝트 | roles, startDate, endDate, sourceRowIds, origin |
| `수행 대상` | 프로젝트 → 고객사 | origin |
| `보유` | 직원 → 기술 | sourceRowIds |
| `함께 일함` | 직원 ↔ 직원 (`directed: false`) | projectIds, totalOverlapMonths |

**사용 화면:** 그래프 (`/hr/graph`)
**샘플:** `mock/sample/graph.json` (노드 462 · 연결선 1,174)
**BE 엔드포인트 예정:** `GET /api/graph`

---

## 화면-데이터 매핑

| 경로 | 역할 | 사용 데이터 | 현재 상태 |
|---|---|---|---|
| `/login` | 전체 | — | 목업 계정(`hr`, `pm`)으로 로그인 |
| `/hr` | HR | UserRow[] (`mockUsers`), ReviewItem[] (대기 건수) | Mock — 사용자 목록은 `mock/index.ts`의 가상 인물 |
| `/hr/review` | HR | ReviewItem[] | Mock (샘플 JSON) |
| `/hr/review/:id` | HR | ReviewDetail | Mock (샘플 JSON), 검토 저장은 메모리에만 반영 (`saveReview`) |
| `/hr/graph` | HR | GraphData | Mock (샘플 JSON, 그래프 미구현) |
| `/pm/graph` | PM | GraphData | Mock (그래프 미구현) |
| `/career/upload` | HR·PM | — | 파일 선택·검증만, 제출은 Mock (BE 예정: `POST /api/files`) |
| (미정) | HR | MemberResult | 화면 미구현, 샘플 있음 |
