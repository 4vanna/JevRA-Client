import { app, BrowserWindow } from 'electron'
import path from 'node:path'

const DEV_URL = process.env.VITE_DEV_SERVER_URL
const logo = path.join(app.getAppPath(), DEV_URL ? 'public/app-icon.png' : 'dist/app-icon.png')
const backgroundColor = '#f5f5f5'
const isMac = process.platform === 'darwin'

app.setName('JevRA')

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
    },
  })

  // macOS 전체화면에선 신호등 버튼이 사라지므로 사이드바 토글을 왼쪽으로 (index.css data-fullscreen)
  const markFullscreen = () => win.webContents.executeJavaScript(
    `document.documentElement.toggleAttribute('data-fullscreen', ${win.isFullScreen()})`).catch(() => {})
  win.on('enter-full-screen', markFullscreen)
  win.on('leave-full-screen', markFullscreen)
  win.webContents.on('did-finish-load', markFullscreen)

  if (DEV_URL) {
    win.loadURL(DEV_URL)
  } else {
    win.loadFile(path.join(app.getAppPath(), 'dist/index.html'))
  }
}

app.whenReady().then(() => {
  app.dock?.setIcon(logo)
  createWindow()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})
