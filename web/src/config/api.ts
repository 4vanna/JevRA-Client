const DEFAULT_URL = import.meta.env.DEV ? 'http://localhost:8080' : 'https://p3-4.skala-ai.com'

/** 서버 주소. VITE_API_BASE_URL로 바꿀 수 있다. */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || DEFAULT_URL).replace(/\/+$/, '')
