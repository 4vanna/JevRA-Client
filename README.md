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

목업 사번은 `hr`(HR), `pm`(PM), `employee`(일반 구성원), `manager`(상급자)입니다. 비밀번호에는 아무 값이나 입력합니다.

### Figma 흐름 확인

- `manager`로 로그인해 **평가**에서 직접 입력과 파일 제출을 검토합니다. 보완 요청 후 `employee` 또는 `pm`의 **마이페이지**에서 의견을 확인하고 다시 제출할 수 있습니다. 승인 후에는 처리 화면에서 반영 완료 또는 실패 후 재시도를 확인합니다.
- `hr`로 로그인해 사용자 행의 메뉴에서 팀·직무·직책 수정, PM 권한 변경, 사용자 삭제 모달을 엽니다. 정규화 검토 상세에서 신규 표준을 등록하면 등록된 값이 해당 검토에 선택됩니다.
- HR과 상급자는 **경력 입력 → 파일 업로드 → 경력 파일 처리**에서 샘플 사전 검증, 항목 추출, 정규화 결과를 확인할 수 있습니다.

조회·저장 실패는 인증된 브라우저에서 현재 해시 경로에 아래 `scenario` 값을 추가해 확인합니다. 일부 저장 오류는 한 번 발생한 뒤, 같은 동작을 다시 시도하면 정상 경로로 돌아갑니다.

| 해시 경로 | 확인할 예외 |
| --- | --- |
| `#/login?scenario=connection-error` | 로그인 연결 실패 |
| `#/hr?scenario=directory-error` | 사용자 목록 조회 실패 |
| `#/hr?scenario=team-save-error` | 팀 수정 중 저장 실패 |
| `#/career/upload?mode=direct&scenario=submit-error` | 유효한 경력 입력을 제출할 때 저장 실패 |
| `#/career/upload?scenario=submit-error` | 유효한 파일을 제출할 때 저장 실패 |
| `#/me?scenario=history-error` | 경력 제출 현황 조회 실패 |
| `#/me/submissions/<id>?scenario=detail-error` | 제출 내용 조회 실패 |
| `#/manager/review?scenario=approval-error` | 대기 중인 제출을 승인할 때 저장 실패 |

제출, 승인, 인재 검색 반영은 현재 기기의 목업 데이터로 동작합니다. 원본 파일 서버 전송, 실제 파일 추출 및 마스킹, 인증·SSO, 서버 정규화와 그래프 DB 연동은 서버 연결 단계에서 구현합니다.

## 웹 브라우저 전용 실행

```bash
cd web
npm ci
npm run dev -- --host 0.0.0.0
```

접속 주소: http://localhost:5173

## 프로젝트 구조

```
web/
├── electron/           # Electron 메인 프로세스
├── src/
│   ├── types/          # 공통 TypeScript 타입 정의
│   ├── mock/           # 샘플 데이터 (BE 연동 전 사용)
│   ├── contexts/       # React Context (인증 등)
│   ├── assets/         # 로고
│   ├── components/     # 공통 컴포넌트 (레이아웃, 아이콘, 예외 표시, 로그인 모션)
│   └── pages/          # 페이지 컴포넌트
│       ├── hr/         # HR 화면 (대시보드, 정규화 검토, 그래프)
│       └── career/     # 경력 입력 (HR·PM 공용)
docs/                   # 프로젝트 문서
└── model.md            # 데이터 모델 정의
```

### 새 페이지 추가 방법

1. `web/src/pages/<role>/NewPage.tsx` 생성
2. `web/src/App.tsx`의 `<Routes>` 에 경로 추가
3. `web/src/components/Layout.tsx`의 nav 배열에 메뉴 항목 추가

### 샘플 데이터 위치

`web/src/mock/index.ts` — `mockReviewItems`, `mockReviewDetails`, `mockGraph`, `mockUsers` 등 (샘플 JSON 설명은 `web/src/mock/sample/README.md`)

### 디자인 기준

- Figma「최종시안」의 레이아웃 · 예외 처리 페이지 기준. 색상·글꼴 토큰은 `web/src/index.css`의 `:root`
- 아이콘: [Flaticon UIcons](https://www.flaticon.com/uicons) Regular Rounded (`@flaticon/flaticon-uicons`). `<Icon name="home" />`처럼 `fi-rr-` 뒤 이름을 넘깁니다. 무료 라이선스라 출처 표기(로그인 화면 하단)가 필요합니다.
- 로그인 모션: `motion_template` 얼룩말 점 애니메이션을 `components/ZebraCanvas.tsx`로 이식

### 타입 정의 위치

`web/src/types/index.ts` — 전체 타입은 `docs/model.md` 참고

## 빌드 확인

```bash
cd web
npm run build
```

빌드 결과는 `web/dist`에 생성됩니다.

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

현재 기본 화면 실행에는 별도 환경변수가 필요하지 않습니다.
백엔드 연결 설정은 연동 작업 시 추가합니다.