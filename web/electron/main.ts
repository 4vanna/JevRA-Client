import { app, BrowserWindow, dialog, Menu, net, protocol, powerMonitor, shell } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isBlockedKey } from './keys'

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const logo = path.join(app.getAppPath(), DEV_URL ? 'public/app-icon.png' : 'dist/app-icon.png')
const backgroundColor = '#f5f5f5'
const isMac = process.platform === 'darwin'
const titleBar = {
  light: { color: backgroundColor, symbolColor: '#161616', height: 36 },
  dark: { color: '#000000', symbolColor: '#ededed', height: 36 },
}
// Slack 로그인은 기본 브라우저로 연다. 로그인을 마치면 브라우저 → 서버 중계 페이지(/auth/slack/callback) → jevra://auth/slack/callback 으로
// 앱에 돌아온다 (#123, JevRA-Server #179). Slack 은 콜백으로 https 만 받아서 jevra:// 를 직접 등록할 수 없다.
const SLACK_AUTHORIZE = 'https://slack.com/openid/connect/authorize?'
const DEEP_LINK_SCHEME = 'jevra'

app.setName('JevRA')

// 배포 앱은 Chromium 원격 디버깅으로 실행하면 바로 끈다 (#109).
// --inspect 등 Node 디버거는 Fuse로 막지만, 이 플래그는 Fuse가 막지 못해 개발자 도구를 밖에서 붙일 수 있다.
if (app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe'].some(s => app.commandLine.hasSwitch(s))) {
  app.exit(1)
}

// 개발 모드는 사용자 데이터 폴더를 따로 쓴다. 같은 폴더면 배포 앱이 켜져 있을 때 아래 잠금에 막혀 개발 앱(과 vite)이 바로 꺼지고, 저장값도 섞인다
if (DEV_URL && !app.commandLine.hasSwitch('user-data-dir')) app.setPath('userData', path.join(app.getPath('appData'), 'JevRA-dev'))

// 앱은 하나만 띄운다. Windows 는 jevra:// 주소를 새 프로세스의 인자로 넘기므로 먼저 떠 있는 앱이 second-instance 로 받는다.
if (!app.requestSingleInstanceLock()) app.exit(0)

let mainWindow: BrowserWindow | null = null
const pendingLinks: string[] = []

// OS가 넘긴 jevra:// 주소를 화면에 넘긴다. 검증은 화면(src/services/deepLink.ts)이 한다.
// 창이 없거나 아직 불러오는 중이면 쌓아 두었다가 불러온 뒤 넘긴다.
function openDeepLink(url: string) {
  if (!url.startsWith(`${DEEP_LINK_SCHEME}://`) || url.length > 4096) return
  pendingLinks.push(url)
  if (!mainWindow && app.isReady()) createWindow()
  flushLinks()
}

function flushLinks() {
  const win = mainWindow
  if (!win || win.webContents.isLoading() || pendingLinks.length === 0) return
  const links = pendingLinks.splice(0)
  win.webContents.executeJavaScript(
    `(window.__jevraLinks ||= []).push(...${JSON.stringify(links)}); dispatchEvent(new Event('jevra:link'))`).catch(() => {})
  focusWindow()
}

function focusWindow() {
  const win = mainWindow
  if (!win) return
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
  app.focus({ steal: true })   // 브라우저에서 넘어올 때 앱을 앞으로 (macOS)
}

// macOS: 앱이 꺼져 있을 때 주소로 켜져도 ready 전에 open-url 이 오므로 맨 처음에 등록한다
app.on('open-url', (event, url) => {
  event.preventDefault()
  openDeepLink(url)
})
// Windows·Linux: 이미 떠 있는 앱에 온 주소, 처음 켜질 때 받은 주소
app.on('second-instance', (_event, argv) => {
  const url = argv.find(arg => arg.startsWith(`${DEEP_LINK_SCHEME}://`))
  if (url) openDeepLink(url)
  else focusWindow()
})
const launchLink = process.argv.find(arg => arg.startsWith(`${DEEP_LINK_SCHEME}://`))
if (launchLink) openDeepLink(launchLink)

// 특별 권한이 있는 file:// 대신 app://jevra 로 연다 — 서버 CORS 허용 목록(app://jevra)과 같아야 한다
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

