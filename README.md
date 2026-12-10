# JevRA Client

React + TypeScript + Electron 기반의 프론트엔드입니다.

## 실행 환경

- Node.js 26
- npm
- Docker

## Electron 앱 실행 (개발)

```bash
cd web
npm ci
npm run dev
```

Electron 창이 자동으로 열립니다.

로그인은 서버 계정(이메일·비밀번호)을 사용하므로 JevRA-Server를 먼저 실행합니다(기본 `http://localhost:8080`).

서버 없이 화면만 확인할 때는 `npm run dev:mock`을 실행합니다. 목업 사번은 `hr`(HR), `pm`(PM), `employee`(일반 구성원), `manager`(팀장)이고 비밀번호에는 아무 값이나 입력합니다. 빌드한 앱에서는 목업 로그인을 쓸 수 없습니다.

`dev:mock`을 처음 실행하면 팀장 제출 검토 샘플(`web/src/mock/reviewSamples.ts`)을 한 번 넣습니다. `manager`로 로그인해 평가 · 제출 검토를 열면 `employee`는 승인된 경력 대비 레벨 변경·프로젝트 추가 제출(Figma 08-1), `pm`은 첫 제출(08-3)로 보입니다. 샘플을 다시 넣으려면 브라우저 개발자 도구에서 `localStorage.removeItem('jevra.mock.review-samples.2026-12-01')` 후 새로고침합니다(`employee`·`pm` 경력 데이터를 덮어씁니다).

### 데이터와 요구사항 기준

