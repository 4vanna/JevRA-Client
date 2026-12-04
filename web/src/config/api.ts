const DEFAULT_URL = import.meta.env.DEV ? 'http://localhost:8080' : 'https://p3-4.skala-ai.com'

/** 서버 주소. VITE_API_BASE_URL로 바꿀 수 있다. */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_URL).replace(/\/+$/, '')

/** 서버 없이 화면만 확인할 때 쓰는 테스트 로그인(npm run dev:mock). 빌드한 앱에서는 항상 꺼진다. */
export const USE_MOCK_AUTH = import.meta.env.DEV && import.meta.env.VITE_MOCK_AUTH === 'true'
