<div align="center">

<img width="160" alt="JevRA 로고" src="web/src/assets/logo.png" />

# JevRA

`경력과 기술을 연결해, 조직 안의 인재를 찾다`

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?logo=electron&logoColor=white)](https://www.electronjs.org/)

[📂 프론트엔드](https://github.com/4vanna/JevRA-Client) · [⚙️ 백엔드](https://github.com/4vanna/JevRA-Server) · [🤖 AI](https://github.com/4vanna/JevRA-AI) · [☸️ 인프라 · Cypher 시드](https://github.com/4vanna/JevRA-Infra-Public) · [📘 개발·검증 기록](docs/development.md)

<!-- 대표 배너, 발표 자료, Figma 링크는 자료 확보 후 추가합니다. -->

</div>

<br />

## 프로젝트 소개

**JevRA**는 구성원의 경력·프로젝트·보유 기술을 연결해 조직 내 인재 탐색과 경력 관리를 돕는 서비스입니다. 구성원은 경력기술서를 작성하고, 팀장과 HR은 제출 내용과 정규화 결과를 검토하며, HR·팀장·PM은 그래프와 자연어 질의로 필요한 인재를 탐색합니다.

| 문제 | 해결 |
| --- | --- |
| 구성원별 경력 문서만으로는 기술과 프로젝트 경험의 관계를 파악하기 어려움 | 구성원·프로젝트·기술·고객사·도메인을 **관계 그래프**로 탐색 |
| 자유 형식의 경력을 일관된 기준으로 관리하기 어려움 | **Markdown 템플릿** 기반 경력 입력과 표준 항목·정규화 검토 제공 |
| 경력 제출 이후 검토와 반영 상태를 확인하기 어려움 | 경력 작성 → 팀장 검토 → HR 처리·검토 → 반영 현황을 화면으로 연결 |

> 이 저장소는 **React + TypeScript + Electron 기반 프론트엔드**를 담당합니다. AI 질의 해석과 문서 처리, 데이터 저장·그래프 조회는 서버와 연동하며, 이 문서는 프론트엔드의 화면과 데이터 처리 구조를 중심으로 설명합니다.

<br />

## 핵심 기능 · 실제 앱 시연


설치된 Electron 앱을 실제 서버에 연결해 촬영했습니다. 대기·반복 조작 구간은 잘라내거나 배속 편집했으며, 화면의 인원수·추천 결과는 촬영 시점의 데이터입니다. 미리보기를 누르면 고해상도 MP4를 열 수 있습니다.

[전체 시연 보기 · 약 28초](docs/media/drafts/jevra-talent-preview-v2.mp4)

### 1. 자연어 조건 해석과 인재 검색

“Java 쓰는 PL”처럼 기술과 역할을 자연어로 입력하면 조건에 맞는 구성원을 찾습니다. 촬영에서는 166명의 후보 중 상위 10명과 추천도를 확인하고, 검색 조건과 후보가 관계 그래프에 함께 연결되는 모습을 보여줍니다.

[![자연어 조건으로 인재를 검색하고 추천 결과를 확인하는 시연](docs/media/demos/talent-search.gif)](docs/media/demos/talent-search.mp4)

[▶ 검색·추천 영상 · 약 6초](docs/media/demos/talent-search.mp4)

### 2. 추천 이유와 경력 원문 근거 확인

구성원을 선택하면 조건별 평가와 관련 관계를 확인할 수 있습니다. 경력기술서를 크게 열어 Java 활용 근거를 확인하고, 다음 근거로 이동해 PL 수행 이력까지 원문과 대조합니다.

[![추천 구성원의 조건별 평가와 경력 원문 근거를 확인하는 시연](docs/media/demos/recommendation-evidence.gif)](docs/media/demos/recommendation-evidence.mp4)

[▶ 추천 이유·원문 근거 영상 · 약 7초](docs/media/demos/recommendation-evidence.mp4)

### 3. 산점도로 후보 비교

같은 검색 결과를 산점도로 전환해 Java·PL 조건에 대한 후보별 평가를 비교합니다. 목록의 순위뿐 아니라 후보가 각 조건에서 어떤 위치에 있는지 시각적으로 확인합니다.

[![Java와 PL 조건별 평가를 산점도로 비교하는 시연](docs/media/demos/candidate-comparison.gif)](docs/media/demos/candidate-comparison.mp4)

[▶ 후보 비교 영상 · 약 4초](docs/media/demos/candidate-comparison.mp4)

### 4. 후속 질문과 보완 질문으로 조건 구체화

기존 검색에 투입 가능 조건을 추가하면 필요한 월을 보완 질문으로 확인합니다. “이번 달”을 선택한 뒤 Java·PL 조건을 유지하면서 후보가 166명에서 48명으로 좁혀지는 흐름을 보여줍니다.

[![투입 가능 월을 확인하고 기존 조건을 유지하며 후보를 좁히는 시연](docs/media/demos/conversation-refinement.gif)](docs/media/demos/conversation-refinement.mp4)

[▶ 대화형 조건 구체화 영상 · 약 6초](docs/media/demos/conversation-refinement.mp4)

### 5. 조직 역량과 기술 분포 분석

“금융 도메인 인력 기술 구성”을 질문해 해당 인력의 기술 구성을 분석합니다. 촬영에서는 78명의 기술 분포를 트리맵으로 확인하며, 기술별 인원과 구성 비중을 한 화면에서 살펴봅니다.

[![금융 도메인 인력의 기술 구성을 트리맵으로 확인하는 시연](docs/media/demos/skill-distribution.gif)](docs/media/demos/skill-distribution.mp4)

[▶ 조직 역량·기술 분포 영상 · 약 6초](docs/media/demos/skill-distribution.mp4)

### 6. 경력기술서 작성과 제출 검토

구성원은 템플릿 폼에 경력을 입력하거나 Markdown 파일을 불러와 수정하고, 임시 저장·다운로드·제출을 할 수 있습니다. 팀장은 승인된 경력과 제출 내용의 변경 사항을 비교해 보완을 요청하거나 HR로 전송하고, 구성원은 마이페이지에서 진행 상태를 확인합니다.

관련 구현: [경력 입력](web/src/pages/career/CareerUploadPage.tsx) · [제출 변경 비교](web/src/pages/career/SubmissionDiff.tsx) · [팀장 검토](web/src/pages/career/ManagerPages.tsx)

### 7. HR 경력 처리 현황과 정규화 검토

HR은 파일별 처리 단계와 실패 사유를 확인하고, 재처리 가능한 실패 건을 다시 요청할 수 있습니다. 추출 원문과 정규화 검토를 오가며 표준 후보를 판정하고, 필요한 표준을 등록합니다. 선택한 파일은 URL의 `fileId`로 유지합니다.

**팀장 승인 이후 반영 흐름**

팀장이 승인하면 서버에 정규화를 요청합니다. 원문과 정규화 판정 결과를 먼저 저장하고, 해당 제출 파일의 검토 대기 건수에 따라 확정 경력 반영을 진행합니다.

| 정규화 결과 | 확정 경력 DB·그래프 반영 |
| --- | --- |
| HR 검토 필요 항목 0건 | HR의 별도 처리 없이 확정 경력 DB에 반영하고 그래프 동기화 |
| 자동 확정·HR 검토 필요 항목이 섞인 파일 | 그 파일의 검토 대기가 모두 해소될 때까지 자동 확정 항목도 함께 대기 |
| 마지막 HR 검토 완료 | 자동 확정·HR 확정 항목을 확정 경력 DB에 반영한 뒤 그래프 동기화. 제외 항목은 반영하지 않음 |

예를 들어 100개 중 98개가 자동 확정이고 2개가 검토 대상이면, 2개를 모두 처리한 뒤 확정된 항목을 함께 반영합니다. 그래프 동기화만 실패한 경우 확정 경력 DB 저장은 유지되고 그래프 반영을 재시도합니다. 이 흐름은 서버 구현을 기준으로 설명합니다.

관련 구현: [처리 현황](web/src/pages/hr/CareerProcessingPage.tsx) · [정규화 검토](web/src/pages/hr/ReviewListPage.tsx) · [표준 관리](web/src/pages/hr/StandardsPage.tsx)

### 8. 역할별 데스크톱 작업 환경

HR·팀장·PM·일반 구성원에게 역할에 맞는 메뉴와 화면을 제공합니다. Electron 앱에서 이메일·비밀번호 또는 Slack으로 로그인하며, `jevra://` 딥링크로 로그인 콜백과 알림의 대상 화면을 연결합니다.

라이트·다크·시스템 테마를 선택할 수 있고, 테마와 사이드바 설정은 기기에 저장합니다.

관련 구현: [라우팅과 역할 분기](web/src/App.tsx) · [인증](web/src/contexts/AuthContext.tsx) · [딥링크](web/src/services/deepLink.ts)

<br />

## 기술적으로 신경 쓴 부분

프론트엔드에서 마주친 문제와 해결 방식을 정리했습니다.

<details>
<summary><b>[아키텍처] 서버 응답·화면 모델·로컬 설정 분리</b></summary>
<br />

- **문제 상황**: 서버 응답 구조와 화면 표시 구조가 다르고, 경력 초안·화면 설정처럼 기기에 보관할 데이터도 구분해야 했습니다.
- **해결 방법**: 화면은 `services/`를 통해 데이터를 호출하고, 서비스에서 서버 응답을 화면 모델로 변환합니다. 경력 초안은 `careerDraftStorage.ts`, 테마·사이드바 설정은 `preferences.ts`에서 로컬 저장을 처리하며, 공통 타입·판정 로직은 `domain/`, 폼 정의는 `config/`로 분리했습니다.
- **결과**: 화면과 데이터 연결을 분리해 API 변경 지점을 서비스에 모으고, 서버 데이터와 기기별 초안·설정의 저장 경계를 구분합니다.

</details>

<details>
<summary><b>[인증 / 동시성] 토큰 재발급 요청 공유와 세션 경계 처리</b></summary>
<br />

- **문제 상황**: 여러 API가 동시에 인증 만료를 만나거나, 이전 로그인에서 시작한 요청이 새 세션에 영향을 줄 수 있습니다.
- **해결 방법**: 공통 API 클라이언트에서 진행 중인 토큰 재발급 Promise를 공유합니다. 로그인·로그아웃마다 세션 식별값을 바꿔 이전 요청의 토큰 반영을 차단하고, Access Token은 메모리, Refresh Token은 `sessionStorage`에 보관합니다.
- **결과**: 동시 요청의 재발급을 하나로 모으고, 이전 세션의 응답이 새 세션의 토큰을 사용하거나 지우는 상황을 방지합니다.

관련 구현: [API 클라이언트](web/src/services/api.ts) · [토큰 보관](web/src/services/session.ts)

</details>

<details>
<summary><b>[시각화 / 데이터 처리] 그래프 관계 구성과 점진적 조회</b></summary>
<br />

- **문제 상황**: 그래프 개요 응답만으로는 화면에서 필요한 모든 관계와 상세 정보를 표현하기 어렵습니다.
- **해결 방법**: 개요·표준 목록·구성원 검색 결과를 조합해 화면용 노드와 관계로 변환하고, 선택한 노드의 추가 관계는 커서 페이지 단위로 조회합니다. 표준 목록의 진행 중 요청을 공유하고, 그래프는 D3 force와 Canvas로 렌더링합니다.
- **결과**: 배경 관계와 선택 상세를 나누어 탐색하고, 같은 표준 목록에 대한 중복 요청을 줄입니다.

관련 구현: [그래프 서비스](web/src/services/graph.ts) · [Canvas 그래프](web/public/graph/index.html)

</details>

<details>
<summary><b>[비동기 UX] 요청 경합 방지와 처리 현황 폴링</b></summary>
<br />

- **문제 상황**: 화면 전환 전의 응답이 새 조회 결과를 덮어쓰거나, 처리 현황 갱신 때 화면이 깜빡일 수 있습니다.
- **해결 방법**: `useServiceQuery`에서 정리된 요청의 결과를 반영하지 않고, `keepPrevious` 옵션으로 갱신 중 이전 데이터를 유지합니다. 처리 현황은 진행 중인 파일이 있을 때 요청 완료 후 10초 뒤 다음 조회를 예약해 요청이 겹치지 않게 합니다.
- **결과**: 이전 요청이 현재 화면을 덮어쓰는 것을 막고, 처리 상태를 기존 목록을 유지하면서 갱신합니다.

관련 구현: [조회 훅](web/src/hooks/useServiceQuery.ts) · [요청 수명 관리](web/src/hooks/queryTask.ts) · [처리 현황](web/src/pages/hr/CareerProcessingPage.tsx)

</details>

<br />

## 기술 스택

| 구분 | 기술 |
| --- | --- |
| Core | React 19 · TypeScript 6 · Vite 8 · Electron 45 |
| Routing / Styling | React Router 7 (Hash Router) · CSS Modules · CSS 변수 |
| UI / Interaction | D3 force + Canvas · Three.js · Flaticon UIcons |
| State / Data | React Hooks · Context API · Fetch API · 커스텀 조회 훅 |
| Build / Quality | electron-builder · ESLint · Node.js Test Runner |
| Infra / Collaboration | Docker · Nginx · GitHub Actions (Jira 이슈 연동·앱 릴리스) |

<br />

## 폴더 구조

```text
JevRA-Client/
├─ web/
│  ├─ electron/          # Electron 메인 프로세스·앱 실행·딥링크
│  ├─ public/graph/      # D3·Canvas 그래프와 정적 리소스
│  ├─ src/
│  │  ├─ assets/         # 로고·Figma 에셋·3D 모델
│  │  ├─ components/     # 레이아웃·모달·피드백 등 공통 UI
│  │  ├─ config/         # API 설정·폼 정의·기술 분류
│  │  ├─ contexts/       # 인증 Context
│  │  ├─ domain/         # 도메인 타입·검증·표시·변환 로직
│  │  ├─ hooks/          # 비동기 조회·스크롤·알림 등 화면 로직
│  │  ├─ pages/          # HR·경력 입력·팀장 검토·마이페이지
│  │  ├─ services/       # API 호출·응답 변환·초안·화면 설정
│  │  └─ types/          # 공통 TypeScript 타입
│  └─ tests/             # Node.js 기반 테스트
├─ docs/                 # 개발 기록·데이터 모델·기존 API 협의안
├─ .github/              # 협업 규칙·이슈 템플릿·Jira 연동
├─ Dockerfile
└─ nginx.conf
```

<br />

## Getting Started

Node.js 26과 npm을 사용합니다.

```bash
# 1. 저장소 클론 및 의존성 설치
git clone https://github.com/4vanna/JevRA-Client.git
cd JevRA-Client/web
npm ci

# 2. 개발 서버 실행 (Vite + Electron)
npm run dev
```

개발 시 Electron 창이 자동으로 열리고 브라우저에서도 `http://localhost:5173`으로 접속할 수 있습니다. 일반 모드는 기본 `http://localhost:8080`의 서버 계정으로 로그인합니다.

### 환경 변수

필요하면 `web/.env.local`에 서버 주소를 설정합니다. `VITE_` 변수는 빌드할 때 번들에 반영됩니다.

```dotenv
VITE_API_BASE_URL=http://localhost:8080
```

| 변수 | 기본값 | 용도 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | 개발: `http://localhost:8080` / 빌드: `https://api.example.com` | API 서버 주소 |

### 빌드·검증·패키징

```bash
# web/에서 실행
npm run build
npm run lint
npm test
npm run dist
```

웹 번들은 `web/dist`, Electron 메인 프로세스 빌드는 `web/dist-electron`, 설치 파일은 `web/release`에 생성됩니다. `dist`는 기본 macOS DMG 패키징 설정을 사용하며, macOS 서명은 현재 ad-hoc 설정입니다.

배포 빌드는 **Electron 앱에서 실행**합니다. Docker는 Nginx로 웹 번들만 제공하므로, 컨테이너의 배포 화면을 일반 브라우저에서 열면 데스크톱 앱 이용 안내가 표시됩니다.

<br />

## Team JevRA

프론트엔드는 경력 작성·제출 검토, HR 처리·정규화 검토, 인재 검색·그래프 시각화, Electron 앱과 인증 흐름을 담당합니다.

<!-- 팀원 이름·역할·개발 기간은 확인된 정보로 추가합니다. -->

- [기존 개발·검증 기록](docs/development.md)
- [요구사항·데이터 모델 점검 기록](docs/model.md)
- [기존 API 협의안](docs/JevRA-API-Spec.md)

위 문서에는 과거 목업 개발 단계의 내용이 포함되어 있습니다. 현재 서버 연결과 데이터 변환은 `web/src/services/` 구현을 기준으로 확인합니다.
