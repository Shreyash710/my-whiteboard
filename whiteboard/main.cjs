const { app, BrowserWindow, dialog, ipcMain, net, protocol, session } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { existsSync } = require('node:fs')

app.setName('Whiteboard')
// Reuse existing Chromium storage without copying or moving live IndexedDB files.
const previousProfile = path.join(app.getPath('appData'), app.isPackaged ? 'Flagship Whiteboard' : 'flagship-whiteboard')
if (!app.commandLine.hasSwitch('user-data-dir') && existsSync(previousProfile)) {
  app.setPath('userData', previousProfile)
  app.setPath('sessionData', previousProfile)
}

protocol.registerSchemesAsPrivileged([{
  scheme: 'board', privileges: { standard: true, secure: true, supportFetchAPI: true }
}])

function serveAssets(request) {
  const url = new URL(request.url)
  const root = path.join(__dirname, 'dist')
  const file = path.resolve(root, '.' + decodeURIComponent(url.pathname))
  if (url.host !== 'app' || !file.startsWith(root + path.sep)) {
    return new Response(null, { status: 403 })
  }
  return net.fetch(pathToFileURL(file).href)
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1320, height: 860, minWidth: 720, minHeight: 480,
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', event => event.preventDefault())
  const dev = !app.isPackaged && process.env.NODE_ENV === 'development'
  const port = process.env.WHITEBOARD_TEST_SERVER === '1' ? 5174 : 5173
  win.loadURL(dev ? 'http://localhost:' + port : 'board://app/index.html')
  win.webContents.on('render-process-gone', async (_, details) => {
    if (details.reason === 'clean-exit') return
    const result = await dialog.showMessageBox(win, {
      message: 'The editor stopped. Reopen your last autosave?',
      buttons: ['Reopen', 'Close']
    })
    if (!win.isDestroyed()) {
      if (result.response === 0) win.reload()
      else win.close()
    }
  })
}

function checkUpdates() {
  const { autoUpdater } = require('electron-updater')
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = false
  autoUpdater.on('error', error => console.warn('Update unavailable', error.message))
  autoUpdater.on('update-available', async ({ version }) => {
    const { response } = await dialog.showMessageBox({
      message: 'Download Whiteboard ' + version + '?', buttons: ['Download', 'Later']
    })
    if (!response) autoUpdater.downloadUpdate().catch(console.warn)
  })
  autoUpdater.on('update-downloaded', async () => {
    const { response } = await dialog.showMessageBox({
      message: 'Update ready. Save your work before restarting.',
      buttons: ['Restart and install', 'Later']
    })
    if (!response) autoUpdater.quitAndInstall()
    else autoUpdater.autoInstallOnAppQuit = true
  })
  autoUpdater.checkForUpdates().catch(console.warn)
}

app.whenReady().then(() => {
  ipcMain.handle('export-board', async (event, name, bytes) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || event.senderFrame !== win.webContents.mainFrame ||
        typeof name !== 'string' || !/^[^:/\\]+\.(pdf|svg|tldr|png)$/i.test(name) ||
        !(bytes instanceof ArrayBuffer)) throw new Error('Invalid export')
    const extension = path.extname(name).slice(1)
    const result = await dialog.showSaveDialog(win, {
      defaultPath: name, filters: [{ name: extension.toUpperCase(), extensions: [extension] }]
    })
    if (!result.canceled) {
      await require('node:fs/promises').writeFile(result.filePath, new Uint8Array(bytes))
    }
  })
  protocol.handle('board', serveAssets)
  session.defaultSession.setPermissionRequestHandler((_, permission, callback) =>
    callback(permission === 'clipboard-sanitized-write'))
  createWindow()
  if (app.isPackaged && process.platform === 'win32') checkUpdates()
  app.on('activate', () => {
    if (!BrowserWindow.getAllWindows().length) createWindow()
  })
})
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
