import { lengthOf, resolveSteps, tick } from './rotation.js'

// 只保存排轴引用，顺序可重复。某段失效时保留其余段，避免把循环入口挪到启动轴。
export function relayDraft(doc) {
  const plans = doc.plans.filter(p => p.steps.length)
  const ids = new Set(plans.map(p => p.id))
  const saved = doc.relay
  const items = []
  let loopTo = null
  if (Array.isArray(saved?.items)) {
    saved.items.forEach((item, i) => {
      if (!ids.has(item?.planId)) return
      if (saved.loopTo === i) loopTo = items.length
      items.push({planId:item.planId, count:validCount(item.count) ? item.count : 1})
    })
  }
  if (items.length) return {items, loopTo}
  return {items:plans.map(p => ({planId:p.id, count:1})), loopTo:plans.length > 1 ? 1 : null}
}

const validCount = value => Number.isInteger(value) && value >= 1 && value <= 99

// 将一趟接力映射到同一个时钟。每轮动作独立编号，跨轴不重启计时器或输入监听。
export function buildRelay(doc, {items, loopTo}) {
  const plans = new Map(doc.plans.map(p => [p.id, p]))
  const rows = []
  const stages = []
  let total = 0
  if (!items.length) throw new Error('请先添加至少一段排轴')
  for (const [index, {planId, count}] of items.entries()) {
    const plan = plans.get(planId)
    if (!plan?.steps.length) throw new Error('第 ' + (index+1) + ' 段缺少可播放的排轴')
    if (!validCount(count)) throw new Error('播放次数需为 1 至 99 的整数')
    const steps = resolveSteps(doc, plan)
    const duration = lengthOf(steps)
    const at = total
    total = tick(at + duration * count)
    stages.push({index, planId, name:plan.name, count, at, end:total, duration, rows:steps})
    for (let n = 0; n < count; n++) {
      const offset = at + n * duration
      for (const row of steps) {
        rows.push({...row, id:index+'-'+n+'-'+row.id, at:tick(offset+row.at), end:tick(offset+row.end)})
      }
    }
  }
  if (loopTo !== null && !stages[loopTo]) throw new Error('请选择接力结束后的播放方式')
  return {rows, stages, total, loopTo, loopFrom:stages[loopTo]?.at ?? 0}
}

// 轨道只渲染当前轮。用绝对时间判定所在轮，避免 0.3 / 0.1 等浮点边界误差。
export function relayPosition(relay, time) {
  const stage = relay.stages.find(s => time < s.end) ?? relay.stages.at(-1)
  const round = Math.min(stage.count, Math.floor((time-stage.at+1e-8)/stage.duration) + 1)
  const offset = tick(stage.at + (round-1)*stage.duration)
  return {stage, round, offset, time:Math.round((time-offset)*1e9)/1e9}
}
