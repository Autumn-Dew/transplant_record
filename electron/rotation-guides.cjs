const { BrowserWindow, screen } = require('electron')
const path = require('node:path')
const { snapDistance, position } = require('./rotation-position.cjs')

function attachGuides(panel, { getState, save, headless }) {
  let guide, proposed, displayId
  let ready = false
  const enabled = () => !panel.isDestroyed() && (headless || panel.isVisible()) &&
    getState() && !getState().locked && !getState().hidden
  function hide() {
    proposed = null
    if (guide?.isVisible()) guide.hide()
  }
  function refresh() {
    if (!enabled()) { hide(); return }
    if (!proposed || !ready) return
    const display = screen.getDisplayMatching(proposed)
    if (displayId!==display.id) {
      guide.setBounds(display.bounds)
      displayId = display.id
    }
    guide.webContents.send('rotation:guides',position(proposed,display.bounds,snapDistance(getState().snap)))
    if (!headless && !guide.isVisible()) {
      guide.showInactive()
      panel.moveTop()
    }
  }
  function prepare() {
    if (guide) return
    const display = screen.getDisplayMatching(proposed)
    const win = new BrowserWindow({
      ...display.bounds, frame:false, transparent:true, backgroundColor:'#00000000',
      show:false, focusable:false, skipTaskbar:true, resizable:false, movable:false,
      hasShadow:false, enableLargerThanScreen:true,
      webPreferences:{contextIsolation:true, nodeIntegration:false, sandbox:true,
        preload:path.join(__dirname,'preload-rotation-guides.cjs')},
    })
    guide = win
    displayId = display.id
    win.setIgnoreMouseEvents(true)
    win.setAlwaysOnTop(true,'screen-saver')
    win.once('ready-to-show', () => { ready=true; refresh() })
    win.once('closed', () => { guide=null; ready=false })
    win.loadFile(path.join(__dirname,'rotation-guides.html')).catch(() => {
      if (!win.isDestroyed()) win.destroy()
    })
  }
  panel.on('will-move', (_,rect) => {
    if (!enabled()) return
    proposed = rect
    prepare()
    refresh()
  })
  panel.on('moved', () => {
    // setBounds 产生的移动不应二次吸附，也不应覆盖用户的落点。
    if (!proposed) return
    hide()
    if (!enabled()) return
    const rect = panel.getBounds()
    const display = screen.getDisplayMatching(rect)
    const {x,y} = position(rect,display.bounds,snapDistance(getState().snap))
    if (x!==rect.x || y!==rect.y) panel.setPosition(x,y)
    save(panel.getBounds())
  })
  panel.on('hide',hide)
  panel.on('minimize',hide)
  panel.once('closed', () => { hide(); guide?.destroy() })
  return refresh
}
module.exports = { attachGuides }
