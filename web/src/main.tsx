import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@flaticon/flaticon-uicons/css/regular/rounded.css'
import './index.css'
import App from './App.tsx'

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
