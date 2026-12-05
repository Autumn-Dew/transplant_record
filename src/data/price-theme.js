// ═══════════════════════════════════════════════════════════════════
// 价格一览的画布外观（原版 / 终末地风格 / 导入的皮肤）
//
// 与「每日汇报主题」「应用主题」三方各自独立：
//   * 只写 `tr-price-theme` 这一个键，绝不碰业务数据 `tr-prices`；
//   * 未知值一律回落到 `classic`（原版），不存在「无外观」状态；
//   * `skin-<id>` 是导入的皮肤（见 data/price-skins.js），原样保留不归一化。
// ═══════════════════════════════════════════════════════════════════

import { KEYS, readJSON, writeJSON } from './storage.js'

/** 内置外观（固定，不可删除） */
export const PRICE_THEMES = ['classic', 'endfield']
export const PRICE_THEME_LABEL = { classic: '原版', endfield: '终末地风格' }

export function normalizePriceTheme(v) {
  const raw = String(v == null ? '' : v).replace(/^"|"$/g, '').trim()
  // 导入的皮肤不在内置白名单里，但必须原样保留，否则切一下就冲回原版
  if (raw.startsWith('skin-')) return raw
  return PRICE_THEMES.includes(raw) ? raw : 'classic'
}

/**
 * 这套外观用哪套骨架：内置按 id，导入的皮肤取它自带的 base。
 * 骨架决定模板结构（表格 / 卡片），皮肤只管配色 —— 结构不跟着 CSS 走，导出才稳。
 */
export function priceThemeBase(id, skins = []) {
  const key = normalizePriceTheme(id)
  if (key.startsWith('skin-')) {
    const own = (Array.isArray(skins) ? skins : []).find(k => k && 'skin-' + k.id === key)
    return own && own.base === 'endfield' ? 'endfield' : 'classic'
  }
  return key === 'endfield' ? 'endfield' : 'classic'
}

/** 读取当前外观（缺省 / 非法值 → classic） */
export function readPriceTheme() {
  return normalizePriceTheme(readJSON(KEYS.PRICE_THEME, null))
}

/** 写入外观并返回规范化后的值（存储失败不影响当前会话） */
export function writePriceTheme(id) {
  const next = normalizePriceTheme(id)
  writeJSON(KEYS.PRICE_THEME, next)
  return next
}
