import { playbackPosition, skillInput } from '../../electron/rotation-input.mjs'

// 时间以秒录入，所有编辑都吸附到 0.1 秒，播放时保留连续精度。
export const colors = ['#5279ed', '#079586', '#c35d30', '#9657d0', '#bd4572', '#547083']
export const tick = value => Math.round(value * 10) / 10
export const uid = () => globalThis.crypto.randomUUID()
export const newPlan = name => ({ id: uid(), name, steps: [] })

export function newWorkspace(gameId) {
  const first = newPlan('排轴 01')
  return { gameId, actors: [], plans: [first], active: first.id }
}

export function example(gameId) {
  const doc = newWorkspace(gameId)
  const plan = doc.plans[0]
  plan.name = '示例 · 爆发循环'
  const roles = [
    ['先锋', ['突进', 'E', 1.5], ['破防', 'Q', 2]],
    ['辅助', ['增幅', 'R', 1.5], ['协同', 'W', 2]],
    ['主攻', ['蓄力', 'F', 2], ['终结技', 'Q', 3]],
  ]
  doc.actors = roles.map(([name, ...skills], i) => ({
    id: uid(), name, color: colors[i],
    skills: skills.map(([name, key, duration]) => ({ id: uid(), name, key, duration })),
  }))
  for (const [i, j, at] of [[0,0,0],[1,0,1.5],[0,1,3],[2,0,4.5],[1,1,6],[2,1,7],[0,0,10.5],[2,0,12]]) {
    const skill = doc.actors[i].skills[j]
    place(doc, plan, { id: uid(), skillId: skill.id, at, duration: skill.duration, note: '' })
  }
  return doc
}

export function resolveSteps(doc, plan) {
  const index = new Map()
  for (const [order,actor] of doc.actors.entries()) {
    for (const skill of actor.skills) {
      index.set(skill.id, { order, actorId: actor.id, actor: actor.name, color: actor.color, skill: skill.name, ...skillInput(skill.key) })
    }
  }
  return plan.steps.map(step => {
    const info = index.get(step.skillId)
    const presses = Number.isInteger(step.presses) && step.presses>=1 && step.presses<=99 ? step.presses : info.presses
    return { ...step, ...info, presses, end: tick(step.at + step.duration) }
  })
}

export function lengthOf(steps) {
  return steps.reduce((end, step) => Math.max(end, tick(step.at + step.duration)), 0)
}

function checkedStep(step) {
  const at = tick(step.at)
  const duration = tick(step.duration)
  if (!Number.isFinite(at + duration) || at < 0 || duration < 0.1 || tick(at + duration) > 3600) {
    throw new Error('持续时间至少 0.1 秒，动作需在 0 至 3600 秒内完成')
  }
  const next = { id:step.id, skillId:step.skillId, at, duration, note:step.note || '' }
  if (step.presses !== undefined) {
    if (!Number.isInteger(step.presses) || step.presses<1 || step.presses>99) throw new Error('按键次数需为 1 至 99 的整数')
    next.presses = step.presses
  }
  return next
}

// 同角色的动作不可互相遮挡。其他轨道可以同时释放，供并发效果或多人协作用。
export function place(doc, plan, step) {
  const actor = doc.actors.find(a => a.skills.some(s => s.id === step.skillId))
  if (!actor) throw new Error('请先选择技能')
  const next = checkedStep(step)
  // 跟随技能默认值的动作不写覆盖值，拖动卡片也不会切断关联。
  const skill = actor.skills.find(s=>s.id===step.skillId)
  if (next.presses===skillInput(skill.key).presses) delete next.presses
  const {at,duration} = next
  const siblings = new Set(actor.skills.map(s => s.id))
  const steps = plan.steps.filter(s => s.id !== step.id)
  if (steps.some(s => siblings.has(s.skillId) && at < tick(s.at + s.duration) && tick(at + duration) > s.at)) {
    throw new Error('同一角色的动作有重叠，请调整开始时间或时长')
  }
  steps.push(next)
  plan.steps = steps.sort((a, b) => a.at - b.at)
}

