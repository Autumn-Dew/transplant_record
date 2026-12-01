// ═══════════════════════════════════════════════════════════════════
// 项目（单次 / 托管）领域模型 — 纯函数，不依赖 Vue / localStorage
//
// 关键职责划分（务必保持独立）：
//   项目生命周期状态  → project.state
//   每日代办状态      → task.status（代办层）
//   执行记录          → completion.result（事实层，独立保存）
//
// v1 → v2 迁移原则：
//   * 旧字段一律原位保留，只做「新增」，不删除、不改名、不改语义。
//   * 迁移幂等：已迁移的记录不会二次改写（schemaVersion 判定）。
//   * 无法确定的含义不猜测、不丢弃。
// ═══════════════════════════════════════════════════════════════════

import { fmtDate, addMonth, monthSpanDays, todayLocal, diffDays, isYmd, daysBetween, endDateFromDays } from '../utils/date.js'

export const PROJECT_SCHEMA_VERSION = 3

export const KIND = {
  ONE_OFF: 'oneoff',   // 单次项目
  HOSTING: 'hosting',  // 托管项目
}

// 项目生命周期状态（与代办状态、执行记录状态互不混用）
export const STATE = {
  SCHEDULED: 'scheduled', // 待开始（已创建、尚未生效，如续费项目）
  PENDING: 'pending',     // 待执行（单次项目待办）
  ACTIVE: 'active',       // 托管中
  PAUSED: 'paused',       // 暂停中
  EXPIRED: 'expired',     // 已到期
  COMPLETED: 'completed', // 已完成
  CANCELLED: 'cancelled', // 已取消
  ARCHIVED: 'archived',   // 已归档
}

export const STATE_LABEL = {
  [STATE.SCHEDULED]: '待开始',
  [STATE.PENDING]: '待执行',
  [STATE.ACTIVE]: '托管中',
  [STATE.PAUSED]: '暂停中',
  [STATE.EXPIRED]: '已到期',
  [STATE.COMPLETED]: '已完成',
  [STATE.CANCELLED]: '已取消',
  [STATE.ARCHIVED]: '已归档',
}

export const PLAN_MODE = {
  DAILY: 'daily',       // 每日执行
  WEEKLY: 'weekly',     // 每周指定日期执行
  CUSTOM: 'custom',     // 自定义执行计划（仅记录说明，不自动生成代办）
}

function num(v, d = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : d
}

function str(v, d = '') {
  return v == null ? d : String(v)
}

// ── v1 status ⇄ v2 kind / state ──
export function kindFromLegacy(status) {
  return num(status, 1) === 2 ? KIND.HOSTING : KIND.ONE_OFF
}

export function stateFromLegacy(raw) {
  if (raw.cancelledAt) return STATE.CANCELLED
  if (raw.archivedAt) return STATE.ARCHIVED
  if (raw.locked) return STATE.SCHEDULED
  const s = num(raw.status, 1)
  if (s === 0) return STATE.COMPLETED
  if (s === 2) return STATE.ACTIVE
  return STATE.PENDING
}

// ── 托管计划：由托管起止日期与执行计划推导「计划次数」 ──
// plan: { mode, weekdays: number[1-7], timesPerDay }
export function hostTimesPerWeek(plan) {
  if (!plan || plan.mode !== PLAN_MODE.WEEKLY) return 7
  const days = Array.isArray(plan.weekdays) ? plan.weekdays.map(Number).filter(d => d >= 1 && d <= 7) : []
  return days.length ? new Set(days).size : 0
}

// 按周期推导计划总次数（daily=每天 timesPerDay 次；weekly=每周若干天）
export function plannedTimesFor(plan, cycleDays) {
  const tpd = Math.max(1, num(plan?.timesPerDay, 1))
  const days = Math.max(1, num(cycleDays, 30))
  if (plan?.mode === PLAN_MODE.WEEKLY) {
    return Math.round(hostTimesPerWeek(plan) / 7 * days * tpd)
  }
  return Math.round(days * tpd)
}

// 是否为托管项目（兼容 v1：无 kind 时按 status===2 判定）
export function isHosting(p) {
  if (!p) return false
  return p.kind ? p.kind === KIND.HOSTING : num(p.status, 1) === 2
}

