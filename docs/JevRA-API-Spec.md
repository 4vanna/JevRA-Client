# JevRA API 명세서

| 항목 | 내용 |
|---|---|
| 문서 상태 | 기존 v0.1 협의안 · v3.0 대조 후 재작성 필요 (확정 계약 아님) |
| 기준 | 2026-11-16 · JevRA-Client `feat/JEV-53-app-mockup` 작업본 |
| 기준 소스 | `web/src/App.tsx`, `web/src/pages/`, `web/src/types/index.ts`, `web/src/mock/`, `docs/model.md` |
| 기본 경로 | `/api` |
| 전송 형식 | JSON · 파일 제출은 `multipart/form-data` |

현재 화면은 샘플 데이터와 기기 내 저장소로 동작한다. 이 문서의 엔드포인트, 상태 코드, 인증 방식과 서버 정책은 **구현을 위한 제안 계약**이다. 기존 모델 문서에 예정된 `/api/files`, `/api/reviews`, `/api/graph` 경로와 핵심 모델 이름은 유지했다. 화면에서 사용하는 한국어 입력 라벨과 배열은 전송용 필드로 명시적으로 변환한다.

## 2026-11-23 v3.0 대조 결과

### 2026-12-01 #23 프론트 로컬 구현

최신 외부 API 기준은 [Notion API 기본 명세](https://app.notion.com/p/423dc7eddff1813b883ae9fe20cd5b91)다. 현재 Notion의 경력 파일 경로는 `/api/v1/profile-files`이며, 아래 8장의 `/api/files`는 예전 협의안이다. 이번 변경은 서버를 연결하지 않으며 로컬 화면용 타입을 서버 DTO로 확정하지 않는다.

- API-019(목록)·020(상태)에 대응할 서비스는 `getProfileFiles`·`getProfileFile`. 승인된 제출과 이관 파일을 공통 목록으로 반환한다.
- API-022(AI 처리 재시도)와 API-026(그래프 반영 재시도)에 대응할 경계는 `retryFileProcessing`. 실제 HTTP 분기는 서버 연동 단계에 구현한다. 그래프만 실패한 경우 완료된 앞 단계를 유지하고, 파싱 실패는 수정 재업로드한다.
- API-023(원문 행)에 대응하는 `getFileExtraction`은 파일 ID로 보존된 원문·전체 행을 조회한다. 구성원 ID가 같아도 다른 파일 버전의 결과를 대신 표시하지 않는다.
- 정규화 검토 목록은 `getReviewList(fileId?)`로 해당 파일 출처를 가진 항목만 반환한다. 같은 원문에 대한 판정 적용 범위는 기존 전체 출처 규칙을 유지한다.
- 대시보드·처리 목록·선택 상세는 동일한 로컬 데이터에서 집계한다. 제출의 처리 상태는 기존 `submission.processing`을 공유하며 재처리는 승인 상태를 바꾸지 않는다. 수동 횟수와 자동 재시도 횟수는 구분한다.
- 실제 상태 폴링, 출처·요약·재시도 가능 필드의 서버 DTO 매핑, 업로드·S3·AI·DB·그래프 처리 엔진과 일괄 이관 실행은 연결하지 않았다.

최신 기준은 [요구사항정의서](https://jevra.atlassian.net/wiki/spaces/4/pages/5701637)와 [데이터 정리 v3.0](https://jevra.atlassian.net/wiki/spaces/4/pages/12058626/v+3.0) 두 문서다. 아래 기존 본문은 이전 화면에서 도출한 협의안으로, 다른 Confluence 문서나 현재 AI 데이터의 확정 계약을 뜻하지 않는다. [상세 점검](model.md)을 먼저 확인한다.

| 기존 절 | 재작성/확인할 부분 |
|---|---|
| 1 공통 | 관계형 데이터와 화면 DTO 구분. 다중값·nullable·원문 날짜 및 현재/미확인 구분. ID 및 필드 대응 확정 |
| 2~4 권한·사용자 | 관리자/영업 역할 매핑, 팀장 소속 범위, PM 허용 필드. 모든 대화·그래프·근거 조회에 같은 권한 적용 |
| 5 표준 | 새 표준 목록과 필드·참조 구조 재확인. 판정/등록 대상 및 검색 계약 확정 |
| 6 경력 입력 | 단일 company/domain/role 가정, expertise 병합, 자유 기간·숙련도 코드를 재검토. 업무 출처·역할 상세·기술 버전·병합 프로젝트 지원 |
| 7 승인 후 처리 | 기존 상급자 승인 흐름의 제품 범위 확인. 서버 작업 상태와 실제 정규화/저장/그래프 완료 구분 |
| 8 파일 | Markdown 원본 저장·상태·원문 위치 연결. 기존 추가 확장자·크기 제한은 현재 UI 가정으로 별도 확인 |
| 9 검토 | 상위 10개 표준 후보, 승인/반려/수정 의미 분리, 판정 근거·이력·별칭/관계/그래프 갱신 |
| 10 그래프·검색 | 역할 노드 및 사용/수행 관계, 대화·보완 질문·조건 유지·분석·상위 10명 추천·가용 여부·근거 경로 동기화 |
| 11 검증 | 7개 상황, 기준일·계산식·비교 집단, 미확인 사유, 권한 범위와 비기능 요구사항 연결 |

FR-04의 대화형 분석과 FR-05·06의 집계/비교/추천은 기존 검색 계약에 일부 필드를 추가하는 것만으로 충족되지 않는다. 요청 조건, 응답의 기준 시점·계산 기준·근거·미충족/미확인 상태와 그래프 참조를 함께 설계해야 한다. 엔드포인트 경로와 실제 AI 응답 구조는 두 문서만으로 확정하지 않는다.

기존 샘플은 삭제했으며 화면은 빈 상태로 동작한다. 이 문서의 JSON 예시는 과거 협의안 설명용이고 실행 데이터가 아니다.

현재 화면의 데이터 접근은 `web/src/services/`의 비동기 함수로 분리했다. 구현은 `web/src/mock/`의 로컬 저장을 사용하고, 아직 HTTP 요청은 하지 않는다. 백엔드 명세 확정 시 서비스 함수의 입출력과 응답 변환을 맞춰 실제 호출로 교체한다. 서비스 함수명이 이 문서의 엔드포인트가 확정됐다는 뜻은 아니다.

## 목차

1. [공통 계약](#1-공통-계약)
2. [화면·권한 매핑](#2-화면권한-매핑)
3. [인증·세션](#3-인증세션)
4. [HR 사용자 관리·프로필](#4-hr-사용자-관리프로필)
5. [표준 목록·신규 등록](#5-표준-목록신규-등록)
6. [경력 입력·제출·마이페이지](#6-경력-입력제출마이페이지)
7. [상급자 평가·승인 후 처리](#7-상급자-평가승인-후-처리)
8. [파일 사전 검증·추출 결과](#8-파일-사전-검증추출-결과)
9. [정규화 검토](#9-정규화-검토)
10. [인재 그래프·검색](#10-인재-그래프검색)
11. [알림·예외 처리·연동 체크리스트](#11-알림예외-처리연동-체크리스트)

## 1. 공통 계약

### 1.1 요청과 응답

| 항목 | 계약 |
|---|---|
| 키 이름 | JSON은 `camelCase`. 경로의 `{id}` 등은 URL 인코딩한다. |
| 식별자 | 불투명 문자열. 사용자 ID, 사번, 파일 ID, 표준 ID는 서로 다른 식별자다. 표준 ID 조회에는 유형을 함께 사용한다. |
| 날짜 | 사건 시각은 UTC ISO 8601 문자열 `2026-11-16T01:40:00Z`. 날짜 입력은 `YYYY-MM-DD`. 월 단위 원문은 `YYYY-MM`을 유지한다. 날짜가 없는 값은 `null`로 표현한다. |
| 빈 값 | 목록은 `[]`. 필드가 알려지지 않았거나 해당하지 않으면 계약에 따라 `null`. PATCH의 미전송 필드는 기존 값을 유지한다. |
| 성공 응답 | 단건은 리소스 객체를 바로 반환한다. 생성은 보통 `201`과 `Location`, 변경은 `200`과 최신 객체, 본문이 없는 삭제·종료는 `204`를 반환한다. |
| 비동기 작업 | 접수는 `202`. 작업 식별자 및 조회 URL을 반환한다. 최종 완료 여부는 작업 조회 응답으로 판단한다. |
| 목록 | `page`는 1부터 시작. 기본 `pageSize=20`, 최대 100. HR 사용자 목록은 창 높이에 맞춘 값을 보낸다. 대량 데이터 변경 중에는 페이지 경계가 달라질 수 있으므로 고정 목록이 필요한 백그라운드 작업에는 배치 식별자를 사용한다. `total`은 검색·필터 적용 후 전체 개수다. |
| 정렬 | 기본 정렬은 리소스별로 명시하며 동률은 ID로 정렬한다. 페이지 범위를 벗어나면 `200`과 빈 목록을 반환한다. |
| 변경 충돌 | 사용자 관리, 제출 검토·재제출, 정규화 검토에는 리소스의 `version`을 보낸다. 서버는 현재 버전과 상태를 함께 검사한다. |
| 요청 중복 | 파일 업로드, 제출, 승인·작업 재시도 같은 POST에 `Idempotency-Key`를 사용한다. 동일 호출자·경로·키·내용은 기존 결과를 반환하며 같은 키에 내용이 다르면 `409`. |
| 추적 | 응답에 `X-Request-Id`를 제공한다. 오류 응답 본문에도 같은 식별자를 넣는다. |
| 민감정보 | 이력 원문, 접근 토큰, 암호, 개인정보는 일반 로그나 분석 이벤트에 남기지 않는다. 민감 리소스 응답은 `Cache-Control: no-store`를 사용한다. |

```ts
type ListResponse<T> = {
  items: T[]
  total: number
  page: number
  pageSize: number
}

type ApiError = {
  code: string
  message: string
  requestId: string
  fieldErrors?: Array<{ field: string; code: string; message: string }>
  details?: Record<string, unknown>
}
```

```json
{
  "code": "VALIDATION_ERROR",
  "message": "입력 내용을 확인해 주세요.",
  "requestId": "req_01",
  "fieldErrors": [
    { "field": "entries.projects[0].project.name", "code": "REQUIRED", "message": "프로젝트명을 입력해 주세요." }
  ]
}
```

| HTTP | 대표 코드 | 사용 조건 |
|---|---|---|
| 400 | `INVALID_REQUEST` | 본문 형식 오류, 잘못된 페이지·쿼리 값 |
| 401 | `AUTH_REQUIRED`, `INVALID_CREDENTIALS`, `SESSION_EXPIRED` | 미로그인, 인증 실패, 세션 만료 |
| 403 | `FORBIDDEN` | 역할에 해당 기능 권한이 없음 |
| 404 | `NOT_FOUND` | 리소스가 없거나 타인의 제출·팀 범위 밖 리소스라 존재를 노출할 수 없음 |
| 409 | `VERSION_CONFLICT`, `INVALID_STATE_TRANSITION`, `DUPLICATE_STANDARD`, `IDEMPOTENCY_CONFLICT` | 변경 충돌, 상태 불일치, 중복 |
| 413 / 415 | `FILE_TOO_LARGE` / `UNSUPPORTED_MEDIA_TYPE` | 용량 제한 또는 형식 위반 |
| 422 | `VALIDATION_ERROR`, `FILE_EMPTY`, `FILE_DUPLICATE` | 필수 값 누락, 날짜 범위 오류, 빈 파일, 중복 파일 |
| 429 | `RATE_LIMITED` | 호출 제한. 가능한 경우 `Retry-After` 제공 |
| 500 / 503 | `INTERNAL_ERROR` / `SERVICE_UNAVAILABLE` | 서버 오류 또는 일시 중단. 완료 여부가 불명확한 변경은 같은 멱등 키로 재시도 |

### 1.2 인증과 접근 범위

로그인·인증 시작·완료와 비밀번호 재설정 요청 외에는 세션이 필요하다. 웹은 같은 출처의 보안 세션 쿠키를 우선 제안한다. Electron은 시스템 브라우저 인증과 앱 세션 교환을 우선 검토한다. 실제 세션 전달 방식은 배포 구성과 사내 인증 제공자에 맞춰 확정한다. 쿠키를 쓰는 변경 요청에는 CSRF 검증을 적용한다.

서버는 사용자 본인의 데이터, 상급자 보고 라인, HR 관리 범위를 별도로 검사한다. 프론트엔드에서 버튼을 숨기는 동작은 서버 인가를 대체하지 않는다. 조직 단위 격리가 필요한 경우 목록·검색·그래프에도 같은 범위를 적용한다.

## 2. 화면·권한 매핑

| 현재 화면 경로 | 역할 | 필요 계약 |
|---|---|---|
| `/login` | 미인증 | 로그인, SSO 시작·완료, 비밀번호 재설정 요청 |
| `/hr` | HR | 사용자 목록·수정·PM 권한·삭제, 정규화 대기 건수 |
| `/hr/standards`, `/hr/standards/new` | HR | 유형별 표준 조회·검색, 등록 |
| `/hr/review`, `/hr/review/:id` | HR | 정규화 목록·상세·확정, 신규 표준 등록 후 검토 복귀 |
| `/hr/graph`, `/pm/graph` | HR·PM·상급자 | 그래프 요약·관계 조회, 자연어 검색·근거 |
| `/career/upload` | 전체 로그인 역할 | 본인 프로필, 입력 옵션, 직접 입력·파일 제출, 보완 재제출 |
| `/me`, `/me/submissions/:id`, `/me/submissions/:id/saved` | 본인 | 프로필, 제출 목록, 원본·저장본 비교, 로그아웃 |
| `/manager/review` | 상급자 | 담당 팀원 제출 목록·상세(승인된 md와 제출 md를 비교한 변경 표시, 스크롤바 변경 위치), HR 전송(최종 승인), 보완 요청. 승인 후 처리 상태는 HR 경력 처리 현황에서만 본다 |
| `/career/file-processing`, `/career/extraction`, `/career/normalization` | HR·상급자 | 파일 검증·작업, 항목 추출, 정규화 결과 조회 |

목업 계정은 `hr`, `pm`, `employee`, `manager`이며 실제 로그인에는 사번 또는 이메일을 사용한다. 현재 `pm` 부여·회수는 일반 구성원과 PM 간 전환 UI다. HR·상급자 기본 역할 부여는 별도 관리자 업무로 확정이 필요하다.

## 3. 인증·세션

| 메서드 | 경로 | 요청 | 성공 응답 |
|---|---|---|---|
| POST | `/api/auth/login` | `identifier`, `password` | 200 · `{ user, expiresAt }`, 세션 발급 |
| GET | `/api/auth/session` | 현재 세션 | 200 · `{ user, expiresAt }` |
| POST | `/api/auth/logout` | 현재 세션 | 204 · 세션 종료 |
| GET | `/api/auth/sso/start` | 등록된 클라이언트 구분 필요 시 `client=web\|electron` | 302 · 사내 인증 페이지 |
| GET | `/api/auth/sso/callback` | 인증 제공자가 전달하는 콜백 | 웹 세션으로 연결 또는 Electron 교환 절차 시작 |
| POST | `/api/auth/sso/exchange` | Electron용 일회용 `handoffCode` | 200 · 앱 세션 정보. 해당 구성 채택 시 사용 |
| POST | `/api/auth/password-reset-requests` | `identifier` | 202 · `{ "accepted": true }` |

로그인 요청 예시

```json
{ "identifier": "20231234", "password": "<입력한 비밀번호>" }
```

로그인 성공 예시

```json
{
  "user": { "id": "usr_015", "employeeNumber": "20231234", "name": "이도현", "role": "employee" },
  "expiresAt": "2026-11-16T10:40:00Z"
}
```

- `role`: `hr | pm | employee | manager`. 로그인 성공 후 이 값을 바탕으로 현재 화면의 시작 경로를 선택한다.
- 잘못된 사번·비밀번호는 공통 `401 INVALID_CREDENTIALS`. 재설정 요청은 계정 존재 여부와 관계없이 동일한 접수 응답을 사용한다.
- 브라우저 새로고침 또는 Electron 앱 재실행 시 세션 조회로 로그인 상태를 복원한다. 수명, 갱신, 앱 저장 방식과 SSO 콜백 규격은 인증팀 확정 사항이다.

## 4. HR 사용자 관리·프로필

| 메서드 | 경로 | 권한 | 계약 |
|---|---|---|---|
| GET | `/api/users` | HR | `q`로 이름·팀·직무 조회. `teamId`, `jobId`, `pmEnabled`, `page`, `pageSize` 지원. 기본 이름순. |
| GET | `/api/users/{userId}` | HR | 사용자 상세 및 최신 버전 조회. 응답 ETag 예시 `"3"` |
| PATCH | `/api/users/{userId}` | HR | `teamId`, `jobId`, `position` 중 변경할 값과 `version` 전송. 200 · 사용자 객체 |
| PATCH | `/api/users/{userId}/pm-permission` | HR | `{ enabled, version }`. 200 · 변경 후 `role`, `pmEnabled`, `version`을 포함한 사용자 객체 |
| DELETE | `/api/users/{userId}` | HR | `If-Match`에 조회한 리소스 버전의 ETag. 204 · 목록과 로그인에서 제외 |
| GET | `/api/me/profile` | 본인 | 조직 정보, 사용자 이름·역할, 읽기 전용 경력 입력 필드 및 보유 기술 |
| GET | `/api/reviews/summary` | HR | `{ pendingCount, completedCount }`. 대시보드 건수는 페이지에 표시된 행 개수와 독립 |

```ts
type UserRow = {
  id: string
  employeeNumber: string
  name: string
  teamId: string | null
  teamName: string | null
  jobId: string | null
  jobName: string | null
  position: string | null
  role: 'hr' | 'pm' | 'employee' | 'manager'
  pmEnabled: boolean
  version: number
}
type Profile = UserRow & {
  gradeId: string | null
  gradeName: string | null
  skillsetLevel: 1 | 2 | 3 | 4 | 5 | null
  skills: Array<{ id: string | null; name: string }>
}
```

```json
{ "teamId": "T001", "version": 3 }
```

팀·직무·직책 수정은 한 엔드포인트를 쓰되 화면에서는 별도 모달로 열 수 있다. 성공 시 최신 행을 사용하고 변경 완료 모달을 표시한다. 삭제는 업무 이력 보존을 위해 비활성화를 우선 제안한다. 기존 이력의 작성자 표시는 유지하며, 권한 변경·비활성화 후 세션 처리와 감사 기록은 서버에서 처리한다. 삭제나 권한 회수가 허용되지 않는 대상은 영향 범위를 합의한 뒤 `409`로 응답한다.

## 5. 표준 목록·신규 등록

| 메서드 | 경로 | 권한 | 계약 |
|---|---|---|---|
| GET | `/api/standards/{type}` | HR | `q`, `page`, `pageSize`. ID·명칭·별칭 검색. 기본 ID순 |
| GET | `/api/standards/{type}/{standardId}` | HR | 단건 및 유형별 필드 |
| GET | `/api/standards/{type}/suggestions` | 권한 있는 로그인 역할 | `q`, `limit`, `jobId`(스킬셋 선택 시). 경력 입력과 등록 미리보기용 |
| POST | `/api/standards/{type}` | HR | `{ name, aliases, attributes }`. 201 · 생성된 표준, 서버가 ID를 발급 |

공통 응답은 `{ id, type, name, aliases, attributes }`. 표준 참조 키는 `(type, id)`이다. `attributes`에서 참조 필드가 있는 경우 ID를 저장하고 목록 응답에는 표시용 명칭도 제공한다.

| `type` | 표시 이름 | `attributes` 예시 및 입력 |
|---|---|---|
| `company` | 고객사 | `legalName` 필수, `abbreviation`, `groupName` |
| `project` | 프로젝트 | `companyId`, `companyName`, `domainId`, `domainName`, `year`, `businessType` |
| `skill` | 기술 | `kind` |
| `role` | 수행 역할 | 추가 필드 없음 |
| `job` | 직무 | `definition` |
| `grade` | 직무등급 | 추가 필드 없음 |
| `skillset` | 스킬셋 | `jobId` 필수, `jobName`, `scope` |
| `domain` | 도메인 | `projectCount` 조회 전용 |
| `team` | 팀 | `startedYear`, `endedYear` (`null`이면 현재 사용) |

대시보드에서 고객사·스킬셋을 등록한다. 검토 상세에서 진입하면 검토 대상의 유형으로 등록하며, 현재 화면이 허용하는 유형은 `company | project | skill | role`이다. 다른 유형은 목록 조회 계약만 필요하다. 등록 후 받은 ID로 검토 상세에 돌아간다. 표준 생성과 정규화 결과 확정은 별도 요청이며, 검토자가 최종 값을 확인하고 저장한다.

```http
POST /api/standards/company
Content-Type: application/json
```

```json
{
  "name": "새봄저축은행",
  "aliases": ["새봄은행"],
  "attributes": { "legalName": "새봄저축은행 주식회사", "abbreviation": "SAEBOM", "groupName": null }
}
```

같은 유형과 비교 기준으로 중복되면 `409 DUPLICATE_STANDARD`. `details.existingStandardId`와 표시명을 제공하면 화면에서 기존 표준을 선택할 수 있다. 대소문자·유니코드 정규화·공백·별칭 충돌의 구체적인 기준은 데이터팀과 확정한다.

## 6. 경력 입력·제출·마이페이지

### 6.1 엔드포인트

| 메서드 | 경로 | 요청 및 응답 |
|---|---|---|
| GET | `/api/me/profile` | 읽기 전용 소속 팀·직무·직무등급·스킬셋 수준. 서버 `users/me`에 `team`이 오기 전까지 화면은 HR 사용자 목록의 팀을 쓴다 |
| GET | `/api/me/career/latest` | 입력창을 채울 최신 md `{ markdown, source: 'approved' \| 'submitted', submissionId, status }`. 승인 대기·보완 요청 건이 있으면 그 제출 md, 없으면 승인된 md(S3). 기록이 없으면 `{ markdown: null, source: null, submissionId: null, status: null }` |
| POST | `/api/me/submissions` | `{ kind: "markdown", markdown, fileName? }`. 201 · `Submission`. 승인 대기 건이 있으면 409 `SUBMISSION_PENDING`, 승인된 md와 해시가 같으면 409 `SAME_AS_APPROVED`. 이전 `{ kind: "direct", entries }`·`{ kind: "file", fileId }`는 기존 제출 조회용으로만 남긴다 |
| GET | `/api/me/submissions` | `status`, `kind`, `page`, `pageSize`. 최신 제출순 |
| GET | `/api/me/submissions/{submissionId}` | 최신 제출 버전의 읽기 전용 상세 |
| POST | `/api/me/submissions/{submissionId}/resubmit` | 보완 요청 건만. `{ version, markdown, fileName? }`. 200 · 같은 제출 ID의 새 버전. 409 규칙은 새 제출과 같다 |
| GET | `/api/me/submissions/{submissionId}/comparison` | 반영 완료 건의 `original`, `saved`, `changes` |

**12/1 확정 제출 흐름.** 프론트는 입력창 전체를 md 하나로 만들어 언제나 md 전체를 보낸다. md 해석(업로드 → 입력창 채우기), 입력창 → md 생성, 임시 저장(이 PC), 승인된 md와 같은지 사전 검사는 프론트가 한다. md 업로드는 입력창만 채우고 표준값 비교·'확인 필요' 표시는 하지 않는다(표준 대조는 HR 전송 뒤 정규화). 필수 항목·날짜 형식 검사는 제출할 때 한다. 행 단위 삭제 요청(`deletedRows`)과 '이미 등록됨' 제외는 없앴다.

- 한 번에 한 건만 제출한다. 승인 대기 중에는 입력·제출을 막는다. 보완 요청 중이면 그 제출 건을 고쳐 다시 낸다.
- 승인 전 제출 md는 S3 정식 위치가 아니라 제출 건 데이터(DB 또는 S3 임시 위치)에 둔다.
- 팀장 HR 전송 때 제출 md를 정식 md로 S3에 저장하고, 이 사람에게 이어진 연결관계(엣지)만 모두 지운 뒤 파싱·전처리·정규화를 다시 해서 새로 만든다. 프로젝트·고객사·기술 같은 엔티티 노드는 다른 사람과도 이어져 있어 지우지 않는다.
- 새 md가 승인된 md와 완전히 같으면 프론트가 먼저 막고("이미 제출된 내용과 같아요"), 서버도 해시로 다시 검사한다.
- 스킬셋 레벨 이력은 남기지 않는다.

아래 6.2의 항목별 `entries` 페이로드는 이전 직접 입력 협의안이다. md 표의 열 이름이 같은 필드를 뜻한다.

직접 입력과 파일 제출은 공통 제출 리소스를 사용한다. 파일은 먼저 `POST /api/files`로 업로드하고, 받은 `fileId`를 제출에 연결한다. 업로드 상태와 상급자 승인 상태는 독립적이다. 서버는 파일 소유권과 파일 처리 상태를 검사하며, 파싱이 진행 중이면 승인 버튼을 열 수 있는지 여부를 응답에 표시한다. 화면에서 항목을 추가·접기·삭제하는 편집 상태는 전송하지 않는다.

### 6.2 직접 입력 페이로드

`TextReference = { name: string; standardId?: string }`. 항목이 표준 목록에 없더라도 원문 `name`을 입력할 수 있다. 서버가 확인한 경우에만 ID로 확정한다. 같은 목록 내 항목 연결과 비교를 위해 각 행에서 `clientEntryId`를 제공한다. 서버는 성공 응답에 안정적인 `entryId`를 부여한다.

| 그룹 | 화면 항목과 전송 필드 |
|---|---|
| `projects[]` | 프로젝트명 `project: TextReference` **필수** · 고객사 `company` · 도메인 `domain` · 수행 역할 `role` (각 `TextReference`) · 시작일 `startDate` · 종료일 `endDate` · 프로젝트 사용 기술 `skills: TextReference[]` · 고객 커버 범위 `customerScope` · 주요성과 및 수행 내용 `achievements` |
| `expertise[]` | 스킬셋 `skillset: TextReference` · 직무별 경력 `jobExperienceText` · 보유 기술 분류 `skillCategory` · 보유 기술 `skills: TextReference[]` · 숙련도 `proficiency: beginner｜intermediate｜advanced` · 경력 기간 `experiencePeriodText` · 핵심 역량 `coreCompetencies` |
| `assignments[]` | 팀 이름 `team: TextReference` **필수** · 발령 기간 `periodText` · 수행 업무 및 조직 맥락 `responsibilities` |
| `certificates[]` | 자격증명 `name` **필수** · 발급기관 `issuer` · 구분 `category` · 취득일 `obtainedOn` |
| `activities[]` | 활동명 `name` **필수** · 구분·유형 `category` · 활동 기간 `periodText` · 활동 설명 `description` |
| `awards[]` | 포상명 `name` **필수** · 수여 주체 `issuer` · 수상일 `awardedOn` · 포상 사유 `reason` |

완전히 빈 행은 제외한다. 제출하려면 유효 항목이 한 개 이상 있어야 한다. 양쪽 날짜가 모두 있으면 `endDate >= startDate`. 텍스트 기간은 화면에서 자유 입력하므로 그대로 보존한다. 본문 크기, 항목별 글자 수와 최대 행 수는 서버 운영 제약과 함께 확정한다. 현재 목업에서 전체 입력을 비울 수 있는 동작은 기존 제출 삭제로 간주하지 않는다.

```json
{
  "kind": "direct",
  "entries": {
    "projects": [
      {
        "clientEntryId": "entry_local_01",
        "project": { "name": "차세대 구축" },
        "company": { "name": "SKT" },
        "role": { "name": "백엔드 개발" },
        "startDate": "2024-04-01",
        "endDate": "2024-09-30",
        "skills": [{ "name": "Java", "standardId": "S001" }, { "name": "Spring" }],
        "achievements": "계정계 API 응답 개선 및 테스트 자동화"
      }
    ]
  }
}
```

### 6.3 제출 상태와 저장본 모델

```ts
type Submission = {
  id: string
  author: { id: string; name: string }
  kind: 'direct' | 'file'
  title: string
  status: 'pending' | 'revision' | 'approved'
  version: number
  revisionNumber: number
  createdAt: string
  submittedAt: string
  updatedAt: string
  approvedAt: string | null
  revisionReason: string | null  // 보완 요청 사유
  levelReason: string | null     // 레벨 부여 사유 (HR 전송 때만)
  file: { id: string; name: string; sizeBytes: number } | null
  canApprove?: boolean
  processing: Processing | null  // 승인 완료 이후에만 값이 있다
}

type StageStatus = 'waiting' | 'running' | 'done' | 'failed' | 'skipped'
type Processing = {
  jobId: string
  stages: { normalize: StageStatus; hrReview: StageStatus; store: StageStatus; graph: StageStatus }
  failure: { stage: 'normalize' | 'hrReview' | 'store' | 'graph'; reason: string } | null
  retries: number  // 자동 재시도 횟수
}
```

상세 응답은 `entries` 또는 `extractedEntries`와 검토 이력을 추가한다. `canApprove`는 상급자 관점에서만 의미가 있으며 파일 처리 중이거나 승인 조건이 부족하면 `false`다.

| 상태 | 화면 표시 | 허용되는 다음 동작 |
|---|---|---|
| `pending` | 승인 대기 | 담당 상급자 HR 전송 또는 보완 요청 |
| `revision` | 보완 요청 | 제출자가 같은 방식으로 재제출 → `pending` |
| `approved` | 승인 완료 | 서버가 정규화 → HR 정규화 검토(애매한 값만) → DB 저장 → 그래프 반영 처리 |

처리 진행 상황은 승인 상태에 섞지 않고 `processing.stages`로 따로 보낸다. 단계 상태 `skipped`는 'HR 정규화 검토 해당 없음'이다. 처리 실패가 있어도 승인 상태는 `approved`로 유지되고, 모든 단계가 `done`이면 반영 완료로 보고 원문과 저장본을 비교할 수 있다. 재제출은 동일 ID에 새 버전을 생성하고 이전 제출 및 보완 의견 기록을 유지한다. 비교 API는 `{ submissionId, sourceRevisionNumber, original, saved, changes: [{ entryId, field, before, after }] }`을 반환한다. 파일 원문이 보존되지 않는 정책이라면 `original`에 추출 시점의 스냅샷을 사용하고 화면에 출처를 표시한다. 비교할 내용이 아직 없으면 `409 COMPARISON_NOT_READY`.

## 7. 상급자 평가·승인 후 처리

| 메서드 | 경로 | 요청 및 응답 |
|---|---|---|
| GET | `/api/manager/submissions` | 본인 담당 팀원 범위. `status`, `kind`, `memberId`, `page`, `pageSize`. 최신 제출순 |
| GET | `/api/manager/submissions/{submissionId}` | 제출 md 전체 `markdown`, 비교 기준인 그 팀원의 승인된 최신 md `approvedMarkdown`(첫 제출이면 `null`), 검토 의견·이력, `canApprove`, 버전. 비교(diff)는 프론트가 두 md로 계산한다 |
| POST | `/api/manager/submissions/{submissionId}/request-revision` | `{ version, revisionReason }`. 200 · `revision` 상태. 공백만 있는 사유는 422 |
| POST | `/api/manager/submissions/{submissionId}/send-to-hr` | `{ version, levelReason }`. 202 · 승인된 제출과 처리 작업. 공백만 있는 레벨 부여 사유는 422 |

제출 검토는 정규화 결과가 아니라 팀원이 입력한 md를 보여 준다. 승인된 md와 다른 표 줄만 추가·삭제로 표시하고(같은 내용이면 행 순서가 같을 때 유지), 레벨만 바뀐 스킬셋은 삭제 줄 바로 뒤에 추가 줄을 붙여 '레벨 변경'을 단다. 첫 제출은 강조·요약 없이 전체를 보여 준다. 팀장용 승인 후 처리 상태 화면과 API는 없앴다.

레벨 부여 사유는 HR 전송 때만, 보완 요청 사유는 보완 요청 때만 받는다. 팀장이 레벨 부여 사유를 따로 쓰던 사전 입력 API는 없앴다. 직무·직무등급·스킬셋·스킬셋 수준은 팀원이 경력 입력에서 직접 입력하고, 승인되어 등록된 값을 마이페이지 프로필에 보여 준다. 처리 실패 재시도는 상급자가 아니라 HR 경력 처리 현황에서 한다.

```json
{
  "id": "job_01",
  "submissionId": "sub_01",
  "status": "failed",
  "attempt": 1,
  "stages": [
    { "key": "approval", "status": "done" },
    { "key": "normalization", "status": "done" },
    { "key": "database", "status": "done" },
    { "key": "graph", "status": "failed", "error": { "code": "GRAPH_UNAVAILABLE", "message": "그래프 서버 연결에 실패했습니다.", "retryable": true } }
  ],
  "updatedAt": "2026-11-16T02:10:00Z"
}
```

작업 상태는 `queued | processing | done | failed`, 단계 상태는 `waiting | processing | done | failed`. 승인 응답을 받으면 화면은 약 2초 간격으로 상태를 조회하고, 완료·실패·화면 이탈 시 중단한다. 서버가 별도 조회 간격을 제공하면 우선 적용한다. 진행 중 재시도는 `409 JOB_ALREADY_RUNNING`. 완료한 DB 저장과 그래프 반영은 제출 버전별로 중복 생성되지 않아야 한다. 실패 상세에는 내부 스택이나 원문 대신 사용자에게 표시할 안정적인 코드와 메시지를 반환한다.

## 8. 파일 사전 검증·추출 결과

| 메서드 | 경로 | 권한·계약 |
|---|---|---|
| POST | `/api/files` | multipart의 `file` 한 개. 일반 제출은 세션 사용자가 소유자. 검증 배치 업로드는 `batchId`·`clientFileId` 추가. 201 · 파일 메타데이터와 처리 상태 |
| GET | `/api/files` | HR 또는 상급자 담당 범위. `memberId`, `status`, `batchId`, `page`, `pageSize` |
| GET | `/api/files/{fileId}` | 소유자 또는 담당자. 파일 크기·처리 상태·안전한 오류 메시지 |
| POST | `/api/file-batches/validate` | HR·상급자. `{ files: [{ clientFileId, name, sizeBytes, sha256, memberId?, maskingSummary? }] }`. 201 · 검증 배치 및 파일별 결과 |
| POST | `/api/file-batches/{batchId}/process` | HR·상급자. 검증을 통과하고 전송된 파일의 매핑 `{ files: [{ clientFileId, fileId }] }`. 202 · 처리 작업 |
| GET | `/api/file-batches/{batchId}` | HR·상급자. 배치 요약, 파일별 결과, 작업 상태 |
| GET | `/api/files/{fileId}/extraction` | HR·상급자 담당 범위. 안전하게 표시할 원문 일부, 추출 행, 확인 필요 사유 |
| GET | `/api/files/{fileId}/normalization` | HR·상급자 담당 범위. 기존 `MemberResult` 타입 기반. 상급자는 조회 전용 |

화면의 단일 파일 제한은 **10 MiB(10,485,760 bytes)**, 허용 확장자는 `.md`, `.docx`, `.pdf`, `.xlsx`다. 대소문자와 관계없이 비교하고 빈 파일을 거절한다. 서버는 확장자뿐 아니라 내용·MIME을 재검증한다. 배치에서 원문 보존 위치, 로컬 마스킹 실행 주체, 전송되는 파일 종류와 보관기간은 확정 사항이다. 검증 요청에는 원문 파일 대신 메타데이터와 마스킹 건수만 보낸다. 배치 업로드의 대상 사용자는 검증 배치의 파일 항목에서 서버가 결정한다. 클라이언트가 전송한 사용자 ID만으로 타인 소유 파일을 만들 수 없다. 업로드된 데이터의 미사용 파일 정리 정책도 합의한다.

### 8.1 호출 순서

| 용도 | 순서 |
|---|---|
| 본인 파일 제출 | 파일 선택·검사 → `POST /api/files` → 받은 `fileId`로 `POST /api/me/submissions` → 제출 내역 조회 |
| 본인 파일 보완 | 새 파일 업로드 → 받은 `fileId`와 제출 `version`으로 `POST /api/me/submissions/{submissionId}/resubmit` |
| 일괄 처리 | `validate`로 배치 생성 → 통과 파일만 `batchId`·`clientFileId`와 함께 업로드 → `process`에서 배치와 업로드 파일 연결 → 배치 상태 조회 → 파일별 추출·정규화 결과 조회 |

배치 업로드는 `process` 전까지 대기한다. `processing`은 파일 준비 작업 전체를 대표하며, 배치에서 실행 시작 여부는 배치의 작업 상태로 표시한다. 검증 목록의 이름·크기·해시는 업로드 결과와 대조한다. 마스킹 파일을 전송하는 경우 원본 해시와 전송용 해시를 구분한 계약이 필요하다.

### 8.2 리소스와 예시

`FileItem`은 기존 타입의 `id`, `name`, `uploadedAt`, `status`, `memberId`, `projectRowCount`, `decisionCount`, `pendingReviewCount`, `excludedCount`, `errorMessage`에 `sizeBytes`, `mediaType`, `batchId`, `errorCode`를 추가한다. 파일 상태는 `processing | done | error`. 집계가 아직 없으면 `null`을 반환한다.

배치 파일별 판정은 `eligible | duplicate | empty | invalid | review_required`. 요약은 `total`, `eligibleCount`, `duplicateCount`, `emptyCount`, `invalidCount`, `reviewRequiredCount`다. 중복은 조직 및 동일 업로드 범위 안에서 판단한다. 대상 사용자 연결이 명확하지 않으면 `review_required`를 쓴다.

```json
{
  "fileId": "file_01",
  "status": "done",
  "sourceExcerpt": "2024.04–2024.09 한빛은행 차세대 구축에서 계정계 API 개발",
  "items": [
    {
      "rowId": "file_01:12",
      "line": 12,
      "project": "차세대 구축",
      "company": "한빛은행",
      "role": "백엔드 개발",
      "skills": ["Java", "Spring"],
      "startDate": "2024-04",
      "endDate": "2024-09",
      "status": "extracted",
      "issues": []
    }
  ],
  "total": 1,
  "reviewRequiredCount": 0
}
```

추출 행 상태는 `extracted | review_required`. `issues[]`는 `{ code, field, message }`이며 기간 누락처럼 검토할 항목의 이유를 반환한다.

정규화 상세인 `MemberResult`는 `{ memberId, fileId, fileName, summary, rows }` 형식이다. `summary`는 `totalYears`, `tenureYears`, `projectRowCount`, `decisionCount`, `statusCounts`를 담는다. 각 행은 `rowId`, `line`, `cells`, `periodGroup`, `startDate`, `endDate`, `decisions[]`를 제공한다. `cells`는 원문 열과 값을 보존하며, 날짜를 알 수 없으면 `null`을 사용한다. 처리 전 조회는 `409 FILE_NOT_READY`, 처리 실패한 파일의 상세는 `200`과 `status: "error"`로 표시한다. 화면의 샘플 추출 결과에는 실제 문서 분석이 연결되어 있지 않다.

## 9. 정규화 검토

| 메서드 | 경로 | 권한·계약 |
|---|---|---|
| GET | `/api/reviews/summary` | HR · 대기/완료 건수 |
| GET | `/api/reviews` | HR · `memberId`, `entityType`, `status`, `fileId`, `page`, `pageSize`. 기본 검토 대기 우선·최신순 |
| GET | `/api/reviews/{reviewId}` | HR · 원문 위치와 앞뒤 행, 후보 점수와 근거, 검토 이력 |
| PATCH | `/api/reviews/{reviewId}` | HR · `{ standardId, note?, version }`. 200 · 확정된 `ReviewDetail` |

`ReviewItem`은 코드의 `id`, `entityType`, `originalText`, `standardCandidate`, `confidence`, `status`, `standardId`, `reviewReason`, `correctedStandardId`, `occurrenceCount`, `memberIds`, `sources`, `createdAt`, `reviewedAt`에 `version`을 추가한다. `sources[]`는 `fileId`, `line`, `rowId`, `decisionId`. `ReviewDetail`은 `reason`, `candidates[]`, `context`, `history[]`를 추가한다.

| 필드 | 규칙 |
|---|---|
| `entityType` | `company \| skill \| role \| project` |
| `reviewReason` | `undecidable` 후보 확정 어려움 · `new` 등록된 표준 없음 |
| `confidence` | 0~1. 현재 화면은 0.90 이상 자동 반영 표기, 0.60 이상 재검토, 그 미만 사람 확인을 표시한다. 실제 자동 반영 여부는 서버 판정 상태를 우선한다. |
| `candidates[]` | `{ standardId, name, score, attrs }`. 점수 내림차순 |
| `context` | `{ fileId, fileName, previousRow, row, nextRow }`. 행은 `{ rowId, line, cells }`. 앞뒤 행이 없을 수 있다. |
| `history[]` | `{ action, actor, at, fromStandardId, toStandardId, note }`. 오래된 순 |
| 확정 저장 | AI 후보를 그대로 선택하면 `approved`. 다른 표준을 선택하면 기존 모델의 `rejected`와 `correctedStandardId`. `rejected`는 수정한 표준으로 확정된 상태이며 미처리 상태가 아니다. |

```http
PATCH /api/reviews/rev_01
Content-Type: application/json
```

```json
{ "standardId": "C02", "note": "원문 약칭을 법인명 기준으로 확인", "version": 2 }
```

```json
{
  "id": "rev_01",
  "entityType": "company",
  "originalText": "SKT",
  "status": "rejected",
  "standardId": "C01",
  "correctedStandardId": "C02",
  "reviewedAt": "2026-11-16T02:40:00Z",
  "version": 3
}
```

위 응답은 검토 결과의 핵심 필드만 발췌한 예시다. 서버는 대상과 같은 유형의 표준만 허용하고, 아직 검토 대기 중인지 확인한 뒤 판정과 이력을 함께 저장한다. 같은 표기가 여러 원문에 나타난 경우 개별 `Decision` 반영 범위와 변경 이력을 관리한다.

### 9.1 개별 정규화 판정

`Decision`은 `id`, `entityType`, `field`, `fragmentIndex`, `originalText`, `standardId`, `standardName`, `status`, `reviewReason`, `method`, `confidence`, `candidateIds`, `reason`, `reviewId`를 가진다. `field`는 `project | client | role | skills`, `method`는 `rule | jev | hr`.

| 판정 상태 | 그래프 후보 포함 |
|---|---|
| `auto` | 자동 확정된 값 포함 |
| `approved` | HR이 확정한 값 포함 |
| `rejected` | HR이 수정해 확정한 값 포함 |
| `pending`, `excluded` | 제외 |

이 판정 상태와 상급자 승인 상태는 별개다. 그래프에는 승인 및 반영 파이프라인을 통과한 공개 가능 데이터만 노출한다.

## 10. 인재 그래프·검색

| 메서드 | 경로 | 권한·계약 |
|---|---|---|
| GET | `/api/graph` | HR·PM·상급자. `projectId`, `companyId`, `nodeTypes`, `maxNodes`로 범위를 제한. `nodes`, `edges`, `summary`, `truncated` |
| POST | `/api/graph/search` | 자연어 `query`, `page`, `pageSize`. 해석된 조건, 일치 인재, 제외 이유, 근거 키 |
| GET | `/api/graph/searches/{searchId}/matches/{matchId}` | 후보 참여 근거, 원문 참조 및 강조할 관계 경로 |

그래프 응답의 `summary`에는 직군·직무별 분포, 선택 프로젝트 계획, 정원·확정 인원, 후보를 제공한다. 현 화면은 샘플 수치와 승인된 목업 제출을 섞어 보여주므로 실제 서버의 집계 모집단과 매칭 기준은 별도 확정해야 한다.

```ts
type GraphSummary = {
  population: number
  distribution: Array<{ group: string; label: string; count: number }>
  projectPlan: {
    projectId: string
    projectName: string
    companyName: string | null
    domainName: string | null
    startDate: string | null
    endDate: string | null
    plannedCount: number | null
    confirmedCount: number
  } | null
  topCandidates: Array<{ employeeId: string; name: string; role: string | null; score: number | null }>
}
```

`maxNodes`는 기본 200, 최대 1,000을 제안한다. 제한이 걸리면 `truncated: true`를 반환하며 연결선에 포함된 양 끝 노드는 모두 응답에 존재해야 한다. 검색 근거의 `searchId`는 현재 사용자와 조회 범위에 묶인다. 만료되면 검색을 다시 실행한다.

```ts
type GraphNode = {
  id: string
  type: 'employee' | 'project' | 'company' | 'skill'
  label: string
  standardId?: string
}
type GraphEdge = {
  id: string
  source: string
  target: string
  relation: '참여' | '보유' | '수행 대상' | '함께 일함'
  roles?: string[]
  startDate?: string | null
  endDate?: string | null
  sourceRowIds?: string[]
  origin?: 'jev' | 'hr'
  directed?: boolean
  projectIds?: string[]
  totalOverlapMonths?: number
}
```

```json
{ "query": "한빛은행 차세대 구축에서 Spring으로 백엔드를 개발한 직원 찾아줘", "page": 1, "pageSize": 20 }
```

```json
{
  "searchId": "search_01",
  "conditions": [
    { "type": "company", "label": "한빛은행", "standardId": "C80" },
    { "type": "project", "label": "차세대 구축", "standardId": "P0100" },
    { "type": "skill", "label": "Spring", "standardId": "S010" },
    { "type": "role", "label": "백엔드", "standardId": "R03" }
  ],
  "sameParticipation": true,
  "items": [
    {
      "matchId": "match_01",
      "employee": { "id": "usr_015", "name": "이도현" },
      "project": { "id": "P0100", "name": "차세대 구축" },
      "startDate": "2024-04",
      "endDate": "2024-09",
      "role": "백엔드 개발",
      "skills": ["Spring", "Java"],
      "matchStatus": "hr_confirmed"
    }
  ],
  "excludedReasons": [{ "code": "DIFFERENT_COMPANY", "message": "한빛카드는 별도 법인입니다." }],
  "total": 1,
  "page": 1,
  "pageSize": 20
}
```

`matchStatus`: `auto_confirmed | hr_confirmed | applied`. 후보 근거 응답은 `{ matchId, participation, references, path: { nodeIds, edgeIds, graph } }` 형태를 제안한다. 원문 참조는 파일 ID와 행 번호를 기본으로 두고, 파일명·발췌문은 조회 권한이 있는 경우에만 제공한다. ‘같은 참여 이력’ 조건은 한 참여 행 안에서 고객사·프로젝트·역할·기술이 함께 충족될 때만 참이다. 검색 결과가 없어도 `200`과 `items: []`를 반환한다.

## 11. 알림·예외 처리·연동 체크리스트

### 11.1 UI 알림 연결

| 이벤트 | 서버 결과 | 화면 동작 |
|---|---|---|
| 팀·직무·직책 변경, PM 권한, 삭제 | 2xx | 모달을 닫고 변경 완료를 표시. 목록을 최신 행 또는 재조회 결과로 갱신 |
| 사용자 목록·마이페이지 조회 실패 | 5xx 또는 연결 실패 | 오류 상태와 다시 시도 표시 |
| 직접 입력 필수값·파일 누락 | 422 또는 전송 전 검사 | 해당 필드 아래 오류 표시 |
| 직접 입력·파일 제출 실패 | 4xx/5xx | 작성 내용과 선택 파일을 보존. 결과가 불명확하면 같은 멱등 키로 재시도 |
| HR 전송 실패 | 4xx/5xx | 모달과 입력한 레벨 부여 사유 유지. 전송 버튼을 다시 사용할 수 있게 복구 |
| 보완 요청 성공 | 200 | 상급자에게 완료 토스트. 제출자의 마이페이지에 보완 상태와 사유 반영, 다음 접속 때 보완 요청 알림 모달 |
| HR 전송 접수 | 202 | 'HR로 전송했어요' 토스트. 처리 상태는 HR 경력 처리 현황과 팀원 마이페이지에서 확인 |
| 그래프 반영 실패 | 처리 조회 200, 단계 `failed` | 상급자 화면에는 실패 단계·사유·자동 재시도 횟수만 표시. 재처리는 HR |
| 그래프 반영 완료 | 처리 조회 200, 작업 `done` | 반영 완료 토스트, 제출자에게 저장본 비교 제공 |
| 인증 만료·실패 | 401 / 연결 실패 | 인증 오류와 연결 오류를 구분. 만료 시 로그인 화면으로 이동 |

보완 요청 알림은 제출자가 확인하지 않은 보완 요청 건을 다음 접속 때 한 번 모달로 보여 준다. 서버 연동 시 `GET /api/me/notifications?type=revision&unread=true`와 `PATCH /api/me/notifications/{id}`(`readAt` 기록)를 둔다. 데스크톱 OS 알림과 알림 받기 설정은 GitHub #41에서 다룬다.

### 11.2 백엔드 협의 항목

| 주제 | 확정 필요 |
|---|---|
| 인증·역할 | 사내 인증 제공자, Electron 세션 전달 방식, 재설정 제공 여부, PM의 복수 역할 지원, 세션 철회 정책 |
| 조직·인가 | HR의 팀·조직 범위, 상급자 보고 라인, 파일과 그래프에서 허용하는 필드 범위 |
| 파일 | 로컬 검증·마스킹 구현 주체와 전송 시점, 원본 보관 정책, 중복 판단 범위, 지원 문서의 내부 형식 |
| 제출 | 직접 입력 유효성·최대 길이, 파일 준비 전 승인 정책, 재제출 및 과거 버전 보관 정책 |
| 정규화·그래프 | ID·별칭 정책, 확신도 표시와 자동 반영 조건, 검토 그룹의 반영 범위, 매칭 근거 노출 범위 |
| 비동기 처리 | 작업 실행·재시도 정책, 폴링 간격, 멱등 키 유효 기간, 단계 장애를 운영 알림으로 보내는 기준 |
| 개인정보 | 원본과 추출본 접근·감사 정책, 보관·삭제 주기, 비활성 사용자 데이터 처리 |

### 11.3 화면 기준 검수 시나리오

1. HR에서 사용자 목록을 검색하고 페이지를 이동한다. 팀 수정 후 최신 값이 보이고, 동시 변경은 `409`로 표시된다.
2. 직원이 프로젝트를 직접 제출한다. 상급자가 의견을 넣고 보완을 요청한다. 직원이 변경한 값을 제출하면 같은 제출 ID의 새 버전이 승인 대기로 보인다.
3. 상급자가 승인한다. 상태 조회에서 정규화, DB 저장, 그래프 반영 순을 확인한다. 마지막 단계 실패 후 재시도하면 기존 DB 기록은 중복 생성되지 않으며, 성공 후 비교 화면과 인재 검색에 반영된다.
4. 파일 선택 누락, 빈 파일, 용량 초과, 지원하지 않는 형식을 표시한다. 정상 파일은 업로드 후 제출 ID와 연결되며 파일 상태와 승인 상태를 각각 조회한다.
5. 정규화 상세에서 새 표준을 등록하고 돌아온 뒤 확정한다. 목록의 대기 건수 감소, 변경 이력, 관련 판정 반영을 확인한다.
6. 세션을 만료시키거나 권한 없는 사용자로 다른 사람의 제출 ID를 조회한다. 화면이 빈 화면으로 남지 않고 적절한 로그인 또는 오류 상태를 표시한다.
7. 현재 목업에서 예외 상태를 먼저 확인하려면 저장소 `README.md`의 **Figma 흐름 확인**에 정리한 `scenario` 값을 사용한다. 이 값은 화면 재현용이며 API 요청 계약에 포함하지 않는다.
