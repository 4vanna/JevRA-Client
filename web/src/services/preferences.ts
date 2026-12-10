// 이 기기에서만 기억하는 화면 설정 (저장소가 막혀도 기본값으로 동작)
const SIDEBAR_KEY = 'jevra.sidebar.closed'
const THEME_KEY = 'jevra.theme'

export type ThemePreference = 'light' | 'system' | 'dark'

function readTheme(): ThemePreference {
  try {
    const saved = localStorage.getItem(THEME_KEY)
    if (saved === 'light' || saved === 'dark') return saved
  } catch { /* 저장소를 읽을 수 없으면 시스템 설정 사용 */ }
  return 'system'
}

let themePreference: ThemePreference = 'system'
let systemDark: MediaQueryList | undefined

export function getThemePreference() {
  return themePreference
}

function applyTheme() {
  document.documentElement.dataset.theme = themePreference === 'system'
    ? (systemDark?.matches ? 'dark' : 'light')
    : themePreference
}

export function initializeTheme() {
  themePreference = readTheme()
  systemDark = window.matchMedia('(prefers-color-scheme: dark)')
  applyTheme()
  systemDark.addEventListener('change', () => {
    if (themePreference === 'system') applyTheme()
  })
}

export function saveTheme(theme: ThemePreference) {
  themePreference = theme
  applyTheme()
  try { localStorage.setItem(THEME_KEY, theme) } catch { /* 기억만 못 할 뿐 토글은 동작 */ }
}

export function readSidebarClosed(): boolean {
  try { return localStorage.getItem(SIDEBAR_KEY) === '1' } catch { return false }
}

export function saveSidebarClosed(closed: boolean) {
  try { localStorage.setItem(SIDEBAR_KEY, closed ? '1' : '0') } catch { /* 기억만 못 할 뿐 토글은 동작 */ }
}
