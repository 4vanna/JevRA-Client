import { CAREER_STORAGE_PREFIX } from './careerStorageKeys'

// 이전 샘플로 저장된 데이터가 새 빈 화면에 다시 나타나지 않도록 한 번만 정리한다.
const marker = 'jevra.mock.sample-reset.2026-11-23'
const exactKeys = new Set(['jevra.hr.directory', 'jevra.hr.reviews'])
const prefixes = [CAREER_STORAGE_PREFIX, 'jevra.profile.prefill.', 'jevra.standards.']

try {
  if (localStorage.getItem(marker) !== 'done') {
    const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
    for (const key of keys) {
      if (key && (exactKeys.has(key) || prefixes.some(prefix => key.startsWith(prefix)))) {
        localStorage.removeItem(key)
      }
    }
    localStorage.setItem(marker, 'done')
  }
} catch {
  // 브라우저 저장소 접근이 차단되어도 빈 데이터 화면은 실행할 수 있다.
}
