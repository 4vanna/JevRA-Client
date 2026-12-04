import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@flaticon/flaticon-uicons/css/regular/rounded.css'
import './index.css'
import App from './App.tsx'
import { USE_MOCK_AUTH } from './config/api'
import { seedReviewSamples } from './mock/reviewSamples'
import { seedProcessingSamples } from './mock/processingSamples'

// npm run dev:mock에서만 팀장 제출 검토 샘플을 넣는다.
if (USE_MOCK_AUTH) { seedReviewSamples(); seedProcessingSamples() }

const isElectron = /\bElectron\//.test(navigator.userAgent)
if (isElectron) {
  const isMac = navigator.userAgent.includes('Macintosh')
  document.documentElement.dataset.desktop = isMac ? 'mac' : 'electron'
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isElectron && <div className="window-bar" aria-hidden="true" />}
    <App />
  </StrictMode>,
)
