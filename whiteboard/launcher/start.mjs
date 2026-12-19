import { createServer } from 'vite'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import process from 'node:process'
import console from 'node:console'
import electron from 'electron'

const server = await createServer({ server: { host: 'localhost', port: 5173, strictPort: true }, logLevel: 'error' })
try {
  await server.listen()
  const app = spawn(electron, ['.'], {
    env: { ...process.env, NODE_ENV: 'development' },
    windowsHide: false, stdio: 'inherit'
  })
  const [code] = await once(app, 'exit')
  process.exitCode = code ?? 1
} catch (error) {
  console.error(error.message.includes('already in use') ? 'Port 5173 is busy. Close any existing development server and try again.' : error.message)
  process.exitCode = 1
} finally {
  await server.close()
}
