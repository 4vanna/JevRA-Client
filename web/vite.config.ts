import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import electron from 'vite-plugin-electron/simple'

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [
    react(),
    electron({
      main: {
        entry: 'electron/main.ts',
      },
      preload: {
        input: 'electron/window-theme.ts',
        vite: {
          build: { rolldownOptions: { output: { entryFileNames: '[name].cjs' } } },
        },
      },
    }),
  ],
})