export function positionAt(clock, duration, now) {
  return playbackPosition(clock,duration,now).at
}

// 按键推进只确认同一开始时刻的动作。前一步即使仍在持续，也不用再次按键。
export function stepAt(rows, time) {
  let current
  for (const row of rows) {
    if (row.at>time) return current ?? row.at
    if (row.end>time) current = row.at
  }
  return current ?? rows.at(-1)?.at ?? 0
}

// 开发页面热更新后，旧主进程可能仍对每次命中只返回 true，且不接受部分进度。
// 用本步已有次数校验完成信号。新版检测器上报的 hits 是累计值，直接使用。
export function stepFeedback(rows, clock, previous, incoming) {
  const results = {...incoming}
  let rearm = false
  for (const {id, presses} of cuesAt(rows, clock.at, true).current) {
    if (!(presses > 1)) continue
    const last = previous[id]
    const hits = last?.hits || 0
    if (last === true) {
      results[id] = true
    } else if (incoming[id] === true && hits + 1 < presses) {
      results[id] = {hits:hits + 1, miss:false}
      rearm = true
    } else if (hits && !incoming[id]) {
      // 重新监听后，其他同刻动作的反馈可能不再携带这张卡片的进度。
      results[id] = incoming[id] === false ? {hits, miss:true} : last
    }
  }
  return {results, rearm}
}

export function advanceStep(rows, clock, results, total) {
  const {current,next} = cuesAt(rows,clock.at,true)
  if (!current.length || !current.every(s=>results[s.id]===true)) return null
  if (next.length) return {at:next[0].at,playing:true}
  if (!clock.loop) return {at:total,playing:false}
  const first = rows.find(s=>s.at >= (clock.loopFrom || 0)) ?? rows[0]
  return {at:first.at, playing:true}
}

export function cuesAt(rows, time, byKey=false) {
  const current = []
  const next = []
  for (const row of rows) {
    if (row.at <= time) {
      if (time < row.end && (!byKey || row.at===time)) current.push(row)
    } else if (!next.length || row.at === next[0].at) {
      next.push(row)
    } else break
  }
  const byOrder = (a,b)=>a.order-b.order
  return { current:current.sort(byOrder), next:next.sort(byOrder) }
}

// 以指针为零点，按当前动作决定行数。预告只占空闲位置，不抢占正在执行的行。
export function rollingAt(rows, time, total, loop, past, ahead, byKey=false, loopFrom=0, wrapped=false) {
  if (!total || !rows.length) return [[]]
  const cards = []
  if (!(loopFrom>=0 && loopFrom<total)) loopFrom = 0
  const span = tick(total-loopFrom) || total
  const first = loop && (!loopFrom || wrapped) ? Math.min(0,Math.floor((time-past-loopFrom)/span)) : 0
  const last = loop ? Math.max(0,Math.floor((time+ahead-loopFrom)/span)) : 0
  for (let cycle=first; cycle<=last; cycle++) {
    const offset = tick(cycle*span)
    for (const row of rows) {
      if ((cycle || wrapped) && row.at < loopFrom) continue
      const start = tick(row.at+offset)
      if (start>=time+ahead) break
      const end = tick(row.end+offset)
      if (end<=time-past) continue
      if (byKey && start<time && end>time) continue
      cards.push({row, start, end, extra:0})
    }
  }
  cards.sort((a,b) => a.start-b.start || a.row.order-b.row.order)
  const active = cards.filter(c=>c.start<=time && c.end>time).sort((a,b)=>a.row.order-b.row.order)
  const lanes = active.length ? active.map(c=>[c]) : [[]]
  const byActor = new Map(active.map((card,i) => [card.row.actorId,lanes[i]]))
  for (const card of cards) {
    if (card.start<=time) continue
    const preferred = byActor.get(card.row.actorId)
    const available = lane => !lane.length || lane.at(-1).end<=card.start
    const lane = preferred && available(preferred) ? preferred : lanes.find(available)
    if (lane) lane.push(card)
    else {
      const parallel = lanes.find(l=>l.at(-1).start===card.start)
      if (parallel) parallel.at(-1).extra++
    }
  }
  for (let i=cards.length-1; i>=0; i--) {
    const card = cards[i]
    if (card.end>time) continue
    const lane = byActor.get(card.row.actorId) || lanes[0]
    if (!lane.length || lane[0].start>=card.end) lane.unshift(card)
  }
  return lanes
}