// 是否已完成（兼容 v1：status===0）
export function isCompleted(p) {
  if (!p) return false
  if (p.state) return p.state === STATE.COMPLETED
  return num(p.status, 1) === 0
}

// 是否已归档 / 已取消（这些不进入今日代办）
// 「归档」是独立标记（archivedAt），不覆盖已完成 / 已取消等业务状态
export function isArchived(p) {
  if (!p) return false
  return !!p.archivedAt || p.state === STATE.ARCHIVED
}

export function isCancelled(p) {
  if (!p) return false
  return !!p.cancelledAt || p.state === STATE.CANCELLED
}

export function isClosed(p) {
  return isArchived(p) || isCancelled(p)
}

// 托管是否已到期（派生判定，不改写存储状态）
/**
 * 距托管结束还有几天（**不含今天**）：正数=还剩几天，0=今天到期，负数=已过期几天。
 * 与 hostView(...).daysLeft 同口径；页面展示请优先用 hostView / hostDueText。
 */
export function daysLeftTo(p, today = todayLocal()) {
  const end = p && p.host && p.host.endDate
  if (!isYmd(end)) return null
  return diffDays(today, end)
}

export function isExpired(p, today = todayLocal()) {
  if (!isHosting(p)) return false
  const end = p.host?.endDate
  if (!isYmd(end)) return false
  if (isCompleted(p) || isClosed(p)) return false
  return diffDays(end, today) > 0
}

// 托管进度：{ planned, completed, remaining, dayIndex, totalDays }
// 兼容包装：新代码请用 hostView（统一口径见下）
export function hostProgress(p, opts) {
  const v = hostView(p, opts)
  return {
    planned: v.planned,
    completed: v.completed,
    remaining: v.remaining,
    legacyRemaining: v.legacyRemaining,
    dayIndex: v.dayIndex,
    totalDays: v.totalDays,
    startDate: v.startDate,
    endDate: v.endDate,
  }
}

/**
 * 托管视图 —— 全站唯一的「托管日期 / 天数 / 进度 / 剩余」口径。
 *
 * 所有页面（代肝代办、工作日记、日报、项目详情）都必须读这里，禁止再用
 * 「totalDays - dayIndex + 1」这类各写一遍的算式。
 *
 * 口径（已与产品确认）：
 *   · 托管天数含首尾：8/01 → 8/30 = 30 天（与 cycleDays 同义，日期优先）
 *   · 第几天：未开始 = 0；进行中 1..totalDays；过了结束日锁定在 totalDays
 *   · 剩余天数**不含今天**：今天到期 = 0，已过期 = 负数（与 daysLeftTo 同口径）
 *   · 次数：计划 planned、已完成 completed、剩余 max(0, planned - completed)
 *
 * today 可显式传入（页面用响应式的「今天」ref），跨过每日刷新时间后能跟着变。
 */
export function hostView(p, { today = todayLocal() } = {}) {
  const host = p?.host || {}
  const startDate = isYmd(host.startDate) ? host.startDate : (p?.createdAt ? fmtDate(p.createdAt) : todayLocal())
  const fallbackDays = Math.max(1, num(host.cycleDays, 0) || monthSpanDays(p?.createdAt) || 30)
  const endDate = isYmd(host.endDate) ? host.endDate : endDateFromDays(startDate, fallbackDays)
  // 天数以真实起止为准：cycleDays 只是「用户填的天数」，日期被改过时以日期为事实
  const spanDays = isYmd(startDate) && isYmd(endDate) ? daysBetween(startDate, endDate) : 0
  const totalDays = spanDays > 0 ? spanDays : fallbackDays
  const planned = num(host.plannedTimes, 0) || totalDays
  const completed = Math.max(0, num(host.completedTimes, 0))
  // 每天最多能做几次（每日计划才可能 > 1；每周计划这里按每天可做算，宁可高估容量也不误报「做不完」）
  const perDay = Math.max(1, num(host.plan?.timesPerDay, 1))
  const t = isYmd(today) ? today : todayLocal()
  const started = isYmd(startDate) ? diffDays(t, startDate) <= 0 : false
  // 剩余天数（不含今天）：未开始 = 整段天数；今天到期 = 0；过期 = 负数
  const daysLeft = !isYmd(endDate)
    ? null
    : (!started ? totalDays : diffDays(t, endDate))
  const dayIndex = !started
    ? 0
    : Math.max(1, Math.min(diffDays(startDate, t) + 1, totalDays))
  return {
    hosting: isHosting(p),
    closed: isClosed(p),
    started,
    expired: daysLeft != null && daysLeft < 0,
    startDate,
    endDate,
    totalDays,
    dayIndex,
    // 剩余天数（不含今天）：今天到期 0、过期负数；没有结束日时为 null
    daysLeft,
    daysToEnd: daysLeft,
    planned,
    completed,
    remaining: Math.max(0, planned - completed),
    percent: planned > 0 ? Math.min(100, Math.round((completed / planned) * 100)) : 0,
    perDay,
    legacyRemaining: p?.remainingDays,
  }
}

