# JevRA 프론트엔드

프로젝트 소개·핵심 기능·기술 스택·환경 설정은 [프로젝트 README](../README.md)를 참고하세요.

```bash
npm ci
npm run dev
```

`dev`는 Vite와 Electron을 함께 실행합니다. 서버 API를 사용하므로 로컬 서버 또는 `VITE_API_BASE_URL`로 지정한 서버와 실제 로그인 계정이 필요합니다. 현재 버전은 목업 실행 모드를 제공하지 않습니다.

```bash
npm run build
npm run lint
npm test
npm run dist
```

배포 빌드는 Electron 앱에서 실행합니다. Docker는 웹 번들만 제공하며 일반 브라우저에서는 데스크톱 앱 이용 안내가 표시됩니다.

화면 데이터 접근은 `src/services/`를 거칩니다. API 호출과 서버 응답 변환을 이 계층에서 처리하고, 경력 초안과 화면 설정은 기기에 보관합니다.

상세한 과거 실행·검증 안내는 [개발 기록](../docs/development.md)에 보존했습니다. [데이터 모델 점검](../docs/model.md)과 [API 협의안](../docs/JevRA-API-Spec.md)도 과거 작성 시점의 기록이므로 현재 서비스 구현과 함께 확인하세요.
