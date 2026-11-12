# JevRA Client

React + TypeScript + Electron 기반의 프론트엔드입니다.

## 실행 환경

- Node.js 22.12 이상인 22 버전
- npm
- Docker

## Electron 앱 실행 (개발)

```bash
cd web
npm ci
npm run dev
```

Electron 창이 자동으로 열립니다. 로그인 화면에서 역할을 선택해 각 화면을 확인할 수 있습니다.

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
│   ├── components/     # 공통 컴포넌트 (레이아웃 등)
│   └── pages/          # 페이지 컴포넌트
│       ├── hr/         # HR 역할 화면
│       └── pm/         # PM 역할 화면
docs/                   # 프로젝트 문서
└── model.md            # 데이터 모델 정의
```

### 새 페이지 추가 방법

1. `web/src/pages/<role>/NewPage.tsx` 생성
2. `web/src/App.tsx`의 `<Routes>` 에 경로 추가
3. `web/src/components/Layout.tsx`의 nav 배열에 메뉴 항목 추가

### 샘플 데이터 위치

`web/src/mock/data.ts` — `mockFiles`, `mockReviewItems`, `mockGraph`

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