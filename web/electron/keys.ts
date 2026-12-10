// 배포 앱에서 무시할 단축키: 새로고침(앱이 처리하지 못하는 상태 초기화)과 개발자 도구.
// 메뉴를 없애고 devTools도 끄지만, 다른 경로로 들어와도 막히도록 키 입력에서 한 번 더 거른다.
// mac에서 Option을 누르면 key가 특수문자로 바뀌므로 code(물리 키)로 본다.

export interface KeyInput {
  type: string
  code: string
  control: boolean
  meta: boolean
  shift: boolean
  alt: boolean
}

const DEVTOOLS = new Set(['KeyI', 'KeyJ', 'KeyC'])

export function isBlockedKey({ type, code, control, meta, shift, alt }: KeyInput): boolean {
  if (type !== 'keyDown') return false
  if (code === 'F5' || code === 'F12') return true
  const mod = control || meta
  if (mod && code === 'KeyR') return true // 새로고침, Shift 붙으면 강제 새로고침
  // Ctrl+Shift+I/J/C, Cmd+Opt+I/J/C, Cmd+Shift+C. Windows Ctrl+Alt는 AltGr 문자 입력이라 막지 않는다.
  return DEVTOOLS.has(code) && ((control && shift) || (meta && (alt || shift)))
}
