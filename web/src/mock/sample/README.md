# AI 정규화 결과 샘플 데이터

> 중간 점검 전까지 AI 결과를 API로 받을 수 없어 미리 만든 **샘플 JSON**입니다.
> 가상 프로필(V001~V200, 실제 인물 아님)과 정규화 정답지로 만들었습니다.
> 화면에서는 `../index.ts`(`mockFiles`, `mockReviewItems`, `mockReviewDetails`, `mockGraph`, `loadMember`)로 가져다 씁니다.
> 타입은 `../../types/index.ts`, 전체 데이터 모델은 `docs/model.md`에 있습니다.

---

## 파일 목록

| 파일 | 사용 화면 | 내용 |
|---|---|---|
| `files.json` | HR 대시보드 파일 목록 | 업로드 파일 10건 (완료 8 · 처리 중 1 · 실패 1) |
| `members/V###.json` | 1인 정규화 결과 | 프로필 정보(직무·발령·자격증 등) + 프로젝트 이력 행마다 원문 칸·도메인 + 정규화 판정 목록 (8명) |
| `reviews.json` | 정규화 검토 목록 | 검토 항목 22건 (pending 17 · approved 3 · rejected 2) |
| `review-details.json` | 정규화 검토 상세 | 검토 ID → 표준 후보 비교 · 판정 근거 · 원문 앞뒤 행 · 검토 이력 |
| `graph.json` | 인재 그래프 | 노드 462개 · 연결선 1,174개 (확정 판정만) |

8명: V015 · V023 · V062 · V087 · V094 · V107 · V139 · V195
(검토 필요 항목이 있고, 같은 프로젝트를 함께한 사람이 많은 인원으로 골랐습니다.)

목록 파일은 `{ "items": [...], "total": n }` 모양입니다. 페이지네이션은 아직 없습니다.

---

## 타입

| 샘플 | 타입 (`types/index.ts`) |
|---|---|
| `files.json` | `ListResponse<FileItem>` |
| `members/V###.json` | `MemberResult` |
| `reviews.json` | `ListResponse<ReviewItem>` |
| `review-details.json` | `Record<string, ReviewDetail>` |
| `graph.json` | `GraphData` |

---

## 값 정리

### entityType
`project` 프로젝트 · `company` 고객사 · `skill` 기술 · `role` 수행역할
판정(decisions)에는 `certificate` 자격명 · `issuer` 발급기관도 있습니다. 검토 목록(reviews)에는 아직 자격증 항목이 없습니다.

### 판정 status (members의 decisions)
| 값 | 뜻 | 그래프 반영 |
|---|---|---|
| `auto` | AI가 표준 엔티티에 자동 연결 | O |
| `excluded` | 그 칸의 대상이 아님 (예: 기술 칸의 "인프라 구축", 역할 칸의 "팀장") | X |
| `pending` | HR 검토 대기 | X |
| `approved` | HR이 AI 제안을 승인 | O |
| `rejected` | HR이 AI 제안을 거절하고 다른 표준으로 수정 (`standardId`는 **수정된 값**) | O |

### 검토 status (reviews)
기존 `ReviewStatus`와 같습니다: `pending` · `approved` · `rejected`

### reviewReason
| 값 | 뜻 | standardCandidate |
|---|---|---|
| `undecidable` | 후보 중 하나로 고를 수 없음 (비슷한 후보 2개 이상, 연도 충돌, 계약 주체만 기입 등) | 1순위 후보 이름 |
| `new` | 대상은 분명한데 표준 목록에 없음 → 신규 등록 후보 | `""` (빈 문자열), standardId는 `null` |

### method
`rule` 표기가 같거나 규칙으로 결정 · `jev` AI 판정 · `hr` HR 검토로 확정

### files status
기존 `FileStatus`와 같습니다: `done` · `processing` · `error` (`error`일 때만 `errorMessage`)

---

## 파일별 모양

### `members/V###.json`
```jsonc
{
  "memberId": "V015", "fileId": "V015", "fileName": "V015.md",
  "summary": {
    "totalYears": 17.2, "tenureYears": 17.2,
    "projectRowCount": 11, "decisionCount": 79,     // 자격명·발급기관 판정 포함
    "statusCounts": { "auto": 76, "pending": 2, "excluded": 1 }
  },
  "rows": [
    {
      "rowId": "V015:61",          // 파일ID:줄번호
      "line": 61,                  // 원본 Markdown 줄 번호
      "periodGroup": "최근 5년",
      "startDate": "2025-09", "endDate": "2025-10",   // 진행 중이면 endDate null
      "domainId": "D03", "domainName": "유통/물류/서비스", // 해당없음·빈칸이면 둘 다 null
      "achievements": "예스24 업무 데이터 마이그레이션 구축<br>: ...",   // 주요성과 원문
      "cells": { "프로젝트": "...", "도메인": "...", "고객사": "...", "수행역할": "...",
                 "주요성과": "...", "고객커버범위": "...", "보유기술": "...", "시작일": "...", "종료일": "..." },
      "decisions": [
        {
          "id": "D-V015-61-project-0",
          "entityType": "project",
          "field": "project",          // project · client · role · skills
          "fragmentIndex": 0,          // 한 칸에 값이 여러 개일 때 순서
          "originalText": "‘25년 예스24 업무 데이터 마이그레이션 2차_SFDC",
          "standardId": "P1014",
          "standardName": "예스24 업무 데이터 마이그레이션 2차",
          "status": "auto",
          "reviewReason": null,
          "method": "jev",
          "confidence": 0.97,
          "candidateIds": ["P1014", "P1013", "..."],
          "reason": "같은 대상으로 판정: 표준 '예스24 업무 데이터 마이그레이션 2차'(P1014). 표기 차이: 하위 모듈·팀 접미 / 연도 접두",
          "reviewId": null,            // 검토 항목이 있으면 reviews의 id
          "isMock": true
        }
      ]
    }
  ]
}
```
`cells`는 원본 표 칸 그대로입니다. `<br>`이 들어 있으니 화면에서 줄바꿈으로 바꿔 주세요.