export function formatTime(seconds) {
  const t = Math.floor(seconds * 10 + 1e-6)
  const two = x => String(x).padStart(2, '0')
  return two(Math.floor(t / 600)) + ':' + two(Math.floor(t / 10) % 60) + '.' + t % 10
}

export function exportPlan(doc, plan) {
  const used = new Set(plan.steps.map(step => step.skillId))
  const actors = doc.actors.map(a => ({ ...a, skills: a.skills.filter(s => used.has(s.id)) }))
  return { type: 'transplant-rotation', version: 1, name: plan.name, actors: actors.filter(a => a.skills.length), steps: plan.steps }
}

function label(value, limit = 32, optional = false) {
  if (typeof value !== 'string' || value.length > limit || (!optional && !value.trim())) throw new Error('排轴文件的文字字段无效')
  return value.trim()
}

// 在独立副本里导入，重建所有关联，不信任文件中的游戏 ID，也不覆盖本地角色设置。
export function importPlan(source, raw) {
  if (raw?.type !== 'transplant-rotation' || raw.version !== 1 || !Array.isArray(raw.actors) || !Array.isArray(raw.steps)) {
    throw new Error('请选择技能排轴导出的 JSON 文件')
  }
  const doc = JSON.parse(JSON.stringify(source))
  const plan = newPlan(label(raw.name))
  const skills = new Map()
  for (const entry of raw.actors) {
    const name = label(entry.name)
    let actor = doc.actors.find(a => a.name === name)
    if (!actor) {
      const color = /^#[0-9a-f]{6}$/i.test(entry.color) ? entry.color : colors[doc.actors.length % colors.length]
      actor = { id: uid(), name, color, skills: [] }
      doc.actors.push(actor)
    }
    if (!Array.isArray(entry.skills)) throw new Error('技能列表缺失')
    for (const item of entry.skills) {
      const id = label(item.id, 80)
      const name = label(item.name)
      const key = label(item.key, 24, true)
      if (skills.has(id) || !Number.isFinite(item.duration) || item.duration < .1 || item.duration > 3600) {
        throw new Error('技能编号或时长无效')
      }
      let skill = actor.skills.find(s => s.name === name && s.key === key)
      if (!skill) {
        skill = { id: uid(), name, key, duration: tick(item.duration) }
        actor.skills.push(skill)
      }
      skills.set(id, skill.id)
    }
  }
  // 批量导入只排序一次，再按轨道检查冲突，避免为每个动作重排整条轴。
  plan.steps = raw.steps.map(step => {
    if (!skills.has(step.skillId) || !Number.isFinite(step.at) || !Number.isFinite(step.duration)) {
      throw new Error('动作引用的技能或时间无效')
    }
    return checkedStep({ id:uid(), skillId:skills.get(step.skillId), at:step.at, duration:step.duration,
      presses:step.presses, note:label(step.note ?? '',100,true) })
  }).sort((a,b)=>a.at-b.at)
  const lastEnd = new Map()
  for (const row of resolveSteps(doc,plan)) {
    if (row.at<lastEnd.get(row.actorId)) throw new Error('同一角色的动作有重叠，请调整开始时间或时长')
    lastEnd.set(row.actorId,row.end)
  }
  const base = plan.name
  let n = 2
  while (doc.plans.some(p => p.name === plan.name)) plan.name = base.slice(0, 24) + ' (' + n++ + ')'
  doc.plans.push(plan)
  doc.active = plan.id
  return doc
}