/**
 * 临期 / 做不完的警示 —— 全站唯一口径（代肝代办列表、日报工具栏都读它）。
 *
 * 分档按「还能做几天」算（**含今天**，与人的直觉一致）：
 *   可做 1 天（只有今天）→ tone 'bars'  顶部两侧加粗
 *   可做 2 天（今天+明天）→ tone 'mid'   顶部中间加粗
 *   可做 3 天            → tone 'plain' 只有细红框
 *   可做 4 天以上        → 不提示（除非次数做不完 / 已完成 ≥90%）
 * 过期 → 'bars'；次数做不完跟着可做天数走；≥90% → 'plain'。
 *
 * 注意：内部用 `daysLeft + 1`（可做天数），而不是 `daysLeft`（不含今天，
 * 今天到期 = 0）—— 后者会让「明天到期」和「今天到期」落到同一档。
 * 返回里的 `level` 只表示紧急度（3 最急 → 1），样式一律看 `tone`。
 */
export function hostAlert(v) {
  if (!v || v.daysLeft == null) return null
  const left = Math.max(0, v.remaining || 0)
  const leftTail = left > 0 ? '，还剩 ' + left + ' 次' : ''
  // 还能做几天（含今天）：1 = 只剩今天，2 = 今天 + 明天 …
  const canDo = v.daysLeft + 1
  const dayTone = canDo === 1 ? 'bars' : canDo === 2 ? 'mid' : canDo === 3 ? 'plain' : ''

  if (v.daysLeft < 0) {
    return { level: 3, tone: 'bars', kind: 'expired', short: '已过期', full: '已过期 ' + Math.abs(v.daysLeft) + ' 天' + leftTail }
  }

  // 这些天能消化多少次
  const capacity = Math.max(1, canDo * Math.max(1, v.perDay || 1))
  if (left > capacity) {
    const behind = left - capacity
    return {
      level: 2,
      // 可做天数在 3 天以内时仍按天数档位走，别让「做不完」抢了天数的表达
      tone: dayTone || 'bars',
      kind: 'short',
      short: '还差 ' + behind + ' 次',
      full: '还剩 ' + left + ' 次，只有 ' + canDo + ' 天（每天最多 ' + Math.max(1, v.perDay || 1) + ' 次），还差 ' + behind + ' 次做不完',
    }
  }
  if (canDo === 3) {
    return { level: 1, tone: 'plain', kind: 'days', short: '剩 3 天', full: '还剩 3 天（含今天）到期' + leftTail }
  }
  if (canDo === 2) {
    return { level: 1, tone: 'mid', kind: 'near', short: '剩 2 天', full: '还剩 2 天（含今天）到期' + leftTail }
  }
  if (canDo === 1) {
    return { level: 2, tone: 'bars', kind: 'last-day', short: '剩 1 天', full: '只剩今天最后 1 天到期' + leftTail }
  }
  const pct = v.percent || 0
  if (pct >= 90 && left > 0) {
    return {
      level: 1,
      tone: 'plain',
      kind: 'almost',
      short: pct + '%',
      full: '已完成 ' + v.completed + '/' + v.planned + ' 次（' + pct + '%），快结束了，注意续费/收尾',
    }
  }
  return null
}