`profile`에는 프로필 파일의 프로젝트 수행이력 외 섹션이 들어 있습니다. 자격명·발급기관만 정규화 판정(`decisions`)이 있고, 나머지는 원본 정보입니다. 닫힌값의 ID는 표준 목록과 이름이 같을 때만 붙습니다. 빈 섹션은 빈 배열입니다.
저장하지 않는 칸(고객커버범위, 수행업무 및 조직 맥락)은 넣지 않았고, 직무 표준 정의·스킬셋 표준 역할 범위는 `jobId`·`skillsetId`로 표준 목록에서 찾습니다.
```jsonc
"profile": {
  "jobs": [{ "sourceRowIds": ["V107:12", "V107:177"], "jobId": "J07", "jobName": "Domain Expert",
             "gradeId": "G2", "gradeName": "Pro", "skillsetId": "SS21", "skillsetName": "유통/서비스",
             "skillsetLevel": 5, "jobExperienceText": "4년 0개월", "jobExperienceMonths": 48,
             "grantedOn": "2024-10-15", "descriptions": ["..."], "levelReasons": ["..."] }],
  "assignments": [{ "rowId": "V107:25", "teamId": "T164", "teamName": "서비스서비스2팀",
                    "startDate": "2024-11-05", "endDate": null, "isCurrent": true }],
  "coreCompetencies": [{ "rowId": "V107:169", "text": "..." }],
  "skills": [{ "rowId": "V107:186", "categoryId": "TC17", "categoryName": "IaaS_컴퓨팅",
               "name": "Container , Kubernetes", "proficiencyId": "PF1", "proficiency": "상" }],
  "certificates": [{ "rowId": "V107:214", "name": "ISMS-P 인증심사원", "categoryId": "CT4", "category": "기타",
                     "issuer": "KISA", "obtainedOn": "2019-03-08",
                     "decisions": [{ "id": "D-V107-214-cert_name-0", "entityType": "certificate", "field": "cert_name",
                                     "originalText": "ISMS-P 인증심사원", "standardId": "CE098", "status": "auto", ... },
                                   { "id": "D-V107-214-cert_issuer-0", "entityType": "issuer", "field": "cert_issuer", ... }] }],
  "activities": [{ "rowId": "V107:221", "name": "테스트 자동화 도입 가이드", "scopeId": "ES1", "scope": "사내",
                   "categoryId": "EA1", "category": "강의", "startDate": "1998-05-09", "endDate": "1998-07-08",
                   "description": "..." }],
  "awards": [{ "rowId": "V107:229", "name": "수주 기여상", "issuer": "영업부문장",
               "awardedOn": "2020-12-26", "reason": "..." }]
}
```
(위 예시는 V107 기준)

| 인원 | 직무 | 발령 | 핵심역량 | 보유기술 | 자격증 | 전문가활동 | 포상 |
|---|---|---|---|---|---|---|---|
| V015 | 3 | 28 | 3 | 0 | 3 | 0 | 3 |
| V023 | 4 | 27 | 3 | 36 | 5 | 0 | 4 |
| V062 | 3 | 32 | 3 | 0 | 2 | 0 | 2 |
| V087 | 5 | 32 | 3 | 80 | 0 | 0 | 2 |
| V094 | 4 | 15 | 3 | 0 | 1 | 0 | 3 |
| V107 | 4 | 24 | 3 | 21 | 4 | 2 | 2 |
| V139 | 5 | 21 | 3 | 0 | 2 | 2 | 1 |
| V195 | 2 | 12 | 3 | 15 | 2 | 0 | 4 |