// app://jevra/... 요청에 앱 안의 dist 정적 파일만 돌려준다
function serveDist() {
  const dist = path.join(app.getAppPath(), 'dist')
  const notFound = () => new Response('Not found', { status: 404 })

  protocol.handle('app', async (request) => {
    try {
      const { host, pathname } = new URL(request.url)
      const file = path.join(dist, decodeURIComponent(pathname))
      if (host !== 'jevra' || !file.startsWith(dist + path.sep)) return notFound()
      return await net.fetch(pathToFileURL(file).toString())
    } catch {
      return notFound()
    }
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1280,   // 화면은 1280×800 기준으로 설계돼 있어 더 작게 줄이지 못하게 한다
    minHeight: 800,
    title: 'JevRA',
    backgroundColor,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    ...(isMac ? {
      trafficLightPosition: { x: 12, y: 11 },
    } : {
      icon: logo,
      titleBarOverlay: titleBar.light,
    }),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      ...(isMac ? {} : { preload: path.join(app.getAppPath(), 'dist-electron/window-theme.cjs') }),
      // 배포 앱에서는 개발자 도구를 열 수 없다 (#106)
      devTools: !!DEV_URL,
    },
  })

  mainWindow = win
  win.on('closed', () => { if (mainWindow === win) mainWindow = null })
  win.webContents.on('did-finish-load', flushLinks)
  if (!isMac) {
    win.webContents.ipc.on('jevra:theme', (event, theme: unknown) => {
      if (event.senderFrame === win.webContents.mainFrame && (theme === 'light' || theme === 'dark')) {
        win.setTitleBarOverlay(titleBar[theme])
      }
    })
  }

  // 경력 입력에 임시 저장하지 않은 내용이 있으면 화면이 닫기를 막는다(beforeunload). Electron은 묻지 않고 막기만 하므로
  // 앱 안 이동 경고(CareerDirectForm)와 같은 문구로 묻고, 나가기를 고르면 그대로 닫는다
  win.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question', buttons: ['계속 작성', '나가기'], defaultId: 0, cancelId: 0,
      message: '저장하지 않고 나갈까요?', detail: '임시 저장하지 않은 입력 내용은 사라져요.',
    })
    if (choice === 1) event.preventDefault()
  })

  if (!DEV_URL) lockDown(win)

  // macOS 전체화면에선 신호등 버튼이 사라지므로 사이드바 토글을 왼쪽으로 (index.css data-fullscreen)
  const markFullscreen = () => win.webContents.executeJavaScript(
    `document.documentElement.toggleAttribute('data-fullscreen', ${win.isFullScreen()})`).catch(() => {})
  win.on('enter-full-screen', markFullscreen)
  win.on('leave-full-screen', markFullscreen)
  win.webContents.on('did-finish-load', markFullscreen)

  // 앱 안에 새 창은 열지 않는다. Slack 인가 화면만 기본 브라우저로 연다.
  // 핸들러는 webContents 마다 하나라 여기 한 곳에서만 등록한다 (#106: 다른 곳에서 다시 등록하면 덮어씀)
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(SLACK_AUTHORIZE)) void shell.openExternal(url)
    return { action: 'deny' }
  })

  // 절전·화면 잠금이면 화면에서 바로 로그아웃한다 (#107, src/services/autoLogout.ts LOCK_EVENT).
  // 절전 직전에 처리하지 못했을 수 있어 깨어날 때 한 번 더 보낸다. 로그인 전이면 화면이 무시한다.
  const lockOut = () => win.webContents.executeJavaScript(`dispatchEvent(new Event('jevra:lock'))`).catch(() => {})
  const powerEvents = ['suspend', 'lock-screen', 'resume'] as const
  powerEvents.forEach(event => powerMonitor.on(event, lockOut))
  win.on('closed', () => powerEvents.forEach(event => powerMonitor.off(event, lockOut)))

  if (DEV_URL) {
    win.loadURL(DEV_URL)
  } else {
    win.loadURL('app://jevra/index.html')
  }
}

// 배포 앱 보안 (#106): 새로고침·개발자 도구 단축키 무시, 화면 캡처 시 창 내용 숨김, 앱 밖으로 이동 차단.
// 새 창 차단은 createWindow 의 setWindowOpenHandler 가 맡는다. 스크린샷·작업 관리자 단축키 자체는 OS가 처리하므로 막을 수 없다.
function lockDown(win: BrowserWindow) {
  const { webContents } = win
  blockKeys(webContents)
  // macOS·Windows 캡처·녹화·화면 공유에서 창이 검게 나온다
  win.setContentProtection(true)
  webContents.on('will-navigate', (event, url) => {
    // app: 같은 사용자 스킴은 URL.origin이 'null'이라 프로토콜·호스트로 비교한다
    const { protocol: scheme, host } = new URL(url)
    if (scheme !== 'app:' || host !== 'jevra') event.preventDefault()
  })
}

function blockKeys(webContents: Electron.WebContents) {
  webContents.on('before-input-event', (event, input) => {
    if (isBlockedKey(input)) event.preventDefault()
  })
}

// 기본 메뉴의 Reload·Toggle DevTools 단축키를 없앤다. macOS는 메뉴가 있어야 복사·붙여넣기·종료 단축키가 동작한다.
function setAppMenu() {
  Menu.setApplicationMenu(isMac
    ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }])
    : null)
}

app.whenReady().then(() => {
  // 배포 앱만 jevra:// 를 이 앱에 연결한다 (개발 중 Electron 실행 파일이 가로채지 않게). macOS 는 Info.plist(electron-builder protocols)에도 있다
  if (app.isPackaged) app.setAsDefaultProtocolClient(DEEP_LINK_SCHEME)
  if (!DEV_URL) {
    serveDist()
    setAppMenu()
  } else {
    // 개발 모드는 기본 Electron 번들로 실행되므로 Dock 아이콘을 직접 지정한다. 배포 앱은 번들 icon.icns(web/build/icon.png)를 그대로 쓴다.
    app.dock?.setIcon(logo)
  }
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
