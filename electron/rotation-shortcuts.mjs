// 全局项交给 Electron 注册，页面项只在时间轴编辑器内处理。未绑定的项不占用系统按键。
export const shortcutGroups = [
  {scope:'global', title:'播放与定位', items:[
    ['toggle','播放 / 暂停','Ctrl+Alt+Space','从当前位置继续，结束后重播'],
    ['restart','重启循环','','从头立即播放，保留循环开关、速度和按键模式'],
    ['reset','复位','Ctrl+Alt+R','回到开头并暂停'],
    ['previous','上一步','','跳到上一个动作的开始时刻'],
    ['next','下一步','','手动前进一个步骤，同刻动作算一步'],
    ['loop','切换循环',''],
    ['slower','降低播放速度','','计时模式下减慢一档'],
    ['faster','提高播放速度','','计时模式下加快一档'],
  ]},
  {scope:'global', title:'悬浮窗', items:[
    ['visibility','显示 / 隐藏','Ctrl+Alt+H','首次使用会打开悬浮窗，隐藏后继续播放'],
    ['lock','锁定 / 解除穿透','Ctrl+Alt+L'],
    ['layout','切换布局','','依次切换窄幅、标准和详细滚动'],
    ['lighter','降低底色不透明度','','每次减少 5%'],
    ['darker','提高底色不透明度','','每次增加 5%'],
    ['closeOverlay','关闭悬浮窗','','关闭窗口并结束后台提示'],
  ]},
  {scope:'page',title:'排轴编辑',items:[
    ['play','播放 / 暂停','Space'],
    ['undo','撤销','Ctrl+Z'],
    ['redo','重做','Ctrl+Y'],
    ['redoAlt','重做 · 备用','Ctrl+Shift+Z'],
    ['addActor','添加角色','Ctrl+Shift+A'],
    ['newPlan','新建排轴','Ctrl+N'],
    ['fit','适应窗口','Ctrl+0'],
    ['zoomIn','放大时间轴','Ctrl+='],
    ['zoomOut','缩小时间轴','Ctrl+-'],
  ]},
  {scope:'page',title:'选中的动作',items:[
    ['earlier','提前 0.1 秒','Left'],
    ['later','推后 0.1 秒','Right'],
    ['shorten','缩短 0.1 秒','Shift+Left'],
    ['extend','延长 0.1 秒','Shift+Right'],
    ['duplicate','复制到末尾','Ctrl+D'],
    ['remove','移除动作','Delete'],
  ]},
]
const definitions = shortcutGroups.flatMap(group=>group.items)
export const defaults = Object.freeze(Object.fromEntries(definitions.map(([name,,value])=>[name,value])))
export const labels = Object.fromEntries(definitions.map(([name,label])=>[name,label]))
const namesIn = scope=>shortcutGroups.filter(g=>g.scope===scope).flatMap(g=>g.items.map(([name])=>name))
export const actions = namesIn('global')
export const pageActions = namesIn('page')
export const rates = [.5,.75,1,1.25,1.5,2]

const fnKey = /^F(?:[1-9]|1[0-9]|2[0-4])$/
const ordinary = /^(?:[A-Z0-9]|Space|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete|Enter|Backspace|Tab|num[0-9])$/
const codes = new Map(Object.entries({
  Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Minus:'-',Equal:'=',Backquote:'`',
  BracketLeft:'[',BracketRight:']',Backslash:'\\',
  NumpadDecimal:'numdec',NumpadAdd:'numadd',NumpadSubtract:'numsub',
  NumpadMultiply:'nummult',NumpadDivide:'numdiv',
}))
const extra = new Set(codes.values())
export function validShortcut(value, local=false) {
  if (typeof value !== 'string' || value.length>32) return false
  if (!value) return true
  const base = value.split('+').at(-1)
  if (!base || !/^(Ctrl\+)?(Alt\+)?(Shift\+)?$/.test(value.slice(0,-base.length))) return false
  if (fnKey.test(base)) return true
  if (base===value && (!local || base==='Tab' || base==='Backspace')) return false
  return ordinary.test(base) || extra.has(base)
}

export function readShortcuts(raw) {
  // 老版本可能已把新页面默认键绑定到全局操作，优先保留原来的设置。
  const keys = {}
  const used = new Set(['Alt+P'])
  const names = Object.keys(defaults)
  const saved = names.filter(name=>validShortcut(raw?.[name],pageActions.includes(name)))
  for (const name of [...saved,...names.filter(n=>!saved.includes(n))]) {
    const value = saved.includes(name) ? raw[name] : defaults[name]
    keys[name] = used.has(value) ? '' : value
    used.add(value)
  }
  return keys
}

export function keyFromEvent(event) {
  const code = event.code || ''
  if (!code || event.metaKey || /^(Control|Alt|Shift|Meta)(Left|Right)$/.test(code)) return null
  const base = codes.get(code) || code.replace(/^(Key|Digit|Arrow)/,'').replace(/^Numpad(?=\d$)/,'num')
  return [event.ctrlKey && 'Ctrl',event.altKey && 'Alt',event.shiftKey && 'Shift',base].filter(Boolean).join('+')
}

export function captureShortcut(event, local=false) {
  const value = keyFromEvent(event)
  if (event.metaKey) throw new Error('不支持 Windows 键组合')
  if (!value) return null
  if (!validShortcut(value,local)) throw new Error(local ? '此按键暂不支持，请更换按键' : '全局快捷键请使用组合键或单独的 F1 至 F24')
  return value
}

export function shortcutProblem(keys) {
  const used = new Map()
  for (const action of Object.keys(defaults)) {
    const value = keys[action]
    if (!validShortcut(value,pageActions.includes(action))) return '「'+labels[action]+'」快捷键格式无效'
    if (!value) continue
    if (value==='Alt+P') return 'Alt+P 已用于显示或隐藏主窗口'
    if (used.has(value)) return value+' 已分配给另一项操作，请检查「'+labels[used.get(value)]+'」和「'+labels[action]+'」'
    used.set(value,action)
  }
  return ''
}
