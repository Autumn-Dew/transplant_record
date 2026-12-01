// ═══════════════════════════════════════════════════════════════════
// 数据迁移（纯函数）— v1 → v2
//
// 原则：
//   1. 不删除、不改名、不改写任何原有字段，只做「新增」。
//   2. 幂等：schemaVersion 已达标的数据原样返回，不会重复加工。
//   3. 失败可回滚：调用方在写入前保存备份（makeBackup），
//      rollbackFrom(backup) 可完整还原。
//   4. 无法确认含义的旧数据一律保留原字段，不猜测、不丢弃。
// ═══════════════════════════════════════════════════════════════════

import { normalizeProject, needsMigration as projectNeedsMigration, PROJECT_SCHEMA_VERSION } from './project.js'
import { normalizeCompletion, COMPLETION_SCHEMA_VERSION } from './completion.js'
import { assignChainIds } from './hosting-chain.js'

export function makeBackup(records, { label = '', now = new Date() } = {}) {
  return {
    ___backup: true,
    label,
    createdAt: now.toISOString(),
    count: Array.isArray(records) ? records.length : 0,
    records: JSON.parse(JSON.stringify(records ?? [])),
  }
}

export function rollbackFrom(backup) {
  if (!backup || backup.___backup !== true || !Array.isArray(backup.records)) return null
  return JSON.parse(JSON.stringify(backup.records))
}

export function needsMigration(rawRecord, currentVersion) {
  return Number(rawRecord?.schemaVersion || 1) < currentVersion
}

// ── 项目（tr-accounts / boosting-records.json）v1/v2 → v3 ──
export function migrateProjects(rawList, { now } = {}) {
  const list = Array.isArray(rawList) ? rawList : []
  let changed = 0
  const step = list.map(raw => {
    if (!raw || typeof raw !== 'object') return raw
    if (!projectNeedsMigration(raw)) return raw
    const p = normalizeProject(raw, now ? { now } : undefined)
    changed++
    return { ...p, schemaVersion: PROJECT_SCHEMA_VERSION, migratedFrom: Number(raw.schemaVersion || 1) }
  })
  // 第二轮新增：连续托管关系 ID（幂等；已有该字段的记录原样保留）
  const chain = assignChainIds(step)
  return { records: chain.records, changed: changed + chain.changed, version: PROJECT_SCHEMA_VERSION }
}

// ── 执行记录（tr-completions）v1 → v2 ──
export function migrateCompletions(rawList, { now } = {}) {
  const list = Array.isArray(rawList) ? rawList : []
  let changed = 0
  const records = list.map(raw => {
    if (!raw || typeof raw !== 'object') return raw
    if (!needsMigration(raw, COMPLETION_SCHEMA_VERSION)) return raw
    const c = normalizeCompletion(raw)
    changed++
    return { ...c, schemaVersion: COMPLETION_SCHEMA_VERSION, migratedFrom: Number(raw.schemaVersion || 1) }
  })
  return { records, changed, version: COMPLETION_SCHEMA_VERSION }
}

/* ══════════════════════════════════════════════════════════════════
   老数据校正（幂等、纯函数）

   背景：托管天数 / 剩余次数以前各算一套，存下来的派生字段（remainingDays、
   cycleDays）可能早就跟真实起止对不上了。这里只修**派生字段**，不动任何
   用户有意义的业务值（已完成次数、状态、金额一概不碰）。
   ══════════════════════════════════════════════════════════════════ */

/**
 * 校正托管项目的派生字段：
 *   · plannedTimes 不低于 completedTimes（避免出现「已完成 > 计划」的负数剩余）
 *   · remainingDays = max(0, planned − completed)（兼容视图，跟着一起正）
 *
 * 注意：cycleDays 与起止日期的一致性由 normalizeProject 负责（它按「开始日 + 天数 − 1」
 * 校正结束日），这里不再二次改，免得两边互相打架。
 * 返回 { records, changed }，没有任何字段需要改时元素引用保持不变。
 */
