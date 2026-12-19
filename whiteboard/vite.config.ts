import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { cpSync } from 'node:fs'

export default defineConfig({
  optimizeDeps: { exclude: ['@tldraw/assets'] },
  html: { cspNonce: process.env.NODE_ENV === 'development' ? 'vite-dev-inline' : undefined },
  base: './',
  plugins: [react(), {
    name: 'offline-pdf-resources',
    transformIndexHtml(html, ctx) {
      return ctx.server ? html : html.replace("'nonce-vite-dev-inline'", '')
    },
    buildStart() {
      for (const folder of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
        cpSync('node_modules/pdfjs-dist/' + folder, 'public/pdf/' + folder, { recursive: true })
      }
    },
  }],
})
