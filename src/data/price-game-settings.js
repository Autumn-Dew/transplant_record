import { readJSON, writeJSON } from './storage.js'

// 旧版的单个字符串作为默认值保留。空键不可能是有效游戏 ID。
export function priceSettings(key) {
  const raw = readJSON(key, null)
  if (typeof raw === 'string') return { '': raw }
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
}

export function readPriceSetting(key, gameId = '') {
  const map = priceSettings(key)
  return Object.hasOwn(map, gameId) ? map[gameId] : map['']
}

export function writePriceSetting(key, value, gameId = '') {
  return writeJSON(key, { ...priceSettings(key), [gameId]: value })
}
