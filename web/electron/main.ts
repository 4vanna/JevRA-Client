import { app, BrowserWindow, Menu, net, protocol, shell } from 'electron'
import http from 'node:http'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { isBlockedKey } from './keys'

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const logo = path.join(app.getAppPath(), DEV_URL ? 'public/app-icon.png' : 'dist/app-icon.png')
const backgroundColor = '#f5f5f5'
const isMac = process.platform === 'darwin'
// Slack 로그인: 인가 화면은 사용자가 Slack 에 로그인해 둔 기본 브라우저로 열고, 브라우저가 돌아오는
// http://localhost:5173/auth/slack/callback (서버·Slack App 에 등록된 주소) 을 로그인하는 동안만 앱이 받아 로그인 화면에 넘긴다.
// 개발 모드는 5173 을 vite 가 쓰므로 vite 가 이 경로만 5174 로 넘긴다 (vite.config.ts). 서버 README "Slack 로그인 연동"
const SLACK_AUTHORIZE = 'https://slack.com/openid/connect/authorize'
const SLACK_CALLBACK = '/auth/slack/callback'
const CALLBACK_PORT = DEV_URL ? 5174 : 5173
const DONE_PAGE = '<!doctype html><meta charset="utf-8"><title>JevRA</title><body style="font:15px -apple-system,sans-serif;display:grid;place-items:center;height:90vh;margin:0">'
  + '<p>Slack 로그인을 마쳤습니다. 이 창을 닫고 JevRA 로 돌아가세요.</p>'

app.setName('JevRA')

// 배포 앱은 Chromium 원격 디버깅으로 실행하면 바로 끈다 (#109).
// --inspect 등 Node 디버거는 Fuse로 막지만, 이 플래그는 Fuse가 막지 못해 개발자 도구를 밖에서 붙일 수 있다.
if (app.isPackaged && ['remote-debugging-port', 'remote-debugging-pipe'].some(s => app.commandLine.hasSwitch(s))) {
  app.exit(1)
}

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
    title: 'JevRA',
    backgroundColor,
    titleBarStyle: 'hidden',
    autoHideMenuBar: true,
    ...(isMac ? {
      trafficLightPosition: { x: 12, y: 11 },
    } : {
      icon: logo,
      titleBarOverlay: { color: backgroundColor, symbolColor: '#161616', height: 36 },
    }),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      // 배포 앱에서는 개발자 도구를 열 수 없다 (#106)
      devTools: !!DEV_URL,
    },
  })

  if (!DEV_URL) lockDown(win)

  // macOS 전체화면에선 신호등 버튼이 사라지므로 사이드바 토글을 왼쪽으로 (index.css data-fullscreen)
  const markFullscreen = () => win.webContents.executeJavaScript(
    `document.documentElement.toggleAttribute('data-fullscreen', ${win.isFullScreen()})`).catch(() => {})
  win.on('enter-full-screen', markFullscreen)
  win.on('leave-full-screen', markFullscreen)
  win.webContents.on('did-finish-load', markFullscreen)

  // 앱 안에는 새 창을 열지 않는다. Slack 인가 화면만 기본 브라우저로 연다.
  // 핸들러는 webContents 마다 하나라 여기 한 곳에서만 등록한다 (#106: 다른 곳에서 다시 등록하면 덮어씀)
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(SLACK_AUTHORIZE)) {
      waitSlackCallback(win)
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
  if (DEV_URL) {
    win.loadURL(DEV_URL)
  } else {
    win.loadURL('app://jevra/index.html')
  }
}

// 브라우저가 돌아올 콜백을 로그인하는 동안만 받는다. 받으면 바로 닫고, 10분 안에 안 오면 닫는다.
// 브라우저가 localhost 를 IPv4·IPv6 어느 쪽으로 풀어도 받도록 둘 다 연다 (없는 쪽은 오류로 포기)
let callbackServers: http.Server[] = []
function waitSlackCallback(win: BrowserWindow) {
  if (callbackServers.length) return   // 이미 기다리는 중: 새 요청의 콜백도 같은 주소로 온다
  const close = () => { clearTimeout(timer); callbackServers.forEach(s => s.close()); callbackServers = [] }
  const timer = setTimeout(close, 10 * 60_000)
  const handle = (req: http.IncomingMessage, res: http.ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://localhost:5173')
    if (url.pathname !== SLACK_CALLBACK) return void res.writeHead(404).end()
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(DONE_PAGE)
    close()
    if (win.isMinimized()) win.restore()
    win.show()
    app.focus({ steal: true })
    win.webContents.executeJavaScript(`window.postMessage(${JSON.stringify({ type: 'slack-callback', url: url.href })}, '*')`).catch(() => {})
  }
  for (const host of DEV_URL ? ['127.0.0.1'] : ['127.0.0.1', '::1']) {
    const server = http.createServer(handle)
    // 없는 주소(IPv6 꺼짐)는 포기. ponytail: 5173 을 다른 프로그램이 쓰면 콜백을 못 받는다 — 자주 생기면 렌더러에 알리기
    server.on('error', () => { callbackServers = callbackServers.filter(s => s !== server) })
    server.listen(CALLBACK_PORT, host)
    callbackServers.push(server)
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
  if (!DEV_URL) {
    serveDist()
    setAppMenu()
  }
  app.dock?.setIcon(logo)
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