- [요구사항정의서 v3.0](https://jevra.atlassian.net/wiki/spaces/4/pages/5701637)
- [데이터 정리 v3.0](https://jevra.atlassian.net/wiki/spaces/4/pages/12058626/v+3.0)
- [두 문서와 현재 코드의 차이·수정 목록](docs/model.md)

2026-11-23 기존 샘플 JSON·가상 사용자·표준 예제 행·기본 제출·고정 추출/검색/추천 결과를 삭제했습니다. 목록과 그래프는 빈 상태이며 새 샘플은 아직 넣지 않았습니다. 역할별 로그인은 화면 확인용으로 유지합니다.

이전 localStorage의 목업 사용자·검토·제출·사전 입력·표준 추가값(직접 시험 입력한 값 포함)은 앱을 다음 실행할 때 출처별로 1회 삭제됩니다. 이후 새 입력은 유지됩니다.

조회·저장 실패는 인증된 브라우저에서 현재 해시 경로에 아래 `scenario` 값을 추가해 확인합니다. 일부 저장 오류는 한 번 발생한 뒤, 같은 동작을 다시 시도하면 정상 경로로 돌아갑니다.

| 해시 경로 | 확인할 예외 |
| --- | --- |
| `#/login?scenario=connection-error` | 로그인 연결 실패 |
| `#/hr?scenario=directory-error` | 사용자 목록 조회 실패 |
| `#/hr?scenario=team-save-error` | 팀 수정 중 저장 실패 |
| `#/hr?scenario=role-save-error` | 역할 변경 중 저장 실패 |
| `#/career/upload?scenario=draft-error` | 경력 입력 임시 저장 실패 |
| `#/career/upload?scenario=submit-error` | 유효한 경력 변경 사항을 제출할 때 저장 실패 |
| `#/me?scenario=history-error` | 경력 제출 현황 조회 실패 |
| `#/me/submissions/<id>?scenario=detail-error` | 제출 내용 조회 실패 |
| `#/manager/review?scenario=approval-error` | 대기 중인 제출을 HR 전송할 때 저장 실패 |

제출, 승인, 인재 검색 반영은 현재 기기의 목업 데이터로 동작합니다. 원본 파일 서버 전송, AI 기반 문서 추출 및 마스킹, SSO, 서버 정규화와 그래프 DB 연동은 서버 연결 단계에서 구현합니다.

### HR 경력 처리 현황 (#23)

HR 대시보드의 네 번째 카드에서 `#/hr/processing`으로 들어갑니다. 승인된 제출 건과 일괄 이관 파일을 같은 서비스 목록에서 조회하며, 전체·그래프 반영·HR 검토 대기·처리 중·실패 요약은 이 목록으로 계산합니다. 출처 필터, 최신 접수 순 페이지 이동, 선택 상세의 단계별 결과·실패 사유를 지원합니다.

`fileId`를 주소에 보존해 처리 현황 → 추출 결과 → 정규화 결과·검토 → 처리 현황으로 돌아와도 같은 파일을 봅니다. 신규 표준 등록 후 검토로 돌아올 때도 파일 범위를 유지합니다. 추출 결과는 보존된 md 전체와 원문 표 행을 보여주며, 20개씩 페이지를 이동해 모든 행을 볼 수 있습니다. 원문이 없는 이전 데이터에 원문을 만들어 표시하지 않습니다.

[다시 처리]는 실패했고 자동 재시도가 끝나 재처리 가능한 데이터에만 표시합니다. 파싱·업로드 실패는 파일 수정 후 재업로드를 안내합니다. 승인된 제출의 재처리는 기존 `submission.processing`을 갱신하므로 마이페이지의 반영 중/반영 완료와 같은 상태를 사용하며, 승인 상태·md·자동 재시도 횟수는 바뀌지 않습니다. 수동 재처리 횟수는 별도로 저장합니다. 과거 제출을 다시 처리해도 최신 등록 경력을 덮어쓰지 않습니다.

이번 구현은 **프론트 로컬 구현**입니다. HTTP API·AI·DB·그래프 엔진은 호출하지 않습니다. 기존 HR 전송은 즉시 로컬 반영되는 동작을 유지합니다. 로컬 재처리는 성공 결과 또는 검증용 반복 실패 결과를 반환하며, HR 검토 대상이 남으면 검토 완료를 기다립니다. 마지막 HR 판정이 끝나면 다음 서비스 조회에서 로컬 처리를 완료합니다. 실제 비동기 작업·폴링은 백엔드 구현 후 연결합니다. 일괄 이관의 사전 검증·파일 전송 시작은 후속 이슈이며, 현재 빈 표·0건 요약을 유지합니다.

`dev:mock`에서는 `web/src/mock/processingSamples.ts`가 처리 현황 확인용 데이터를 한 번 추가합니다. 기존 초안·제출·등록 경력은 보존하고, 구성원 테스트 계정에 그래프 실패 승인 건 하나를 추가합니다. `처리확인_1.md`는 HR 검토 대기, `_2`는 처리 중, `_3`은 파싱 실패, `_4`는 완료, `_5`는 다시 처리해도 실패, `_6`은 재처리 성공 사례입니다. `_1`에는 추출 행 24개와 검토 항목 1개가 있습니다. 재처리와 검토 결과는 재실행해도 유지됩니다. 빌드 앱에서는 이 샘플을 넣지 않습니다.

| 확인 경로 | 예외 |
| --- | --- |
| `#/hr/processing?scenario=files-error` | 목록 조회 실패·다시 시도 |
| `#/hr/processing?scenario=file-detail-error` | 선택 상세 조회 실패·다시 시도 |
| `#/hr/processing?source=bulk&fileId=sample-import-ai-error&scenario=retry-error` | 다시 처리 요청 실패·같은 대상에서 재시도 |

### 경력 템플릿 입력

`#/career/upload`는 하나의 템플릿 폼을 사용합니다. 들어가면 입력창이 최신 경력 md로 채워져 있습니다. 승인된 md가 기본이고, 승인 대기·보완 요청 중이면 제출한 md로 채웁니다. 입력창에서 바로 고치고 추가·삭제하거나, [내 경력 md로 내려받기]로 지금 입력 내용을 md로 받아 고친 뒤 업로드할 수 있습니다. [템플릿 내려받기]는 빈 양식입니다.

md 업로드는 템플릿 구조를 정해진 규칙대로 읽는 로컬 파서로 동작하며 AI나 네트워크를 사용하지 않습니다. 업로드는 입력창을 채우기만 하고(E-02 "{파일명} 반영 완료 · n개 항목을 채웠어요", 형식이 다르면 E-03, md가 아니면 E-06 안내), 표준값 비교는 하지 않습니다. 표준과 맞추는 일은 HR 전송 뒤 정규화가 하고, 필수 항목·날짜 검사는 제출할 때 합니다(E-05: 비어 있는 필수 항목 수와 위치, 입력칸 아래 안내). 신규 업로드는 비어 있지 않은 10MB 이하 `.md`만 받습니다. 기존 DOCX·PDF·XLSX 제출 내역은 계속 조회할 수 있습니다.

제출하면 입력창 전체를 md 하나로 보냅니다. 한 번에 한 건만 제출할 수 있어 승인 대기 중에는 템플릿 바가 '승인 대기 중 · 제출일' 잠금 바로 바뀌고 [내 경력 md로 내려받기]만 남기며, 모든 입력칸과 추가·삭제·업로드·임시 저장·제출이 잠깁니다(E-08). 보완 요청 중이면 같은 제출 ID로 다시 냅니다. 승인된 md와 내용이 같으면 '제출하지 않았어요' 토스트로 막습니다(E-09). [내 경력 md로 내려받기] 파일 이름은 `{이름}_경력기술서.md`입니다. HR 전송(최종 승인)되면 등록 경력은 그 md 내용으로 통째로 바뀝니다.

임시 저장은 사용자별 한 건이며 재진입 시 복원됩니다. 보완 대상이 일치할 때 해당 초안을 복원하고, 승인 대기 중에는 복원하지 않습니다. 제출 큐는 아니며 제출 성공 시 초안을 지웁니다. 조회·임시 저장·md 읽기·제출은 모두 `services/career.ts`를 거칩니다.

마이페이지 경력 제출 현황(07-1)은 상태 배지(승인 대기 회색 · 보완 요청 노랑 · 승인 완료 초록)와 '{이름} 제출 · 팀장 검토 대기/반영 중/반영 완료', 보완 요청이면 사유를 보여 줍니다. 추가·삭제 줄 수는 표시하지 않습니다. 내 프로필 이름 아래에 '소속 팀 · 역할'을 표시합니다(서버 `users/me`에 `team`이 오기 전까지는 HR 사용자 목록의 팀).

고객 커버 범위·수행업무 및 조직 맥락은 현재 로컬 초안과 제출 스냅샷용 입력입니다. 이 화면 변경으로 새로운 서버 저장 계약을 확정하지 않습니다.

## 브라우저에서 개발 서버 접속

```bash
cd web
npm ci
npm run dev -- --host 0.0.0.0
```

접속 주소: http://localhost:5173

현재 Vite 설정은 위 명령에서도 Electron을 함께 실행합니다. `--host`는 개발 서버의 접근 주소를 바꾸는 옵션입니다.

## 프로젝트 구조

```
web/
├── electron/           # Electron 메인 프로세스
├── src/
│   ├── types/          # 공통 TypeScript 타입 정의
│   ├── services/       # 화면이 호출하는 비동기 조회·저장 함수
│   ├── mock/           # 현재 서비스가 사용하는 로컬 저장 구현
│   ├── domain/         # 화면·서비스가 함께 쓰는 타입과 순수 함수
│   ├── config/         # 폼·표준 목록의 화면 정의
│   ├── hooks/          # 비동기 조회 수명 관리
│   ├── contexts/       # React Context (인증 등)
│   ├── assets/         # 로고
│   ├── components/     # 공통 컴포넌트 (레이아웃, 아이콘, 예외 표시, 로그인 모션)
│   └── pages/          # 페이지 컴포넌트
│       ├── hr/         # HR 화면 (대시보드, 정규화 검토, 그래프)
│       └── career/     # 역할 공통 경력 입력·팀장 검토
docs/                   # 프로젝트 문서
└── model.md            # 데이터 모델 정의
```

### 새 페이지 추가 방법

1. `web/src/pages/<role>/NewPage.tsx` 생성
2. `web/src/App.tsx`의 `<Routes>` 에 경로 추가
3. `web/src/components/Layout.tsx`의 nav 배열에 메뉴 항목 추가

### 샘플 데이터 위치

`web/src/mock/index.ts` — 빈 목록/그래프를 제공하는 진입점. 새 샘플 계약은 아직 미확정입니다. [재생성 안내](web/src/mock/sample/README.md)를 참고하세요.

### 데이터 호출 구조

화면은 `services/`만 통해 데이터를 조회·저장합니다. 로그인(`services/auth.ts`)만 서버를 호출하고, 나머지 서비스는 기존 localStorage 기반 구현을 사용합니다. 백엔드 명세가 나오면 서비스 함수의 인자·반환값을 확인하고 함수 내부를 HTTP 호출 및 응답 변환으로 교체합니다. 엔드포인트와 새 DTO는 아직 가정하지 않았습니다.

```text
pages / contexts → services → mock (현재 로컬 저장)
                      ↓
                 실제 API (명세 확정 후 교체)
```

| 서비스 | 담당 기능 |
|---|---|
| `services/api.ts` | 서버 API 공통 호출 (주소, 토큰, 재발급, 오류 처리) |
| `services/session.ts` | 토큰 보관 (Access: 메모리, Refresh: sessionStorage) |
| `services/auth.ts` | 로그인·로그아웃·내 정보 (서버 연결) |
| `services/users.ts` | HR 사용자 조회·수정·삭제 |
| `services/career.ts` | 경력 조회·템플릿·md 읽기·임시 저장·제출·보완, 보완 요청·HR 전송(사유 분리), 보완 요청 알림, 팀원 제출 목록(비교 기준인 승인된 md 포함) |
| `services/standards.ts` | 표준 목록 조회·신규 등록 |
| `services/reviews.ts` | 정규화 검토 목록·상세·저장 |
| `services/files.ts` | 처리 파일 목록·구성원 추출 결과 |

조회 화면은 `hooks/useServiceQuery.ts`로 응답을 기다리고, 화면 전환이나 조회 조건 변경 전의 결과가 현재 화면을 덮어쓰지 않도록 합니다. 저장 화면은 서비스 완료를 기다린 뒤 이동·성공 표시를 하며, 처리 중 제출 버튼을 비활성화합니다.

`domain/`의 상태 라벨·표시 함수와 `config/`의 폼/열 정의는 서버 호출과 분리되어 있습니다. 신규 기능에서도 화면에서 `mock/`을 직접 import하거나 localStorage를 직접 읽지 않습니다.

### 사용자 역할과 테스트 인증

HR 사용자 목록은 `role`로 일반 구성원·팀장·PM·HR을 저장합니다. 이전 `pm` 값만 있는 행은 조회 시 `true → pm`, `false → employee`로 변환하고, 다음 저장부터 `role`만 기록합니다. 명시적인 `role`이 있으면 그 값을 우선하며, 잘못된 역할 값은 조회·저장 오류로 처리합니다.

역할 변경은 현재 로그인 세션을 바꾸지 않고 **다음 로그인부터** 적용합니다. 기존 테스트 인증의 `employee ↔ V015`, `pm ↔ V023` 연결을 유지하고, `hr`·`manager`는 같은 ID의 사용자 행이 있으면 해당 역할을 사용합니다. 연결되지 않은 일반 사용자 행은 로그인 계정을 새로 만들지 않습니다. 사용자 목록이 비어 있으면 네 화면 확인용 계정의 기본 역할로 로그인하고, 목록이 있으면 연결 행이 없는 `employee`·`pm` 로그인은 허용하지 않는 기존 목업 정책을 유지합니다. 이 정책은 목업 로그인(`mock/auth.ts`)에만 적용되고, 서버 로그인은 서버가 준 역할을 사용합니다.

### 디자인 기준

- Figma「최종시안」의 레이아웃 · 예외 처리 페이지 기준. 색상·글꼴 토큰은 `web/src/index.css`의 `:root`
- 아이콘: [Flaticon UIcons](https://www.flaticon.com/uicons) Regular Rounded (`@flaticon/flaticon-uicons`). `<Icon name="home" />`처럼 `fi-rr-` 뒤 이름을 넘깁니다. 무료 라이선스라 출처 표기(로그인 화면 하단)가 필요합니다.
- 로그인 모션: `motion_template`의 점 군집 연출 + three.js 예제 말 모델(`assets/models/Horse.glb`)을 `components/HorseCanvas.tsx`에서 점으로 그려 원 궤도를 달리게 함

### 타입 정의 위치

`web/src/types/index.ts` — 기존 화면용 타입. 새 구조와의 차이 및 반영 항목은 `docs/model.md` 참고

## 빌드 확인

```bash
cd web
npm run build
npm run lint
npm test
```

빌드 결과는 `web/dist`에 생성됩니다.

## 배포 앱 패키징

JevRA는 Electron 앱으로만 배포합니다. 배포 빌드(`web/dist`)를 브라우저로 열면 앱 대신 "JevRA 데스크톱 앱에서 이용해 주세요" 안내만 보입니다(`npm run dev`·`dev:mock`은 브라우저에서도 열립니다).

```bash
cd web
npm run dist   # 빌드 후 web/release에 macOS dmg(현재 PC 아키텍처) 생성
```

### 릴리스

`main`에 머지되면 GitHub Actions(`.github/workflows/release.yml`)가 `web/package.json`의 버전으로 `vX.Y.Z` 태그와 GitHub Release를 만들고 설치 파일을 첨부합니다.

| 파일 | 대상 |
| --- | --- |
| `JevRA-X.Y.Z-mac-arm64.dmg` | Apple Silicon Mac |
| `JevRA-X.Y.Z-mac-x64.dmg` | Intel Mac |
| `JevRA-X.Y.Z-win-x64.exe` | Windows 설치 파일 |

1. 작업 이슈의 PR에서 `web/package.json`의 `version`을 올려 `develop`에 머지합니다 (기능 추가 `0.Y.0`, 수정만 `0.Y.Z`).
2. `develop` → `main` PR을 머지합니다.
3. 워크플로가 lint·test 후 macOS·Windows에서 패키징하고 Release를 만듭니다. 릴리스 노트는 머지된 PR로 자동 생성됩니다.

버전을 올리지 않은 `main` 머지(이미 있는 태그)나 `0.0.0`은 릴리스하지 않습니다. 실패했을 때는 원인을 고친 뒤 Actions에서 `Release desktop app`을 `main`으로 다시 실행합니다. 긴급 수정은 `main`에서 `hotfix/JEV-…` 브랜치를 만들어 패치 버전을 올리고 `main`·`develop`에 모두 머지합니다.

변조·디버깅 방지 설정은 `web/package.json`의 `build`에 있습니다.

- 앱 코드는 `app.asar` 하나로 묶고, 실행할 때 해시를 검사해 파일이 바뀌면 실행되지 않습니다.
- Electron Fuses: `ELECTRON_RUN_AS_NODE`·`NODE_OPTIONS`·`--inspect`를 무시하고 asar 밖의 코드는 읽지 않습니다. 쿠키는 OS 키로 암호화합니다.
- `--remote-debugging-port`·`--remote-debugging-pipe`로 실행하면 바로 종료합니다(`web/electron/main.ts`).
- 소스맵은 만들지 않습니다.

앱 아이콘은 `web/build/icon.png`(512×512 이상)를 macOS·Windows 공통으로 씁니다. 로고를 바꿀 때는 이 파일만 교체합니다.

현재 macOS는 ad-hoc 서명(`identity: "-"`)이라 내려받은 앱을 처음 열면 "악성 코드가 없음을 확인할 수 없습니다" 경고가 뜹니다. **시스템 설정 → 개인정보 보호 및 보안 → 그래도 열기**로 한 번 허용하면 됩니다. 정식 배포 전에 Apple Developer ID 서명·공증과 Windows 코드 서명 인증서를 넣어야 합니다.

### 딥링크 (`jevra://`)

배포 앱은 `jevra://` 주소를 OS에 등록합니다(electron-builder `protocols`, 첫 실행 때 `setAsDefaultProtocolClient`). 앱은 하나만 실행되고, 이미 떠 있으면 그 앱이 주소를 받아 앞으로 나옵니다.

| 주소 | 동작 |
| --- | --- |
| `jevra://auth/slack/callback?code=…&state=…` | Slack 로그인 마무리. Slack 버튼은 기본 브라우저로 인가 화면을 열고, 로그인 후 서버 중계 페이지(`/auth/slack/callback`, JevRA-Server #179)가 이 주소로 넘깁니다 |
| `jevra://open/{화면 경로}` | 해당 화면 열기 (예: `jevra://open/hr/review` → `#/hr/review`). Slack 알림 버튼이 서버 `/open/{화면 경로}`를 거쳐 씁니다. 로그인 전이면 로그인한 뒤 엽니다 |

주소 검증은 `src/services/deepLink.ts` 한 곳에서 합니다. 그 외 주소는 무시합니다.

딥링크는 설치(패키징)된 앱에 연결되므로 `npm run dev`에서는 OS가 주소를 넘겨주지 않습니다. 개발 모드는 사용자 데이터 폴더를 `JevRA-dev`로 따로 써서, 배포 앱을 켜 둔 채로 `npm run dev`를 실행할 수 있습니다.

딥링크를 확인하려면 패키징한 앱을 **`/Applications` 또는 `~/Applications`에 두고** 실행하세요. macOS는 임시 폴더(`/private/tmp` 등)나 빌드 폴더에 있는 앱에는 `jevra://` 주소를 넘기지 않습니다 (`open jevra://…` → `kLSApplicationNotFoundErr`).

```bash
cd web && npm run build && npx electron-builder --mac --dir   # release/mac-arm64/JevRA.app
ditto release/mac-arm64/JevRA.app ~/Applications/JevRA.app && open ~/Applications/JevRA.app
open "jevra://open/me"   # 앱이 앞으로 나오면 연결된 것
```

같은 주소를 받겠다는 JevRA 빌드가 여러 개 등록돼 있으면 macOS가 다른 쪽을 열 수 있습니다. 확인용 빌드는 지우거나 `lsregister -u <앱 경로>`로 등록에서 빼 주세요.

## Docker 이미지 빌드

저장소 최상위 폴더에서 실행합니다.

```bash
docker build -t jevra-client:local .
```

## Docker 컨테이너 실행

```bash
docker run -d \
  --name jevra-client-local \
  -p 3000:80 \
  jevra-client:local
```

접속 주소: http://localhost:3000

컨테이너 내부에서는 Nginx가 80 포트로 빌드된 화면을 제공합니다.

## Docker 호환성 참고

Docker 빌드는 Nginx로 웹 번들(`dist/`)만 서빙합니다. Electron 바이너리는 불필요하므로 Dockerfile에서 `ELECTRON_SKIP_BINARY_DOWNLOAD=1`을 설정합니다.

라우팅은 HashRouter(`#/hr` 형식)를 사용하므로 별도의 Nginx rewrite 설정 없이 정상 동작합니다.

## 환경변수

| 변수 | 기본값 | 용도 |
|---|---|---|
| VITE_API_BASE_URL | 개발 `http://localhost:8080`, 빌드 `https://p3-4.skala-ai.com` | 서버 주소 (빌드할 때 정해짐) |
| VITE_MOCK_AUTH | 없음 | 개발 서버에서 `true`면 목업 로그인 (`npm run dev:mock`이 설정) |

서버는 허용한 출처(`app://jevra`, `http://localhost:5173`)의 호출만 받습니다. 다른 주소로 화면을 띄우면 서버의 `CORS_ALLOWED_ORIGINS`에 추가해야 합니다.
