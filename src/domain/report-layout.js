// ═══════════════════════════════════════════════════════════════════
// 日报卡片布局
//
// 以前六张卡（日常 / 周常 / 资源 / 计划 / 备注 / 截图）是写死在
// ReportSheet.vue 里的 div：顺序、能不能并排、能不能删都改不了。
// 现在拆成一份「卡片清单」：
//   · 内置卡可调顺序、可切「整行 / 半宽」、可临时隐藏；
//   · 可加任意多张自定义卡（标题 + 若干条目行）；
//   · 宽度只有两档，靠 flex-wrap 自动折行即可表达并排，
//     不需要在数据里写「第几行第几列」这种容易写坏的坐标。
//
// 清单会跟模板一起走草稿（tr-report-draft）与全局预设（game.report.layout）。
// ═══════════════════════════════════════════════════════════════════

/** 可选的卡片宽度：full = 独占一行；half = 半宽，相邻两张自动并排 */
export const CARD_WIDTHS = ['full', 'half']

export const CARD_WIDTH_LABEL = { full: '整行', half: '半宽' }

/* ── 条目行：两种形态 ──
   check  按钮型：标签 + 「完成 / 未完成」（与日报里的「每日任务」一致）
   text   文本型：标签 + 一个输入框（与「理智剩余」一致，直接填数字或文字） */
/** 建立一个倒计时行：默认基准值 30、基准日为今天 */
export function makeCountdownRow(label, today) {
  return {
    label: String(label || '倒计时').trim() || '倒计时',
    kind: 'countdown',
    // 初始为空：用户在那个框里填什么，就是今天的值
    base: null,
    baseDate: typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today)
      ? today
      : new Date().toISOString().slice(0, 10),
  }
}

export const ROW_KINDS = ['check', 'text', 'countdown', 'oneshot', 'roll']
export const ROW_KIND_LABEL = { check: '按钮', text: '文本', countdown: '计时', oneshot: '单次', roll: '顺延' }

/**
 * 规范化条目行。兼容两种历史写法：
 *   '每日任务'                     → { label: '每日任务', kind: 'check' }
 *   { label: '理智剩余', kind: 'text' } → 原样保留
 */

/**
 * 算倒计时行的当前值：base 减去「基准日到今天」的天数。
 * 跨天自动递减，不需要任何定时器 —— 每次渲染按当天日期重算。
 * 减到 0 就停在 0（不会出现负数天数）。
 */
export function countdownValue(row, today) {
  if (!row || row.kind !== 'countdown') return null
  if (row.base == null || row.base === '') return null
  const base = Number(row.base)
  if (!Number.isFinite(base) || !row.baseDate) return null
  const t = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : ''
  if (!t) return Math.max(0, base)
  const a = Date.parse(row.baseDate + 'T00:00:00')
  const b = Date.parse(t + 'T00:00:00')
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Math.max(0, base)
  const days = Math.floor((b - a) / 86400000)
  return Math.max(0, base - days)
}
export function normalizeRows(list, { allowEmpty = false } = {}) {
  return (Array.isArray(list) ? list : [])
    .map((item, index) => {
      if (typeof item === 'string') {
        const label = item.trim()
        if (!label && !allowEmpty) return null
        return { label, kind: 'check' }
      }
      if (!item || typeof item !== 'object') return null
      const label = String(item.label == null ? '' : item.label).trim()
      if (!label && !allowEmpty) return null
      const kind = item.kind === 'text' ? 'text'
        : item.kind === 'countdown' ? 'countdown'
        : item.kind === 'oneshot' ? 'oneshot'
        : item.kind === 'roll' ? 'roll'
        : 'check'
      const row = { label, kind }
      if (typeof item.lineId === 'string' && /^[a-zA-Z0-9_-]+$/.test(item.lineId)) row.lineId = item.lineId
      // 同名的单次任务要各自保留本次填写的内容。
      if (kind === 'oneshot') row.lineId ??= String(index)
      // 倒计时行：基准值 + 基准日期，显示时按天数差自动递减
      if (kind === 'countdown') {
        // baseDate 是「这个数字是哪天填的」。没有它就没法递减，退化成文本行。
        const baseDate = typeof item.baseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.baseDate) ? item.baseDate : ''
        if (!baseDate) {
          row.kind = 'text'
        } else {
          row.baseDate = baseDate
          // base 允许为 null：新建后还没填过数字，框里就是空的
          const base = Number(item.base)
          row.base = item.base == null || item.base === '' || !Number.isFinite(base) ? null : base
        }
      }
      // 日报里填的运行时状态（勾选 / 文本值）一并保留，避免改布局时被清掉
      if (item.done !== undefined) row.done = item.done !== false
      if (item.value !== undefined) row.value = String(item.value)
      // 条目也可以「隐藏」：配置留着，只是日报里不显示
      if (item.visible === false) row.visible = false
      return row
    })
    .filter(Boolean)
}

