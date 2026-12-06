// ═══════════════════════════════════════════════════════════════════
// 话术速查
//
// 形态只有两个框：
//   · 模板 —— 用户自己写，用 {变量} 控制内容与顺序
//   · 预览 —— 模板填上变量后的成品，只读，一键复制
//
// 价目不用另做一套：价格一览已经做得很完善，这里把它的价目段当成
// 一个变量 {price_list}（当前游戏）/ {price_list_all}（全部游戏）交给模板去摆。
//
// 存储：tr-script-template（模板）、tr-script-link（信誉链接）、
//       tr-script-contact（QQ / 微信）
// ═══════════════════════════════════════════════════════════════════

import { KEYS, readJSON, writeJSON } from './storage.js'

export const MAX_TEMPLATE = 20000

/** 模板里能用的变量（页面上会列出来，点一下插进模板） */
export const SCRIPT_VARS = [
  { key: 'service', label: '项目名', sample: '丰碑留名·刻影' },
  { key: 'price', label: '价格', sample: '60' },
  { key: 'unit', label: '计价单位', sample: '月' },
  { key: 'note', label: '项目备注', sample: '日常托管' },
  { key: 'game', label: '当前游戏', sample: '终末地' },
  { key: 'games', label: '可接游戏（全部）', sample: '明日方舟 | 终末地' },
  { key: 'price_list', label: '价目段 · 当前游戏', sample: '【终末地】 ◆ 托管 · 普托 60/月 …' },
  { key: 'price_list_all', label: '价目段 · 全部游戏', sample: '【终末地】… 【明日方舟】…' },
  { key: 'sign', label: '个人署名', sample: '秋の露' },
  { key: 'link', label: '信誉链接', sample: 'http://t.cn/xxxx' },
  { key: 'qq', label: 'QQ', sample: '123456' },
  { key: 'wechat', label: '微信', sample: 'your_wechat' },
]

/**
 * 项目按钮上的文字：项目名 + 价格 + r（如「丰碑留名·刻影60r」）。
 * 价格没填就只出项目名。
 */
export function projectSnippet(service) {
  const s = service || {}
  const name = String(s.name == null ? '' : s.name).slice(0, 40).trim()
  if (!name) return ''
  const price = s.price == null || s.price === '' ? '' : String(s.price)
  return price ? name + price + 'r' : name
}

/**
 * 价目段：与「价格一览 → 复制文案」完全一致的格式（那边已经够完善，这里不另造）。
 *   【终末地】
 *
 *   ◆ 托管
 *   · 普托 60/月（理智清理+基建收菜）
 *
 * 停用（数据管理里 enabled === false）的项目不进文案：
 * 按钮区照旧列出来只是为了能点选，对外的价目里不该出现。
 * 隐藏（hidden === true）的分类 / 项目与价格一览同一套做法：这里也一律跳过。
 */
export function buildPriceBlock(gameName, categories) {
  const cats = Array.isArray(categories) ? categories : []
  const blocks = []
  for (const c of cats) {
    if (!c || c.hidden) continue
    const items = (c.items || []).filter(it =>
      it && String(it.name || '').trim() && it.enabled !== false && !it.hidden)
    if (!items.length) continue
    const body = ['◆ ' + (c.name || '未分类')]
    for (const it of items) {
      const price = it.price === '' || it.price == null ? '面议' : String(it.price)
      const range = it.priceMax ? '~' + it.priceMax : ''
      const unit = it.unit ? '/' + it.unit : ''
      const note = it.note ? '（' + it.note + '）' : ''
      body.push('· ' + it.name + ' ' + price + range + unit + note)
    }
    blocks.push(body.join('\n'))
  }
  if (!blocks.length) return ''
  return ['【' + (gameName || '价目表') + '】', '', blocks.join('\n\n')].join('\n').trim()
}

/**
 * 变量替换。ctx 里没有的键原样保留（{xxx} 不动），
 * 免得手滑写错一个变量就把整段清空。
 */
export function fillScript(text, ctx) {
  return String(text == null ? '' : text).replace(/\{(\w+)\}/g, (whole, key) => {
    const v = ctx && ctx[key]
    return v == null || v === '' ? whole : String(v)
  })
}

/** 拼出变量取值 */
export function scriptContext({
  gameName = '', service = null, sign = '', link = '',
  games = '', qq = '', wechat = '', priceList = '', priceListAll = '',
} = {}) {
  const s = service || {}
  return {
    game: gameName,
    service: s.name || '',
    price: s.price == null || s.price === '' ? '' : String(s.price),
    unit: s.unit || '',
    note: s.note || '',
    games,
    sign,
    link,
    qq,
    wechat,
    price_list: priceList,
    price_list_all: priceListAll,
  }
}

/* ── 快捷按钮：用户自定义的文本片段，点一下插进模板（保留 {} 变量） ── */
const MAX_BUTTONS = 60
const MAX_BUTTON_BODY = 4000

export function normalizeButton(raw) {
  if (!raw || typeof raw !== 'object') return null
  const title = String(raw.title == null ? '' : raw.title).slice(0, 40).trim()
  const body = String(raw.body == null ? '' : raw.body).slice(0, MAX_BUTTON_BODY)
  if (!title && !body.trim()) return null
  return {
    id: String(raw.id == null ? '' : raw.id).slice(0, 40).trim()
      || 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
    title: title || '未命名按钮',
    body,
  }
}

export function readButtons() {
  try {
    const raw = readJSON(KEYS.SCRIPT_BUTTONS, [])
    if (!Array.isArray(raw)) return []
    return raw.map(normalizeButton).filter(Boolean).slice(0, MAX_BUTTONS)
  } catch { return [] }
}

export function writeButtons(list) {
  const next = (Array.isArray(list) ? list : [])
    .map(normalizeButton)
    .filter(Boolean)
    .slice(0, MAX_BUTTONS)
  try { writeJSON(KEYS.SCRIPT_BUTTONS, next) } catch { /* 同上 */ }
  return next
}

/* ── 持久化 ── */
export function readTemplate() {
  try { return String(readJSON(KEYS.SCRIPT_TEMPLATE, '') || '') } catch { return '' }
}
export function writeTemplate(text) {
  const v = String(text == null ? '' : text).slice(0, MAX_TEMPLATE)
  try { writeJSON(KEYS.SCRIPT_TEMPLATE, v) } catch { /* 存储失败不影响当前会话 */ }
  return v
}

export function readScriptLink() {
  try { return String(readJSON(KEYS.SCRIPT_LINK, '') || '') } catch { return '' }
}
export function writeScriptLink(link) {
  const v = String(link == null ? '' : link)
  try { writeJSON(KEYS.SCRIPT_LINK, v) } catch { /* 同上 */ }
  return v
}

export function readContact() {
  try {
    const raw = readJSON(KEYS.SCRIPT_CONTACT, {})
    const o = raw && typeof raw === 'object' ? raw : {}
    return { qq: String(o.qq || ''), wechat: String(o.wechat || '') }
  } catch { return { qq: '', wechat: '' } }
}
export function writeContact(next) {
  const o = next && typeof next === 'object' ? next : {}
  const val = { qq: String(o.qq || ''), wechat: String(o.wechat || '') }
  try { writeJSON(KEYS.SCRIPT_CONTACT, val) } catch { /* 同上 */ }
  return val
}
