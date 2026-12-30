const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('rotation', {
  listen(fn) {
    ipcRenderer.on('rotation:state', (_, state) => fn(state))
    ipcRenderer.send('rotation:ready')
  },
  control: action => ipcRenderer.send('rotation:control', action),
  fit: height => ipcRenderer.send('rotation:fit', height),
})
