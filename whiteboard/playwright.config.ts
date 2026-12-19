import { defineConfig } from '@playwright/test'
import process from 'node:process'
process.env.WHITEBOARD_TEST_SERVER = '1'
export default defineConfig({
  testDir: './tests', workers: 1, timeout: 90000, expect: { timeout: 15000 },
  webServer: { command: 'vite --host localhost --port 5174 --strictPort', url: 'http://localhost:5174', timeout: 60000 },
})