/** 内置卡片（缺省布局就是它们在数组里的顺序） */
export const BUILTIN_CARDS = [
  { id: 'daily', kind: 'daily', width: 'half', titleKey: 'cardDaily' },
  { id: 'weekly', kind: 'weekly', width: 'half', titleKey: 'cardWeekly' },
  { id: 'resources', kind: 'resources', width: 'full', titleKey: 'cardResources' },
  { id: 'plan', kind: 'plan', width: 'full', titleKey: 'cardPlan' },
  { id: 'note', kind: 'note', width: 'full', titleKey: 'cardNote' },
  { id: 'shots', kind: 'shots', width: 'full', titleKey: 'cardShots' },
]

const BUILTIN_BY_ID = new Map(BUILTIN_CARDS.map(c => [c.id, c]))

let seq = 0
/** 新自定义卡片的 id（时间 + 序号，够用且不必查重） */
export function newCardId() {
  seq += 1
  return `c${Date.now().toString(36)}${seq.toString(36)}`
}

function str(v) {
  return v == null ? '' : String(v)
}

function widthOf(value, fallback) {
  return CARD_WIDTHS.includes(value) ? value : fallback
}

function lineList(v) {
  // 旧版按卡片 id 和原始行号保存数值。首次读取就固定这个行号，后续移动不改存储键。
  const rows = normalizeRows(v, { allowEmpty: true })
  const used = new Set()
  return rows.map((row, index) => {
    let lineId = row.lineId ?? String(index)
    if (used.has(lineId)) lineId = newCardId()
    used.add(lineId)
    return { done: true, ...row, lineId }
  })
}

export function customKey(card, index) {
  return '__custom:' + card.id + '#' + (card.lines[index]?.lineId ?? index)
}

export function newCustomLine() {
  return { lineId: newCardId(), label: '', kind: 'text', done: true }
}

/** 规范化单张卡片；非法输入返回 null */
export function normalizeCard(raw) {
  if (!raw || typeof raw !== 'object') return null
  const id = str(raw.id).trim()
  if (!id) return null
  const builtin = BUILTIN_BY_ID.get(id)
  if (builtin) {
    return {
      id,
      kind: builtin.kind,
      titleKey: builtin.titleKey,
      width: widthOf(raw.width, builtin.width),
      visible: raw.visible !== false,
    }
  }
  return {
    id,
    kind: 'custom',
    title: str(raw.title) || '自定义卡片',
    width: widthOf(raw.width, 'half'),
    visible: raw.visible !== false,
    lines: lineList(raw.lines),
  }
}

/**
 * 规范化整份布局。
 * 用户清单为准；清单里缺的内置卡补在末尾（隐藏用 visible 表达，不会因为老草稿丢卡）。
 */
export function normalizeReportLayout(raw) {
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.cards) ? raw.cards : [])
  const out = []
  const seen = new Set()
  for (const item of list) {
    const card = normalizeCard(item)
    if (!card || seen.has(card.id)) continue
    seen.add(card.id)
    out.push(card)
  }
  for (const b of BUILTIN_CARDS) {
    if (!seen.has(b.id)) out.push(normalizeCard({ id: b.id }))
  }
  return out
}

/** 渲染用：只保留可见卡片（数组顺序就是显示顺序） */
export function visibleCards(layout) {
  return normalizeReportLayout(layout).filter(c => c.visible !== false)
}

/** 新增一张自定义卡片（附在末尾，默认半宽、三行空条目；行默认「文本」型） */
export function appendCustomCard(layout, title = '自定义卡片') {
  return [...normalizeReportLayout(layout), {
    id: newCardId(),
    kind: 'custom',
    title: str(title) || '自定义卡片',
    width: 'half',
    visible: true,
    lines: Array.from({ length: 3 }, newCustomLine),
  }]
}

/** 目标为移动后的下标。原样移动整项，保留编辑中的空行、隐藏状态和运行时标识。 */
export function moveReportItem(list, from, to) {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from === to ||
      from < 0 || to < 0 || from >= list.length || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function moveCard(layout, id, delta) {
  const list = normalizeReportLayout(layout)
  const from = list.findIndex(c => c.id === id)
  return moveReportItem(list, from, from + delta)
}

/** 删除一张卡片（内置卡不允许删除，只能隐藏） */
export function removeCard(layout, id) {
  if (BUILTIN_BY_ID.has(id)) return normalizeReportLayout(layout)
  return normalizeReportLayout(layout).filter(c => c.id !== id)
}

/** 改某张卡片的一个字段（内置卡只接受 width / visible） */
export function patchCard(layout, id, patch) {
  return normalizeReportLayout(layout).map(card => {
    if (card.id !== id) return card
    const merged = { ...card, ...patch, id: card.id, kind: card.kind }
    if (card.kind !== 'custom') {
      delete merged.title
      delete merged.lines
      merged.titleKey = card.titleKey
    }
    return normalizeCard(merged)
  })
}
