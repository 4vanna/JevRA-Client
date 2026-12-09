import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'

export default defineConfig({
  base: './',
  // Slack 로그인: 기본 브라우저가 돌아오는 http://localhost:5173/auth/slack/callback 을 개발 중인 Electron 앱(5174)으로 넘긴다 (electron/main.ts)
  server: { proxy: { '/auth/slack/callback': 'http://127.0.0.1:5174' } },
  assetsInclude: ['**/*.glb'],
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
      },
    }),
  ],
})
