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
  const parts = key.toUpperCase().replace(/[０-９]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
    .split('+').map(k => k.trim())
  const base = parts.pop()
  let vk = special.get(base)
  if (/^[A-Z0-9]$/.test(base)) vk = base.charCodeAt(0)
  if (/^(?:NUM(?:PAD)?|小键盘)\s*\d$/.test(base)) vk = 96 + Number(base.at(-1))
  if (/^DIGIT\d$/.test(base)) vk = base.charCodeAt(5)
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

// 技能中的普通数字可用两组数字键。Num1 等显式小键盘写法和全局快捷键仍限定键区。
export function skillKeyCodes(binding) {
  if (!binding) return []
  const {vk} = binding
  return vk>=48 && vk<=57 ? [vk,vk+48] : [vk]
}

export function keyLabel(key, presses) {
  return presses>1 && key ? key+'×'+presses : key
}

// 主界面、悬浮窗和后台检测使用同一个时间基准。首趟结束后只重复指定区间。
export function playbackPosition(clock, total, now) {
  if (total <= 0) return {at:0, round:0}
  const elapsed = clock.playing && clock.input!=='step' ? Math.max(0,now-clock.stamp)*clock.rate/1000 : 0
  const raw = clock.at + elapsed
  if (clock.input==='step' || !clock.playing || !clock.loop || raw < total) {
    return {at:Math.min(raw,total), round:0}
  }
  const from = clock.loopFrom > 0 && clock.loopFrom < total ? clock.loopFrom : 0
  const span = total - from
  const round = Math.floor((raw-total+1e-9)/span) + 1
  return {at:Math.round((raw-round*span)*1e9)/1e9, round}
}

// 仅在技能键按下的瞬间比较。每次按下最多确认一个动作，按住不会连续命中。
// 只有未完成的连击需要传递部分进度，最终命中仍用 true，保持单键和推进逻辑一致。
export function createSkillCheck({rows, clock, total, completed=[], progress={}, pending}, reserved, down, publish, ignoreMouse=()=>false) {
  clock = {playing:true, ...clock}
  const steps = rows.map(row => ({ ...row, binding:skillBinding(row.key) })).filter(s=>s.binding)
  const keys = [...new Set(steps.flatMap(s=>skillKeyCodes(s.binding)))]
  const ignored = reserved.map(skillBinding).filter(Boolean)
  const held = new Set(keys.filter(down))
  let index = 0, cycle = 0, active = []
  let dirty = false, awaitingStep = false
  const byKey = clock.input==='step'
  const results = new Map()
  if (byKey) {
    active = steps.filter(s=>s.at===clock.at).sort((a,b)=>a.order-b.order)
    for (const step of active) {
      const hits = progress[step.id]
      if (completed.includes(step.id)) results.set(step.id,true)
      else if (Number.isInteger(hits) && hits>0 && hits<required(step)) results.set(step.id,{hits,miss:false})
      else if (pending && clock.advancedFrom!=null && clock.advancedFrom===pending.stamp && step.id===pending.id) {
        results.set(step.id,required(step)>1 ? {hits:1,miss:false} : true)
        dirty = true
      }
    }
  }
  function required(step) { return step.presses ?? step.binding.presses ?? 1 }
  function clear(id) {
    if (results.delete(id)) dirty = true
  }
  function match(vk) {
    if (vk<=6 && ignoreMouse()) return
    const mask = (down(17)?1:0) | (down(18)?2:0) | (down(16)?4:0)
    if (ignored.some(b=>b.vk===vk && b.mask===mask)) return
    const same = s=>s.binding.mask===mask && skillKeyCodes(s.binding).includes(vk)
    // 上一步已上报完成，页面还未回传新时刻。只暂存下一步首个命中动作的 ID。
    if (awaitingStep) {
      if (poll.pending) return
      const next = steps.find(s=>s.at>clock.at) || (clock.loop && steps.find(s=>s.at>=(clock.loopFrom || 0)))
      const hit = next && steps.find(s=>s.at===next.at && same(s))
      if (hit) poll.pending = {stamp:clock.stamp,id:hit.id}
      return
    }
    const candidates = active.filter(same)
    if (!candidates.length && vk>=16 && vk<=18) return
    const target = (candidates.length ? candidates : active).find(s=>results.get(s.id)!==true)
    if (!target) return
    const hits = (results.get(target.id)?.hits || 0) + (candidates.length ? 1 : 0)
    if (hits >= required(target)) results.set(target.id,true)
    else results.set(target.id, hits ? { hits, miss:!candidates.length } : false)
    dirty = true
  }
  function updateActive(now) {
    const {at,round} = playbackPosition(clock,total,now)
    if (at>=total) {
      if (results.size) publish({})
      return false
    }
    if (cycle!==round) {
      cycle = round
      index = 0
      active = []
      if (results.size) { results.clear(); dirty = true }
    }
    while (index<steps.length && steps[index].at<=at) {
      const step = steps[index++]
      if (step.end>at) active.push(step)
    }
    active = active.filter(step => {
      if (step.end>at) return true
      clear(step.id)
      return false
    }).sort((a,b)=>a.order-b.order)
    return true
  }
  function poll(now, syncHeld = false) {
    if (!byKey && !updateActive(now)) return false
    for (const vk of keys) {
      if (!down(vk)) held.delete(vk)
      else if (!held.has(vk)) {
        held.add(vk)
        if (!syncHeld && active.length) match(vk)
      }
    }
    if (dirty) {
      awaitingStep = byKey && active.every(s=>results.get(s.id)===true)
      publish(Object.fromEntries(results))
      dirty = false
    }
    return true
  }
  return poll
}
