// 只解析排轴里明确配置的键。其余自由文本仍可作为提示显示。
const special = new Map(Object.entries({
  SPACE:32, 空格:32, ENTER:13, 回车:13, TAB:9, UP:38, DOWN:40, LEFT:37, RIGHT:39,
  '↑':38, '↓':40, '←':37, '→':39, 左键:1, 鼠标左键:1, LMB:1, 右键:2, 鼠标右键:2, RMB:2,
  中键:4, 鼠标中键:4, MMB:4, MOUSE1:1, MOUSE2:2, MOUSE3:4,
  侧键1:5, 鼠标侧键1:5, XBUTTON1:5, MOUSE4:5, 侧键2:6, 鼠标侧键2:6, XBUTTON2:6, MOUSE5:6,
  SHIFT:16, CTRL:17, ALT:18, DELETE:46, INSERT:45, HOME:36, END:35,
  PAGEUP:33, PAGEDOWN:34, BACKSPACE:8,
}))
const modifiers = { CTRL:1, ALT:2, SHIFT:4 }
function singleBinding(key) {
  if (typeof key !== 'string' || key.length>24) return null
  const parts = key.toUpperCase().split('+').map(k => k.trim())
  const base = parts.pop()
  let vk = special.get(base)
  if (/^[A-Z0-9]$/.test(base)) vk = base.charCodeAt(0)
  if (/^F([1-9]|1\d|2[0-4])$/.test(base)) vk = 111 + Number(base.slice(1))
  if (!vk || (modifiers[base] && parts.length)) return null
  let mask = modifiers[base] || 0
  for (const mod of parts) {
    if (!modifiers[mod] || mask & modifiers[mod]) return null
    mask |= modifiers[mod]
  }
  return { vk, mask }
}

// 技能库沿用原有按键文本，保存为「左键×3」。单张卡片可单独覆盖次数。
export function skillInput(key) {
  const suffix = typeof key==='string' && key.length<=24 &&
    key.trim().match(/^(.+?)\s*(?:[×x*]\s*([1-9]\d?)|([1-9]\d?)\s*[次下])$/i)
  if (suffix && singleBinding(suffix[1])) {
    return { key:suffix[1].trim(), presses:Number(suffix[2] || suffix[3]) }
  }
  return { key, presses:1 }
}

export function skillBinding(key) {
  const input = skillInput(key)
  const binding = singleBinding(input.key)
  return input.presses>1 ? { ...binding, presses:input.presses } : binding
}

export function keyLabel(key, presses) {
  return presses>1 && key ? key+'×'+presses : key
}

// 仅在技能键按下的瞬间比较。每次按下最多确认一个动作，按住不会连续命中。
// 只有未完成的连击需要传递部分进度，最终命中仍用 true，保持单键和推进逻辑一致。
export function createSkillCheck({rows, clock, total, completed=[], progress={}}, reserved, down, publish, ignoreMouse=()=>false) {
  const steps = rows.map(row => ({ ...row, binding:skillBinding(row.key) })).filter(s=>s.binding)
  const keys = [...new Set(steps.map(s=>s.binding.vk))]
  const ignored = reserved.map(skillBinding).filter(Boolean)
  const held = new Set(keys.filter(down))
  let index = 0, cycle = 0, active = []
  let dirty = false
  const byKey = clock.input==='step'
  const results = new Map()
  if (byKey) {
    active = steps.filter(s=>s.at===clock.at).sort((a,b)=>a.order-b.order)
    for (const step of active) {
      const hits = progress[step.id]
      if (completed.includes(step.id)) results.set(step.id,true)
      else if (Number.isInteger(hits) && hits>0 && hits<required(step)) results.set(step.id,{hits,miss:false})
    }
  }
  function required(step) { return step.presses ?? step.binding.presses ?? 1 }
  function clear(id) {
    if (results.delete(id)) dirty = true
  }
  function match(vk) {
    if (vk<=6 && ignoreMouse()) return
    const mask = (down(17)?1:0) | (down(18)?2:0) | (down(16)?4:0)
    const same = b => b.vk===vk && b.mask===mask
    if (ignored.some(same)) return
    const candidates = active.filter(s=>same(s.binding))
    if (!candidates.length && vk>=16 && vk<=18) return
    const target = (candidates.length ? candidates : active).find(s=>results.get(s.id)!==true)
    if (!target) return
    const hits = (results.get(target.id)?.hits || 0) + (candidates.length ? 1 : 0)
    if (hits >= required(target)) results.set(target.id,true)
    else results.set(target.id, hits ? { hits, miss:!candidates.length } : false)
    dirty = true
  }
  function updateActive(now) {
    const elapsed = clock.at + Math.max(0,now-clock.stamp)*clock.rate/1000
    if (!clock.loop && elapsed>=total) {
      if (results.size) publish({})
      return false
    }
    const round = Math.floor(elapsed/total)
    if (cycle!==round) {
      cycle = round
      index = 0
      active = []
      if (results.size) { results.clear(); dirty = true }
    }
    const at = elapsed % total
    while (index<steps.length && steps[index].at<=at) active.push(steps[index++])
    active = active.filter(step => {
      if (step.end>at) return true
      clear(step.id)
      return false
    }).sort((a,b)=>a.order-b.order)
    return true
  }
  return now => {
    if (!byKey && !updateActive(now)) return false
    for (const vk of keys) {
      if (!down(vk)) held.delete(vk)
      else if (!held.has(vk)) {
        held.add(vk)
        if (active.length) match(vk)
      }
    }
    if (dirty) { publish(Object.fromEntries(results)); dirty=false }
    return true
  }
}
