import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 32768, cssCodeSplit: false, modulePreload: false },
  server: { strictPort: true },
  preview: { strictPort: true },
})
