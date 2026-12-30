const { BrowserWindow, ipcMain, screen, globalShortcut, app } = require('electron')
const path = require('path')
const fs = require('fs')

const shortcutModule = import('./rotation-shortcuts.mjs')
const inputModule = import('./rotation-input.mjs')
const { readSkillKey } = require('./rotation-win32.cjs')
const { watchSkillKeys, digitMonitor } = require('./rotation-raw-input.cjs')
const { attachGuides } = require('./rotation-guides.cjs')
const { resized } = require('./rotation-position.cjs')
const panelWidth = mode => mode === 'single' ? 216 : mode === 'detail' ? 668 : 416

function attachRotationOverlay(main, dataDir) {
  let overlay
  let latest
  let ready = false
  let refreshGuides
  const registered = new Map()
  const file = path.join(dataDir, 'rotation-position.json')
  const headless = process.env.TR_HEADLESS === '1'
  let checkTimer
  let revision = 0
  let check, restoreThrottle
  let watched = new Set()
  let unwatch, digits
  const eventHeld = new Set()

  function releaseInput() {
    unwatch?.()
    unwatch = null
    digits = null
    watched.clear()
    eventHeld.clear()
  }

  function stopCheck() {
    revision++
    clearInterval(checkTimer)
    checkTimer = null
    check = null
    releaseInput()
    if (restoreThrottle && !main.isDestroyed() && !main.webContents.isDestroyed()) {
      main.webContents.setBackgroundThrottling(true)
    }
    restoreThrottle = undefined
  }
  function tick(syncHeld = false) {
    if (main.isDestroyed() || !check?.(performance.timeOrigin + performance.now(), syncHeld)) {
      // 在窗口消息回调结束后再解除监听。
      const id = revision
      setImmediate(()=>{ if (revision===id) stopCheck() })
    }
  }
  function poll() {
    digits?.sample()
    tick()
  }
  function down(vk) {
    // 订阅期间统一读取已合并的状态，避免一个按键在同一步命中两次。
    if (unwatch && watched.has(vk)) return eventHeld.has(vk)
    return readSkillKey(vk)
  }
  function bindInput(keys) {
    // 同一排轴推进到下一步时沿用订阅和按住状态，避免重新注册的间隙漏按。
    if (keys.size===watched.size && [...keys].every(key=>watched.has(key))) return
    releaseInput()
    watched = keys
    try {
      const fallback = () => setImmediate(() => {
        if (watched === keys && unwatch) {
          unwatch()
          unwatch = null
          digits = null
          eventHeld.clear()
          // 切换输入源时只同步当前按住的键，不补算一次按下。
          tick(true)
          if (!checkTimer) checkTimer = setInterval(poll,12)
        }
      })
      unwatch = watchSkillKeys(main,keys,(vk,isDown)=>{
        if (!check || watched!==keys) return
        digits?.event(vk,isDown)
        if (isDown===eventHeld.has(vk)) return
        if (isDown) eventHeld.add(vk)
        else eventHeld.delete(vk)
        tick()
      },fallback)
    } catch {
      // 无法订阅时保留原来的 GetAsyncKeyState 检测。
      unwatch = null
    }
    // 仅在新订阅时取一次快照，播放前已经按住的键需先松开。
    if (unwatch) {
      for (const vk of keys) if (readSkillKey(vk)) eventHeld.add(vk)
      digits = digitMonitor(keys,eventHeld,readSkillKey)
    }
  }
  // 只在已配置的鼠标键刚按下时判断，避免点击播放控制或拖动悬浮窗也算作普攻。
  function overControls() {
    const point = screen.getCursorScreenPoint()
    function inside(win) {
      if (!win || win.isDestroyed() || !win.isVisible() || win.isMinimized()) return false
      const { x,y,width,height } = win.getBounds()
      return point.x>=x && point.x<x+width && point.y>=y && point.y<y+height
    }
    return (main.isFocused() && inside(main)) || (!latest?.locked && inside(overlay))
  }
  ipcMain.handle('rotation:check', async (event, state) => {
    if (event.sender !== main.webContents) return false
    if (!state) { stopCheck(); return true }
    if (process.platform !== 'win32' || !state.clock?.playing || !Number.isFinite(state.total) ||
        state.total<=0 || !Array.isArray(state.rows)) { stopCheck(); return false }
    const request = ++revision
    const { createSkillCheck, skillBinding, skillKeyCodes } = await inputModule
    if (request!==revision || main.isDestroyed()) return true
    const publish = results => main.webContents.send('rotation:match',state.clock.stamp,results)
    try {
      const keys = new Set()
      for (const row of state.rows) {
        const binding = skillBinding(row.key)
        if (!binding) continue
        for (const vk of skillKeyCodes(binding)) keys.add(vk)
        if (binding.mask & 1) keys.add(17)
        if (binding.mask & 2) keys.add(18)
        if (binding.mask & 4) keys.add(16)
      }
      if (!keys.size) { stopCheck(); return false }
      if (restoreThrottle===undefined) {
        restoreThrottle = main.webContents.getBackgroundThrottling()
        if (restoreThrottle) main.webContents.setBackgroundThrottling(false)
      }
      bindInput(keys)
      const pending = check?.pending
      check = createSkillCheck({...state,pending}, [...registered.values(),'Alt+P'], down, publish, overControls)
      if (pending) tick()
      // 仅为数字补检、计时模式或全量轮询保留定时器。
      if (unwatch && !digits && state.clock.input==='step') {
        clearInterval(checkTimer)
        checkTimer = null
      } else if (!checkTimer) checkTimer = setInterval(poll,12)
      return true
    } catch { stopCheck(); return false }
  })

  function send(action) {
    if (!main.isDestroyed()) main.webContents.send('rotation:action', action)
  }

  function releaseKeys() {
    for (const key of registered.values()) globalShortcut.unregister(key)
    registered.clear()
  }
  ipcMain.handle('rotation:shortcuts', async (event, keys) => {
    const { actions, shortcutProblem } = await shortcutModule
    if (main.isDestroyed() || event.sender !== main.webContents) return []
    releaseKeys()
    if (!keys || shortcutProblem(keys)) return []
    for (const action of actions) {
      const key = keys[action]
      if (!key) continue
      try {
        if (globalShortcut.register(key, () => send(action))) registered.set(action, key)
      } catch { /* 页面会标出无法注册的快捷键 */ }
    }
    return [...registered.keys()]
  })

  function startPosition() {
    let saved
    try { saved = JSON.parse(fs.readFileSync(file, 'utf8')) } catch { /* 首次使用 */ }
    const valid = Number.isInteger(saved?.x) && Number.isInteger(saved?.y)
    const display = valid ? screen.getDisplayNearestPoint({ x: saved.x, y: saved.y }) : screen.getPrimaryDisplay()
    const area = display.workArea
    const width = Math.min(panelWidth(latest.mode), area.width)
    const height = latest.mode === 'detail' ? 56 : 40
    const center = Math.round(display.bounds.x+(display.bounds.width-width)/2)
    if (valid && saved.x>=area.x && saved.y>=area.y && saved.x<area.x+area.width && saved.y<area.y+area.height) {
      return resized({ width,height,...saved },display,width,height)
    }
    return { x: center, y: area.y + 48, width, height }
  }

  function savePosition(bounds) {
    try {
      fs.mkdirSync(dataDir, { recursive: true })
      fs.writeFileSync(file, JSON.stringify(bounds), 'utf8')
    } catch (err) { console.warn('无法保存排轴悬浮窗位置', err.message) }
  }

  function sync() {
    if (!ready || !overlay || overlay.isDestroyed()) return
    refreshGuides()
    fitPanel(overlay.getBounds().height)
    overlay.setIgnoreMouseEvents(latest.locked === true, { forward: true })
    overlay.webContents.send('rotation:state', latest)
    if (latest.hidden) overlay.hide()
    else if (!headless && !overlay.isVisible()) overlay.showInactive()
  }

  function fitPanel(height) {
    const bounds = overlay.getBounds()
    const display = screen.getDisplayMatching(bounds)
    const area = display.workArea
    const width = Math.min(area.width, panelWidth(latest.mode))
    height = Math.min(Math.max(40, height), area.height)
    if (bounds.height === height && bounds.width === width) return
    overlay.setBounds(resized(bounds,display,width,height))
  }

  function open() {
    const panel = new BrowserWindow({
      ...startPosition(), show: false, frame: false, transparent: true, resizable: false,
      skipTaskbar: true, alwaysOnTop: true, hasShadow: false, fullscreenable: false,
      webPreferences: {
        contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false,
        preload: path.join(__dirname, 'preload-rotation.cjs'),
      },
    })
    overlay = panel
    panel.removeMenu()
    panel.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    panel.webContents.on('will-navigate', e => e.preventDefault())
    refreshGuides = attachGuides(panel,{getState:()=>latest,save:savePosition,headless})
    panel.on('closed', () => {
      overlay = null
      latest = null
      ready = false
      send('closed')
    })
    panel.webContents.on('render-process-gone', () => panel.destroy())
    const loading = app.isPackaged || process.env.TR_LOAD_DIST === '1'
      ? panel.loadFile(path.join(__dirname, '../dist/rotation-overlay.html'))
      : panel.loadURL('http://localhost:5173/rotation-overlay.html')
    return loading.catch(error => {
      if (!panel.isDestroyed()) panel.destroy()
      throw error
    })
  }

  ipcMain.handle('rotation:open', async (event, state) => {
    if (event.sender !== main.webContents || !state) return
    latest = state
    if (!overlay) await open()
    if (!overlay) throw new Error('悬浮窗已关闭')
    sync()
    return true
  })
  ipcMain.on('rotation:ready', event => {
    if (event.sender !== overlay?.webContents) return
    ready = true
    overlay.setAlwaysOnTop(true, 'screen-saver')
    sync()
  })
  ipcMain.on('rotation:update', (event, state) => {
    if (event.sender !== main.webContents || !overlay || !state) return
    latest = state
    sync()
  })
  ipcMain.on('rotation:close', event => {
    if (event.sender === main.webContents) overlay?.close()
  })
  ipcMain.on('rotation:control', (event, action) => {
    if (event.sender !== overlay?.webContents) return
    if (action === 'close') overlay.close()
    else if (['toggle','lock','reset','visibility'].includes(action)) send(action)
  })
  ipcMain.on('rotation:fit', (event, height) => {
    if (event.sender !== overlay?.webContents || !Number.isInteger(height)) return
    fitPanel(height)
  })
  const close = () => {
    stopCheck()
    releaseKeys()
    overlay?.destroy()
  }
  main.webContents.on('did-start-loading', close)
  main.webContents.on('render-process-gone', close)
  main.once('closed', () => {
    close()
    ipcMain.removeHandler('rotation:shortcuts')
    ipcMain.removeHandler('rotation:check')
    ipcMain.removeHandler('rotation:open')
  })
}
module.exports = { attachRotationOverlay }
