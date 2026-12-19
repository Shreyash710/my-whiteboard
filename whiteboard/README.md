# Whiteboard desktop app

See the [project guide](../README.md) for setup, backups, PDF behavior, testing and Windows releases.

From this folder, run `npm ci` then `npm start`. Use `npm run dev` for the browser editor only. Production builds load local resources through the secure `board://app` protocol. The preload bridge exposes a single Save As operation.
