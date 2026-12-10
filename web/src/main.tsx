import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { isElectron } from './domain/desktop'
import '@flaticon/flaticon-uicons/css/regular/rounded.css'
import './index.css'
import App from './App.tsx'
import { USE_MOCK_AUTH } from './config/api'
import { seedReviewSamples } from './mock/reviewSamples'
import { seedProcessingSamples } from './mock/processingSamples'

// npm run dev:mock에서만 팀장 제출 검토 샘플을 넣는다.
if (USE_MOCK_AUTH) { seedReviewSamples(); seedProcessingSamples() }

const desktop = isElectron()
if (desktop) {
  const isMac = navigator.userAgent.includes('Macintosh')
  document.documentElement.dataset.desktop = isMac ? 'mac' : 'electron'
}

// 배포 빌드는 Electron 앱 안에서만 연다 (#109). 브라우저에서는 단축키·캡처·개발자 도구를 막을 수 없다.
// 개발(npm run dev:mock)은 브라우저 확인을 위해 그대로 둔다.
const blocked = import.meta.env.PROD && !desktop

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {blocked ? <p role="alert" className="desktop-only">JevRA 데스크톱 앱에서 이용해 주세요.</p> : <>
      {desktop && <div className="window-bar" aria-hidden="true" />}
      <App />
    </>}
  </StrictMode>,
)