export function repairHostRecords(rawList) {
  const list = Array.isArray(rawList) ? rawList : []
  let changed = 0
  const records = list.map(raw => {
    if (!raw || typeof raw !== 'object') return raw
    const p = normalizeProject(raw)
    if (!p.host) return raw
    const host = { ...p.host }
    const completed = Math.max(0, Number(host.completedTimes) || 0)
    const planned = Math.max(Number(host.plannedTimes) || 0, completed)
    const remaining = Math.max(0, planned - completed)
    const plannedChanged = planned !== host.plannedTimes
    const remainingChanged = Number(p.remainingDays) !== remaining
    if (!plannedChanged && !remainingChanged) return raw
    if (plannedChanged) host.plannedTimes = planned
    changed++
    return { ...p, host, remainingDays: remaining }
  })
  return { records, changed }
}

/**
 * 补齐执行记录里缺失的关联字段（早期记录可能只写了 taskId / date）。
 * 只补**关联字段**，不补业务字段：
 *   · projectId / taskId / completedDate / result —— 缺失时按既有字段推导
 *   · wasHosting **不补**：v1.0.42 的精简记录本来就没有这个字段，
 *     凭空加会改掉历史数据形态；判断记录归属时改为「缺失按项目类型推断」。
 */
export function repairCompletionFields(rawList) {
  const list = Array.isArray(rawList) ? rawList : []
  let changed = 0
  const records = list.map(raw => {
    if (!raw || typeof raw !== 'object') return raw
    const next = { ...raw }
    let dirty = false
    const projectId = String(next.projectId || next.taskId || '')
    if (!next.projectId && projectId) { next.projectId = projectId; dirty = true }
    if (!next.taskId && projectId) { next.taskId = projectId; dirty = true }
    if (!next.completedDate && next.date) { next.completedDate = next.date; dirty = true }
    if (!next.result) { next.result = 'done'; dirty = true }
    if (!dirty) return raw
    changed++
    return next
  })
  return { records, changed }
}

/** 记录新旧比较：日期 + 时间 + 创建时间，越大越新 */
function completionOrderKey(c) {
  return [
    String(c.completedDate || c.date || ''),
    String(c.time || ''),
    String(c.createdAt || ''),
  ].join(' ')
}

/**
 * 同项目同一天的多条「已完成」去重 —— 只保留最新那条。
 *
 * 为什么限定条件：
 *   · 只处理托管记录（wasHosting），单次项目一天多条不在讨论范围
 *   · 只处理非「已完成」以外的结果？不 —— 只处理 result = done，跳过/异常各算一类，互不冲突
 *   · plan.timesPerDay > 1 的项目一天多次是**合法配置**，整条跳过，绝不去重
 *
 * 返回 { records, removed }：records 保持原有顺序（新记录一般在前）。
 */
export function dedupeHostingCompletions(rawList, projects) {
  const list0 = Array.isArray(projects) ? projects : []
  const multiPerDay = new Set()
  const byId = new Map()
  for (const p of list0) {
    if (!p) continue
    byId.set(String(p.id), p)
    if (!p.host) continue
    if ((Number(p.host.plan?.timesPerDay) || 1) > 1) multiPerDay.add(String(p.id))
  }
  const list = Array.isArray(rawList) ? rawList : []
  const out = []
  const indexOf = new Map()
  let removed = 0
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') { out.push(raw); continue }
    const projectId = String(raw.projectId || raw.taskId || '')
    const day = String(raw.completedDate || raw.date || '')
    const isDone = String(raw.result || 'done') === 'done'
    // wasHosting 缺失是历史形态：按项目类型推断，别把老记录排除在去重之外
    const project = byId.get(projectId)
    const isHostingRecord = raw.wasHosting === true
      || (raw.wasHosting !== false && !!project && (project.kind === 'hosting' || !!project.host))
    const skip = !projectId || !day || !isDone || !isHostingRecord || multiPerDay.has(projectId)
    if (skip) { out.push(raw); continue }
    const key = projectId + '|' + day
    const at = indexOf.get(key)
    if (at == null) {
      indexOf.set(key, out.length)
      out.push(raw)
      continue
    }
    // 已经有同一天的一条了：留更新的那条，旧的丢掉
    if (completionOrderKey(raw) > completionOrderKey(out[at])) out[at] = raw
    removed++
  }
  return { records: out, removed }
}
