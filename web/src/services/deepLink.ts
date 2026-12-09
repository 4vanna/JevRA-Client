// jevra:// 딥링크 (#123, 서버 중계 페이지 JevRA-Server #179).
// main(electron/main.ts)이 OS에서 받은 주소를 window.__jevraLinks 에 쌓고 LINK_EVENT 를 보낸다.
// 화면이 아직 준비되지 않았을 때 온 주소도 놓치지 않도록, 화면은 마운트할 때와 이벤트가 올 때마다 쌓인 것을 꺼낸다.
// 주소 검증은 여기 한 곳에서 한다.

export const LINK_EVENT = 'jevra:link'

export type DeepLink =
  | { kind: 'slack-callback'; url: string }   // jevra://auth/slack/callback?code=…&state=… → loginWithSlack
  | { kind: 'open'; path: string }             // jevra://open/hr/review → #/hr/review

// 해시 라우터 경로만 연다. 다른 스킴·호스트·인코딩(%)·'..'·'//' 는 받지 않는다.
const SCREEN_PATH = /^(\/[A-Za-z0-9_-]+)+$/

export function parseDeepLink(raw: unknown): DeepLink | null {
  if (typeof raw !== 'string' || raw.length > 4096 || !URL.canParse(raw)) return null
  const url = new URL(raw)
  if (url.protocol !== 'jevra:') return null
  const path = url.pathname.replace(/\/$/, '')   // Windows 는 끝에 / 를 붙여 넘기기도 한다
  if (url.host === 'auth' && path === '/slack/callback') return { kind: 'slack-callback', url: raw }
  if (url.host === 'open' && SCREEN_PATH.test(path)) return { kind: 'open', path }
  return null
}

declare global {
  interface Window { __jevraLinks?: unknown[] }
}

type Of<K extends DeepLink['kind']> = Extract<DeepLink, { kind: K }>

/** 쌓인 주소 중 kind 가 맞는 것만 꺼낸다. 다른 kind 는 남기고, 잘못된 주소는 버린다. */
export function takeLinks<K extends DeepLink['kind']>(kind: K): Of<K>[] {
  const taken: Of<K>[] = [], rest: string[] = []
  for (const raw of window.__jevraLinks ?? []) {
    const link = parseDeepLink(raw)
    if (link?.kind === kind) taken.push(link as Of<K>)
    else if (link) rest.push(raw as string)
  }
  window.__jevraLinks = rest
  return taken
}

/** 이미 쌓인 것과 앞으로 올 kind 주소를 handle 에 넘긴다. 멈추는 함수를 돌려준다. */
export function watchLinks<K extends DeepLink['kind']>(kind: K, handle: (link: Of<K>) => void): () => void {
  const drain = () => takeLinks(kind).forEach(handle)
  drain()
  window.addEventListener(LINK_EVENT, drain)
  return () => window.removeEventListener(LINK_EVENT, drain)
}

// 로그인 전에 받은 화면 열기는 로그인한 뒤 그 화면으로 간다 (LoginPage)
let pendingPath: string | null = null
export const setPendingPath = (path: string) => { pendingPath = path }
export function takePendingPath(): string | null {
  const path = pendingPath
  pendingPath = null
  return path
}
