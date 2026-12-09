// 자동 로그아웃 (#107): 1시간 동안 입력이 없거나, 컴퓨터가 절전·화면 잠금으로 들어가면 로그아웃한다.

/** 입력이 없으면 로그아웃하는 시간 */
export const IDLE_LIMIT_MS = 60 * 60 * 1000
const CHECK_MS = 30_000

/** Electron main이 절전·화면 잠금 때 window에 보내는 이벤트 (electron/main.ts) */
export const LOCK_EVENT = 'jevra:lock'
/** 그래프 iframe 안의 입력은 부모 창까지 올라오지 않아서 iframe이 따로 알린다 (public/graph/index.html) */
export const ACTIVITY_EVENT = 'jevra:activity'

const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', ACTIVITY_EVENT]

export type AutoLogoutReason = 'idle' | 'lock'

interface Options {
  target?: EventTarget
  now?: () => number
}

/**
 * 감시를 시작하고 멈추는 함수를 돌려준다. onLogout은 한 번만 부르고 그 뒤로는 감시를 멈춘다.
 * 지난 시간은 벽시계로 재므로 절전 중 타이머가 멈췄다가 깨어나도 그 시간까지 센다.
 */
export function startAutoLogout(onLogout: (reason: AutoLogoutReason) => void, { target = window, now = Date.now }: Options = {}): () => void {
  let last = now()
  const fire = (reason: AutoLogoutReason) => {
    stop()
    onLogout(reason)
  }
  const check = () => { if (now() - last >= IDLE_LIMIT_MS) fire('idle') }
  // 깨어난 뒤 첫 입력이 시간을 새로 시작하기 전에 지난 시간부터 확인한다.
  const touch = () => {
    check()
    last = now()
  }
  const lock = () => fire('lock')
  const options = { capture: true, passive: true }

  ACTIVITY.forEach(type => target.addEventListener(type, touch, options))
  target.addEventListener('focus', check)
  target.addEventListener(LOCK_EVENT, lock)
  const timer = setInterval(check, CHECK_MS)

  function stop() {
    ACTIVITY.forEach(type => target.removeEventListener(type, touch, options))
    target.removeEventListener('focus', check)
    target.removeEventListener(LOCK_EVENT, lock)
    clearInterval(timer)
  }
  return stop
}