/** 到期提示的**唯一文案**：已过期 N 天 / 还剩 N 天（含今天，今天到期 = 还剩 1 天） */
export function hostDueText(v) {
  if (!v || v.daysLeft == null) return ''
  if (v.daysLeft < 0) return '已过期 ' + Math.abs(v.daysLeft) + ' 天'
  return '还剩 ' + (v.daysLeft + 1) + ' 天'
}

/**
 * 下拉 / 标签用的短标记：剩余 N 天 / 已过期 N 天
 *
 * 与警示档位同口径（**含今天**）：今天到期 = 剩余 1 天、明天到期 = 剩余 2 天。
 * 这样「标签说剩 2 天」和「边框是 2 天档」永远对得上。
 */
export function hostLeftLabel(v) {
  if (!v || v.daysLeft == null) return ''
  if (v.daysLeft < 0) return '已过期 ' + Math.abs(v.daysLeft) + ' 天'
  return '剩余 ' + (v.daysLeft + 1) + ' 天'
}

/** 第几天文案：未开始时不报「第 1 天」 */
export function hostDayText(v) {
  if (!v) return ''
  return v.started ? '第 ' + v.dayIndex + ' 天' : '未开始'
}

function payId() {
  return 'pay-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
}

export function normalizePayment(raw, fallback = {}) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const amount = r.amount === '' || r.amount == null
    ? num(fallback.amount, 0)
    : num(r.amount, 0)
  return {
    id: str(r.id) || payId(),
    amount,
    paidAt: isYmd(r.paidAt) ? r.paidAt : (isYmd(fallback.paidAt) ? fallback.paidAt : ''),
    days: Math.max(0, Math.round(num(r.days, 0))),
    note: str(r.note),
    createdAt: str(r.createdAt) || str(fallback.createdAt),
  }
}

export function normalizePayments(list, fallback = {}) {
  return (Array.isArray(list) ? list : [])
    .filter(x => x && typeof x === 'object')
    .map(x => normalizePayment(x, fallback))
}

/**
 * 订单记录视图（只读）：
 *   · 项目自己的 payments 为准（规范化后返回，不改写原对象）
 *   · 老项目没有该字段 → 由项目自身派生**一条**（金额 / 收费日 / 周期天数），
 *     因此打开老项目不会凭空写入 payments 字段
 */
export function paymentsOf(p) {
  if (!p || !isHosting(p)) return []
  const own = Array.isArray(p.payments) ? p.payments.filter(x => x && typeof x === 'object') : []
  if (own.length) return normalizePayments(own)
  const host = p.host || {}
  const amount = p.actualFee !== '' && p.actualFee != null ? p.actualFee : (p.totalFee ?? '')
  return [normalizePayment({
    // 派生订单的 ID 稳定（同一项目每次读取一致）
    id: `${str(p.id)}-pay1`,
    amount,
    paidAt: isYmd(p.paidAt) ? p.paidAt : fmtDate(createdAtOf(p)),
    days: num(host.cycleDays, 0),
    note: '',
    createdAt: str(p.createdAt),
  })]
}

// 累计收费（各笔订单金额之和）
export function paidTotalOf(p) {
  return paymentsOf(p).reduce((s, x) => s + num(x.amount, 0), 0)
}

// ── 规范化（读时校正，不写回）──
export function normalizeProject(raw, { now = todayLocal() } = {}) {
  const p = { ...raw }
  p.id = str(p.id) || `p-${Math.random().toString(36).slice(2, 10)}`
  p.createdAt = p.createdAt || new Date().toISOString()

  p.kind = p.kind || kindFromLegacy(p.status)
  p.state = p.state || stateFromLegacy(p)
  p.schemaVersion = num(p.schemaVersion, PROJECT_SCHEMA_VERSION)
  // v1 兼容视图：status 与 state 保持同步（旧页面仍读 status）
  p.status = p.status == null ? legacyStatusOf(p) : num(p.status, 1)

  if (p.kind === KIND.HOSTING) {
    p.host = normalizeHost(p, now)
    // 连续托管关系 ID：由 createProject / renewProject / 迁移补全；
    // 为空时读取侧会按 prevTaskId 追溯（domain/hosting-chain.js resolveChainId）
    p.hostingChainId = str(p.hostingChainId)
    // 收费归属日期（收入统计依据，绝不使用项目结束日期）
    if (!isYmd(p.paidAt)) p.paidAt = fmtDate(createdAtOf(p))
    // 收费记录（订单）：只规范化已存在的数组，不凭空创建 —— 老项目保持「没有该字段」，
    // 由 paymentsOf() 读取侧派生，因此打开/查看不会给历史记录写入新字段。
    if (Array.isArray(p.payments)) p.payments = normalizePayments(p.payments)
  } else if (!isYmd(p.plannedDate)) {
    // 单次项目的计划执行日期（默认创建日），用于「今日到期待办」与延期
    p.plannedDate = fmtDate(createdAtOf(p))
  }
  p.gameName = str(p.gameName || p.game)
  return p
}

