# JevRA 프론트엔드

설치·실행·Docker·환경 설정은 [프로젝트 README](../README.md)를 참고하세요.

```bash
npm ci
npm run dev
npm run build
npm run lint
npm test
```

`dev`는 Vite와 Electron을 함께 실행합니다. 개발 서버는 브라우저에서도 접속할 수 있습니다. Docker는 웹 번들만 제공합니다.

기존 샘플은 삭제되어 빈 데이터 상태로 실행됩니다. 로그인은 서버 계정을 사용합니다. 서버 없이 화면만 확인할 때는 `npm run dev:mock`으로 실행해 역할 계정 `hr`, `pm`, `employee`, `manager`(비밀번호 아무거나)를 사용합니다.

[요구사항·데이터 구조 대비 점검](../docs/model.md)과 [API 협의안의 재작성 항목](../docs/JevRA-API-Spec.md)을 확인하세요. 새 AI/BE 계약이 확정되기 전에는 기존 화면 타입을 새 데이터 구조로 간주하지 않습니다.

화면 데이터 접근은 `src/services/`로 분리되어 있습니다. 로그인은 서버 API를 호출하고, 나머지는 현재 로컬 저장 구현을 사용합니다.
