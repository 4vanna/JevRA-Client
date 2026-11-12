# JevRA Client

React와 TypeScript 기반의 프론트엔드입니다.

## 실행 환경

- Node.js 22.12 이상인 22 버전
- npm
- Docker

## 로컬 실행

```bash
cd web
npm ci
npm run dev -- --host 0.0.0.0
```

접속 주소: http://localhost:5173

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

## 검증 결과

- React 기본 화면의 로컬 실행 확인
- Docker 이미지 빌드 성공
- Docker 컨테이너 실행 후 기본 화면 표시 확인

## 환경변수

현재 기본 화면 실행에는 별도 환경변수가 필요하지 않습니다.
백엔드 연결 설정은 연동 작업 시 추가합니다.