function createdAtOf(p) {
  try {
    const d = new Date(p.createdAt)
    return isNaN(d.getTime()) ? new Date() : d
  } catch {
    return new Date()
  }
}

function legacyStatusOf(p) {
  if (p.state === STATE.COMPLETED) return 0
  if (p.kind === KIND.HOSTING || p.state === STATE.ACTIVE) return 2
  return 1
}

function normalizeHost(p, now) {
  const prev = p.host && typeof p.host === 'object' ? p.host : {}
  const createdAt = p.createdAt
  const startDate = isYmd(prev.startDate) ? prev.startDate : fmtDate(createdAt)
  // 周期天数以「用户填的天数」为准；结束日是派生值（开始日 + 天数 − 1，含首尾）。
  // v1.0.42 的结束日按「+1 个月」算（9/10 → 10/10），比天数多一天，
  // 一改天数就会「退回」正确值，看起来像少了一天 —— 这里统一按天数校正结束日。
  const prevDays = Math.max(0, num(prev.cycleDays, 0) || 0)
  const rawEnd = isYmd(prev.endDate) ? prev.endDate : addMonth(startDate)
  const spanDays = Math.max(1, daysBetween(startDate, rawEnd))
  const cycleDays = prevDays || monthSpanDays(createdAt) || spanDays || 30
  const endDate = cycleDays !== spanDays ? endDateFromDays(startDate, cycleDays) : rawEnd
  const plan = {
    mode: prev.plan?.mode || PLAN_MODE.DAILY,
    weekdays: Array.isArray(prev.plan?.weekdays) ? prev.plan.weekdays.map(Number) : [],
    timesPerDay: Math.max(1, num(prev.plan?.timesPerDay, 1)),
  }
  // 计划次数：优先用已存值；否则由周期推导；再不行用旧 remainingDays 兜底
  const legacyRemaining = p.remainingDays === '' || p.remainingDays == null ? null : num(p.remainingDays)
  let plannedTimes = num(prev.plannedTimes, 0)
  if (!plannedTimes) {
    plannedTimes = legacyRemaining != null ? Math.max(cycleDays, legacyRemaining) : cycleDays
  }
  let completedTimes = num(prev.completedTimes, -1)
  if (completedTimes < 0) {
    completedTimes = legacyRemaining != null ? Math.max(0, plannedTimes - legacyRemaining) : 0
  }
  return {
    startDate,
    endDate,
    cycle: prev.cycle || 'month',
    cycleDays,
    plan,
    plannedTimes,
    completedTimes,
    skippedTimes: num(prev.skippedTimes, 0),
    abnormalTimes: num(prev.abnormalTimes, 0),
    cancelledTimes: num(prev.cancelledTimes, 0),
    // 显式延期（不执行）的日期清单
    skippedDates: Array.isArray(prev.skippedDates) ? prev.skippedDates.filter(isYmd) : [],
    // 「漏做补偿」的检查游标：这天之前的日子已经核过（含当天），下次从这天起往后查。
    // 只在第一次核漏做时写入，之后每次校正都推进到今天 —— 保证幂等、不重复顺延结束日。
    missedCheckedTo: isYmd(prev.missedCheckedTo) ? prev.missedCheckedTo : '',
  }
}

// 批量规范化（保持顺序）
export function normalizeProjects(list, opts) {
  return (Array.isArray(list) ? list : []).filter(r => r && typeof r === 'object').map(r => normalizeProject(r, opts))
}

// 是否为「需要迁移」的记录
export function needsMigration(raw) {
  return num(raw?.schemaVersion, 1) < PROJECT_SCHEMA_VERSION
}
