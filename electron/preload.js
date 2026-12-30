const { contextBridge, ipcRenderer } = require("electron")

contextBridge.exposeInMainWorld("electron", {
  // 窗口控制
  minimize: () => ipcRenderer.send("window-minimize"),
  maximize: () => ipcRenderer.send("window-maximize"),
  close: () => ipcRenderer.send("window-hide"),

  bindRotationKeys: keys => ipcRenderer.invoke('rotation:shortcuts', keys),
  checkRotation: state => ipcRenderer.invoke('rotation:check', state),
  onRotationMatch(fn) {
    const listener = (_, stamp, results) => fn(stamp, results)
    ipcRenderer.on('rotation:match', listener)
    return () => ipcRenderer.removeListener('rotation:match', listener)
  },
  openRotation: state => ipcRenderer.invoke('rotation:open', state),
  updateRotation: state => ipcRenderer.send('rotation:update', state),
  closeRotation: () => ipcRenderer.send('rotation:close'),
  onRotationAction(fn) {
    const listener = (_, action) => fn(action)
    ipcRenderer.on('rotation:action', listener)
    return () => ipcRenderer.removeListener('rotation:action', listener)
  },

  // 窗口最大化状态
  onWindowMaximized: (cb) => ipcRenderer.on("window-maximized", (_e, state) => cb(state)),

  // 开机自启
  getAutoLaunch: () => ipcRenderer.invoke("get-auto-launch"),
  setAutoLaunch: (enabled) => ipcRenderer.invoke("set-auto-launch", enabled),

  // 数据持久化
  loadRecords: () => ipcRenderer.invoke("load-records"),
  saveRecords: (records) => ipcRenderer.invoke("save-records", records),
  loadBlueprints: () => ipcRenderer.invoke("load-blueprints"),
  saveBlueprints: (records) => ipcRenderer.invoke("save-blueprints", records),
  loadWorkDiary: () => ipcRenderer.invoke("load-workdiary"),
  saveWorkDiary: (records) => ipcRenderer.invoke("save-workdiary", records),
  loadPrices: () => ipcRenderer.invoke("load-prices"),
  savePrices: (data) => ipcRenderer.invoke("save-prices", data),
  loadCompletions: () => ipcRenderer.invoke("load-completions"),
  saveCompletions: (records) => ipcRenderer.invoke("save-completions", records),
  loadGames: () => ipcRenderer.invoke("load-games"),
  saveGames: (data) => ipcRenderer.invoke("save-games", data),

  // 退出
  appQuit: () => ipcRenderer.send("app-quit"),
})
