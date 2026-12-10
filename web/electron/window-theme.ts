import { ipcRenderer } from 'electron'

if (process.isMainFrame) {
  window.addEventListener('DOMContentLoaded', () => {
    const root = document.documentElement
    const sendTheme = () => ipcRenderer.send('jevra:theme', root.dataset.theme)
    new MutationObserver(sendTheme).observe(root, { attributeFilter: ['data-theme'] })
    sendTheme()
  }, { once: true })
}
