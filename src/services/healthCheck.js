// ═══════════════════════════════════════════════════════════════════
// 数据体检：托管进度 vs 执行记录
//
// 为什么要它：进度以前有两种来源（项目里的 completedTimes / 执行记录条数），
// 早期版本删记录时不会回退项目计数，历史数据里就留下了「进度 8 次、记录 6 条」
// 这种对不上的情况。启动迁移只敢修派生字段（天数、剩余），改业务值必须由人确认，
// 所以这里做成体检面板：先列出来，你点哪一个就按哪一个的记录校正。
//
// 校正规则（与「删除记录时回退进度」同一套口径）：
//   · completedTimes 以「该项目的已完成记录条数」为准
//   · plannedTimes 不低于 completedTimes
//   · remainingDays = max(0, planned − completed)
//   · 「次数用尽才完成」的项目，校正后不足则退回托管中
//   · 已归档 / 已取消不参与（归档是收尾快照，不该被记录数改写）
// ═══════════════════════════════════════════════════════════════════

import { projectsRepo, completionsRepo } from '../data/repos.js'
import { isHosting, isArchived, isCancelled, hostView, STATE, hostLeftLabel } from '../domain/project.js'
import { getDisplayName } from '../domain/mask.js'

/** 每条托管项目「已完成」记录计数：{ projectId -> n } */
function doneCounts() {
  const byProject = new Map(projectsRepo.state.value.map(p => [String(p.id), p]))
  const counts = new Map()
  for (const c of completionsRepo.state.value) {
    if (!c || typeof c !== 'object') continue
    if (String(c.result || 'done') !== 'done') continue
    const id = String(c.projectId || c.taskId || '')
    if (!id) continue
    // wasHosting 缺失是历史形态：按项目类型推断（未知项目按托管算，宁可列出来让人看）
    const project = byProject.get(id)
    const hostingRecord = c.wasHosting === true
      || (c.wasHosting !== false && (!project || isHosting(project)))
    if (!hostingRecord) continue
    counts.set(id, (counts.get(id) || 0) + 1)
  }
  return counts
}

/**
 * 体检：列出「已完成次数 ≠ 执行记录条数」的托管项目。
 * 已归档 / 已取消 / 单次项目不参与，避免刷出一堆噪音。
 */
export function inspectHosts() {
  const counts = doneCounts()
  const rows = []
  for (const p of projectsRepo.state.value) {
    if (!isHosting(p) || isArchived(p) || isCancelled(p)) continue
    const hv = hostView(p)
    const records = counts.get(String(p.id)) || 0
    const diff = hv.completed - records
    if (!diff) continue
    rows.push({
      id: String(p.id),
      name: getDisplayName(p) || p.account || '未命名',
      game: p.gameName || p.game || '',
      service: p.service || '',
      planned: hv.planned,
      completed: hv.completed,
      records,
      diff,
      // 正数 = 项目里多记了；负数 = 项目里少记了（记录比进度多）
      kind: diff > 0 ? 'over' : 'under',
      startDate: hv.startDate,
      endDate: hv.endDate,
      leftLabel: hostLeftLabel(hv),
      state: p.state || '',
    })
  }
  return rows.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
}

/**
 * 按执行记录校正完成次数。
 * ids 为空数组 / 省略 = 全部校正；只处理体检会列出的那批项目。
 * 返回实际改动的项目数。
 */
export function applyRecordTruth(ids) {
  const counts = doneCounts()
  const wanted = Array.isArray(ids) && ids.length ? new Set(ids.map(String)) : null
  const all = projectsRepo.state.value
  let changed = 0
  const next = all.map(p => {
    if (!isHosting(p) || isArchived(p) || isCancelled(p)) return p
    if (wanted && !wanted.has(String(p.id))) return p
    const records = counts.get(String(p.id)) || 0
    const before = Math.max(0, Number(p.host?.completedTimes) || 0)
    if (records === before) return p
    const host = { ...(p.host || {}), completedTimes: records }
    const planned = Math.max(Number(host.plannedTimes) || 0, records)
    host.plannedTimes = planned
    const patch = { host, remainingDays: Math.max(0, planned - records) }
    if (p.state === STATE.COMPLETED && records < planned) {
      patch.state = STATE.ACTIVE
      patch.status = 2
      patch.completedAt = ''
    }
    changed++
    return { ...p, ...patch }
  })
  if (changed > 0) projectsRepo.replaceAll(next)
  return changed
}
