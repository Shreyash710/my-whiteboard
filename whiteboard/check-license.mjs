import { loadEnv } from 'vite'
import process from 'node:process'

if (!loadEnv('production', process.cwd()).VITE_TLDRAW_LICENSE_KEY?.trim()) {
  throw new Error('Set a valid VITE_TLDRAW_LICENSE_KEY before distributing Whiteboard. See README.md.')
}