### `reviews.json` items
```jsonc
{
  "id": "R002", "entityType": "role", "originalText": "데이터 라벨러",
  "standardCandidate": "", "confidence": 0.52, "status": "pending",
  "standardId": null, "reviewReason": "new",
  "correctedStandardId": null,          // rejected일 때 HR이 고른 표준 ID
  "occurrenceCount": 7,                 // 같은 표기가 나온 횟수
  "memberIds": ["V023", "V087", "V094", "V107", "V139"],
  "sources": [{ "fileId": "V023", "line": 88, "rowId": "V023:88", "decisionId": "D-V023-88-role-0" }, ...],
  "createdAt": "2026-11-12 12:21", "reviewedAt": null, "isMock": true
}
```
같은 유형 + 같은 비교용 키(소문자·공백 제거)인 표기는 한 항목으로 묶었습니다.

### `review-details.json`
`{ "R001": {...}, "R002": {...} }`처럼 검토 ID로 바로 찾습니다. 목록 항목의 모든 필드와 아래 필드가 함께 있습니다.
```jsonc
{
  "candidates": [   // 표준 후보 (점수 높은 순, 최대 5개)
    { "standardId": "C01", "name": "SK", "score": 0.57,
      "attrs": { "legalName": "에스케이 주식회사", "groupName": "SK그룹" } }
  ],
  "reason": "표준 후보 중 하나로 고를 수 없어 HR 검토가 필요합니다. 사유: 고객사 칸에 계약 주체만 기입",
  "context": {      // 첫 번째 발생 위치 기준 원문 앞뒤 행 (없으면 null)
    "fileId": "V023", "fileName": "V023.md",
    "previousRow": { "rowId": "V023:81", "line": 81, "cells": {...} },
    "row":         { "rowId": "V023:82", "line": 82, "cells": {...} },
    "nextRow":     { "rowId": "V023:83", "line": 83, "cells": {...} }
  },
  "history": [      // 오래된 순
    { "action": "created",  "actor": "jev",    "at": "...", "fromStandardId": null,   "toStandardId": "S001", "note": "..." },
    { "action": "rejected", "actor": "hr-001", "at": "...", "fromStandardId": "S001", "toStandardId": "S079", "note": "..." }
  ]
}
```
후보 `attrs`는 유형마다 다릅니다.
- 프로젝트: businessType, stage, domainId, domainName, projectYear, contractStart, contractEnd, clients
- 고객사: legalName, groupName
- 기술: kind
- 역할: 없음

### `graph.json`
노드 id는 표준 ID(`P1014`, `C02`, `S001`)이고, 직원은 `V###`입니다. 프로젝트 노드에는 `domainId`·`domainName`이 있어 도메인별로 묶을 수 있습니다.

| relation | 방향 | 추가 속성 |
|---|---|---|
| `참여` | 직원 → 프로젝트 | roles (역할 이름 목록), startDate, endDate, sourceRowIds, origin (`jev`/`hr`) |
| `수행 대상` | 프로젝트 → 고객사 | origin |
| `보유` | 직원 → 기술 | sourceRowIds |
| `함께 일함` | 직원 ↔ 직원 (`directed: false`) | projectIds (같이 한 프로젝트), totalOverlapMonths (겹친 개월 합) |

`pending`·`excluded` 판정은 그래프에 넣지 않았습니다. 역할은 노드가 아니라 `참여`의 속성입니다.

---

## mock 값 (`isMock: true`)

정답지에는 정답 ID만 있어서, 아래 값은 **고정 규칙으로 만든 가짜 값**입니다. 실제 AI 출력과 다를 수 있습니다.

| 값 | 만든 방법 |
|---|---|
| confidence | 자동 연결 0.90~0.99 (표기가 같으면 1.0) · 검토 대기 0.30~0.59 · HR 검토된 항목 0.60~0.87 |
| candidates, candidateIds | 표준 목록에서 이름이 비슷한 순. 점수도 가짜 값 |
| reason | 표기 변형 유형을 문장 틀에 넣어 생성 |
| approved 3건 · rejected 2건 | 자동 연결 항목 중 몇 개를 HR이 검토한 것으로 꾸밈 |
| uploadedAt, createdAt, reviewedAt, `hr-001` | 임의 시각 · 임의 검토자 |
| `processing`·`error` 파일 (V199, V200) | 상태 표시용. `members/` 파일은 없음 |

---

## 사용할 때 참고

- JSON을 import할 수 있게 `tsconfig.app.json`에 `"resolveJsonModule": true`를 켰습니다.
- `members/` 8개 파일을 합치면 약 2MB라서, 직접 import하지 말고 `loadMember('V023')`로 필요한 사람 것만 읽어 주세요.
- 필드 이름은 BE API 명세가 나오면 바뀔 수 있습니다.
- 자격명·발급기관 판정은 `profile.certificates[].decisions`에 있습니다. 샘플 8명은 전부 자동 연결이라 검토 항목은 없습니다.
- `mock/index.ts`의 `mockUsers` 앞 8명은 팀(현재 발령 팀)과 직무(프로필 첫 번째 직무)를 이 샘플에 맞췄습니다.
- 샘플은 AI 레포(JevRA-AI) 데이터로 생성했습니다. 다시 만들거나 인원을 바꾸려면 AI팀에 요청해 주세요.
