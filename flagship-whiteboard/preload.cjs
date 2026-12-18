const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('boardFiles', {
  save: (name, bytes) => ipcRenderer.invoke('export-board', name, bytes)
})
