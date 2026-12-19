import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests', workers: 1, timeout: 90000, expect: { timeout: 15000 },
  webServer: { command: 'npm run dev', url: 'http://localhost:5173', timeout: 60000 },
})
