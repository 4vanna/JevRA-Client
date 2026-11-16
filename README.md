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

목업 계정: 사번 `hr`(HR) 또는 `pm`(PM), 비밀번호는 아무 값이나 입력합니다.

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