/**
 * 每日汇报 · 画布背景图（图片底图 + 分割线）
 *
 * ── 它解决什么 ──
 * 主题（report-themes.js）管内容样式，背景（report-backgrounds.js）管整页底纹，
 * 两者都是 CSS 渐变。这里补第三层：把画布横切成若干**区域**，每个区域从导入的
 * 图片里各自框选一块当底图，区域边缘画分割线。素材是图片，所以**不做外观包的
 * 导入导出**（那套 JSON 皮肤包只带 CSS，带不动图片）。
 * 它与「画布背景」互斥：开着背景图就不套用背景选择（由组件侧决定）。
 *
 * ── 两层数据 ──
 *   · 图库 `tr-report-zone-images`  —— 全局一份，压缩后的 dataURL + 像素尺寸
 *   · 分区 `tr-report-zones`        —— 按游戏各一份 `{ on, zones }`
 * 分开的理由：一套分区方案换游戏还想用，图不必重导；但分区本身跟着外观走，
 * 和主题 / 背景一样是「每个游戏各记各的」。
 *
 * ── 为什么压缩 ──
 * localStorage 常规配额 5MB，一张手机原图就 3~8MB。统一把长边缩到 1600px、
 * 编成 WebP（质量 0.82），通常 120~400KB。
 *
 * ── 取景换算（cropToBackground）──
 * 取景框在**图片坐标系**里用百分比描述（x / y / w / h，0~100）。
 * 要让这块铺满区域，等价于：
 *   background-size      = 100 / w * 100%   （把框放大到区域尺寸）
 *   background-position  = x / (100 - w) * 100%   （把框的左上角推到区域左上角）
 * 这是 CSS 百分比定位的标准推导，纯算术，不依赖任何浏览器 API。
 *
 * ── 不变形（cropAspect / normalizeCrop 的 ratio）──
 * 框的像素宽高比 = (w/100*图片宽) : (h/100*图片高)。
 * 它必须等于区域的像素宽高比，否则图片会被压扁 / 拉长。
 * 所以 crop 只自由存 w，h 由「区域比例 ÷ 图片比例」派生（normalizeCrop 的 ratio），
 * 取景框永远是等比的 —— 拖框、拉滑块都不会把内容拉变形。
 */

import { KEYS, readJSON, writeJSON } from './storage.js'

const IMAGES_KEY = KEYS.REPORT_ZONE_IMAGES
const ZONES_KEY = KEYS.REPORT_ZONES
const NO_GAME = '__none'

export const MAX_ZONE_IMAGES = 6
export const MAX_ZONES = 6
/** 单张图（dataURL 字符数）上限 —— 1600px WebP 一般 120~400KB，这里留足余量 */
export const MAX_IMAGE_CHARS = 700 * 1024
/** 图库总量上限 —— 给项目 / 日报数据留出一半以上的配额 */
export const MAX_IMAGE_TOTAL_CHARS = 2.4 * 1024 * 1024
export const ZONE_IMAGE_MAX_SIDE = 1600
export const ZONE_IMAGE_QUALITY = 0.82
/** 取景框最小边（图片百分比）；比这更小的框在画布上只剩一条线 */
export const CROP_MIN_PERCENT = 2

export const DIVIDER_SIDES = ['none', 'left', 'right', 'top', 'bottom']

const num = (v, fallback = 0) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}
const clamp = (v, min, max) => (v < min ? min : v > max ? max : v)
const str = (v, max = 40) => (v == null ? '' : String(v).slice(0, max))
const round = (v, digits = 4) => {
  const p = 10 ** digits
  return Math.round(v * p) / p
}
const isDataUrl = v => typeof v === 'string' && v.startsWith('data:image/')

/* ══════════════════════════════════════════════════════════════════
   一、图库
   ══════════════════════════════════════════════════════════════════ */

function normalizeImage(raw, i) {
  if (!raw || typeof raw !== 'object') return null
  if (!isDataUrl(raw.dataUrl) || raw.dataUrl.length > MAX_IMAGE_CHARS) return null
  const id = str(raw.id, 40) || 'img' + (i + 1)
  // 原始像素尺寸：取景框要按「图片比例 × 区域比例」自动约束，否则铺进区域会拉伸
  const w = Math.max(0, Math.round(num(raw.w, 0)))
  const h = Math.max(0, Math.round(num(raw.h, 0)))
  return { id, name: str(raw.name, 40) || '图片 ' + (i + 1), dataUrl: raw.dataUrl, w, h }
}

export function readZoneImages() {
  const raw = readJSON(IMAGES_KEY, null)
  const list = Array.isArray(raw) ? raw : []
  const out = []
  for (let i = 0; i < list.length && out.length < MAX_ZONE_IMAGES; i++) {
    const item = normalizeImage(list[i], i)
    if (item) out.push(item)
  }
  return out
}

export function writeZoneImages(list) {
  const next = (Array.isArray(list) ? list : []).slice(0, MAX_ZONE_IMAGES)
  try { writeJSON(IMAGES_KEY, next) } catch { /* 配额满：保留内存态，下次再试 */ }
  return next
}

/** 图库总占用（字符数，用来在面板上提示） */
export function zoneImagesChars(list) {
  return (Array.isArray(list) ? list : []).reduce((s, i) => s + (i && i.dataUrl ? i.dataUrl.length : 0), 0)
}

export function nextImageId(list) {
  const used = new Set((Array.isArray(list) ? list : []).map(i => i && i.id))
  for (let n = 1; n <= MAX_ZONE_IMAGES + 10; n++) {
    const id = 'img' + n
    if (!used.has(id)) return id
  }
  return 'img' + Date.now()
}

/** 追加一张图；返回 { ok, list, id, reason }。w / h 是压缩后的像素尺寸 */
export function addZoneImage(list, { name, dataUrl, w = 0, h = 0 } = {}, { persist = true } = {}) {
  const own = Array.isArray(list) ? list.slice() : []
  if (!isDataUrl(dataUrl)) return { ok: false, list: own, reason: '这张图读不出来（格式不支持或已损坏）' }
  if (own.length >= MAX_ZONE_IMAGES) return { ok: false, list: own, reason: `最多存 ${MAX_ZONE_IMAGES} 张图，先删掉一张` }
  if (dataUrl.length > MAX_IMAGE_CHARS) return { ok: false, list: own, reason: '压缩后仍然太大，换一张小一点的图' }
  if (zoneImagesChars(own) + dataUrl.length > MAX_IMAGE_TOTAL_CHARS) {
    return { ok: false, list: own, reason: '本地存储放不下了，先删掉一两张旧图' }
  }
  const id = nextImageId(own)
  const next = own.concat({
    id,
    name: str(name, 40) || '图片',
    dataUrl,
    w: Math.max(0, Math.round(num(w, 0))),
    h: Math.max(0, Math.round(num(h, 0))),
  })
  // 批量导入时先不写盘（每写一次都要把整库序列化一遍），最后统一写
  return { ok: true, list: persist ? writeZoneImages(next) : next, id }
}

/**
 * 删图时把各游戏分区里对它的引用一起清掉。
 * 不清的话，别的游戏那一栏会停在「图片已删除」——看着像坏了。
 */
export function purgeZoneImageRefs(imageId) {
  if (!imageId) return
  const map = readJSON(ZONES_KEY, null)
  if (!map || typeof map !== 'object') return
  let changed = false
  const next = {}
  for (const [gameId, raw] of Object.entries(map)) {
    const state = normalizeZonesState(raw)
    const zones = state.zones.map(z => {
      if (z.imageId !== imageId) return z
      changed = true
      return { ...z, imageId: '' }
    })
    next[gameId] = { ...state, zones }
  }
  if (!changed) return
  try { writeJSON(ZONES_KEY, next) } catch { /* 忽略 */ }
}

export function removeZoneImage(list, id) {
  const next = (Array.isArray(list) ? list : []).filter(i => i && i.id !== id)
  return writeZoneImages(next)
}

/**
 * 把用户选的文件压成 dataURL（长边 1600px、WebP），并带上压缩后的像素尺寸。
 * 浏览器专属（要 canvas）。失败返回 `{ dataUrl: '', w: 0, h: 0 }`。
 */
export function fileToZoneImage(file, { maxSide = ZONE_IMAGE_MAX_SIDE, quality = ZONE_IMAGE_QUALITY } = {}) {
  const fail = { dataUrl: '', w: 0, h: 0 }
  return new Promise(resolve => {
    let url = ''
    try {
      url = URL.createObjectURL(file)
    } catch {
      resolve(fail)
      return
    }
    const cleanup = () => { try { URL.revokeObjectURL(url) } catch { /* ignore */ } }
    const img = new Image()
    img.onload = () => {
      try {
        const srcW = img.width || maxSide
        const srcH = img.height || maxSide
        const scale = Math.min(1, maxSide / Math.max(srcW, srcH))
        const w = Math.max(1, Math.round(srcW * scale))
        const h = Math.max(1, Math.round(srcH * scale))
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) { cleanup(); resolve(fail); return }
        ctx.drawImage(img, 0, 0, w, h)
        let out = canvas.toDataURL('image/webp', quality)
        // 个别环境不支持 WebP 编码时会回成 png，退一步用 JPEG（更小，够用）
        if (!/^data:image\/webp/.test(out)) out = canvas.toDataURL('image/jpeg', quality)
        cleanup()
        resolve(isDataUrl(out) ? { dataUrl: out, w, h } : fail)
      } catch {
        cleanup()
        resolve(fail)
      }
    }
    img.onerror = () => { cleanup(); resolve(fail) }
    img.src = url
  })
}

/* ══════════════════════════════════════════════════════════════════
   二、取景与区域
   ══════════════════════════════════════════════════════════════════ */

/**
 * 区域里图片该有的「取景框宽高比」（cw / ch，都是图片百分比）。
 *
 *   区域像素宽高比  regRatio = 画布宽高比 × (zone.w / zone.h)
 *   取景框像素宽高比       = (cw·图片宽) / (ch·图片高)
 *   两者相等 → cw / ch = regRatio × 图片高 / 图片宽
 *
 * 只要按这个比例派生 ch，图片铺进区域就一定是等比缩放，不会拉变形。
 * 画布宽高比由组件测出来传进来（不同宽度下画布长宽不同）。
 */
export function cropAspect(zone, image, canvasRatio = 1) {
  const zw = zone && zone.w > 0 ? zone.w : 100
  const zh = zone && zone.h > 0 ? zone.h : 100
  const canvas = canvasRatio > 0 && Number.isFinite(canvasRatio) ? canvasRatio : 1
  const regRatio = canvas * (zw / zh)
  const iw = image && image.w > 0 ? image.w : 1
  const ih = image && image.h > 0 ? image.h : 1
  const ratio = (regRatio * ih) / iw
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1
}

/** 给定取景框宽高比，返回可用的宽度范围（百分比），保证另一条边落在 2~100 */
export function cropWidthRange(ratio) {
  const k = ratio > 0 && Number.isFinite(ratio) ? ratio : 1
  const max = Math.min(100, 100 * k)
  const min = Math.min(max, Math.max(CROP_MIN_PERCENT, CROP_MIN_PERCENT * k))
  return { min: round(min), max: round(max) }
}

/**
 * 规范化取景框。传了 ratio 就锁定比例（h 由 w 派生，忽略 raw.h）；
 * 不传时保留旧行为（w / h 各自独立）。
 */
export function normalizeCrop(raw, ratio = 0) {
  const src = raw && typeof raw === 'object' ? raw : {}
  let w = clamp(num(src.w, 100), CROP_MIN_PERCENT, 100)
  let h
  const k = num(ratio, 0)
  if (k > 0) {
    const range = cropWidthRange(k)
    w = clamp(w, range.min, range.max)
    h = w / k
  } else {
    h = clamp(num(src.h, 100), CROP_MIN_PERCENT, 100)
  }
  w = round(clamp(w, CROP_MIN_PERCENT, 100))
  h = round(clamp(h, CROP_MIN_PERCENT, 100))
  return {
    x: round(clamp(num(src.x, 0), 0, 100 - w)),
    y: round(clamp(num(src.y, 0), 0, 100 - h)),
    w,
    h,
  }
}

export function makeZone({ x = 0, y = 0, w = 100, h = 100, imageId = '' } = {}) {
  return {
    id: 'z' + Math.random().toString(36).slice(2, 8),
    x: round(clamp(num(x, 0), 0, 100)),
    y: round(clamp(num(y, 0), 0, 100)),
    w: round(clamp(num(w, 100), 5, 100)),
    h: round(clamp(num(h, 100), 5, 100)),
    imageId: str(imageId, 40),
    crop: { x: 0, y: 0, w: 100, h: 100 },
    dim: 0,
    divider: { side: 'right', width: 3, color: '' },
  }
}

export function normalizeZone(raw, i = 0) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const w = clamp(num(src.w, 100), 5, 100)
  const h = clamp(num(src.h, 100), 5, 100)
  const div = src.divider && typeof src.divider === 'object' ? src.divider : {}
  const side = DIVIDER_SIDES.includes(div.side) ? div.side : 'right'
  const color = typeof div.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(div.color) ? div.color : ''
  return {
    id: str(src.id, 40) || 'z' + (i + 1),
    x: round(clamp(num(src.x, 0), 0, 100 - w)),
    y: round(clamp(num(src.y, 0), 0, 100 - h)),
    w: round(w),
    h: round(h),
    imageId: str(src.imageId, 40),
    crop: normalizeCrop(src.crop),
    dim: round(clamp(num(src.dim, 0), 0, 80)),
    divider: { side, width: round(clamp(num(div.width, 3), 1, 12)), color },
  }
}

/** n 栏等分（保留每栏自己的图片 / 取景 / 分割线，只重排位置与宽度） */
export function evenZones(zones) {
  const list = Array.isArray(zones) ? zones : []
  const n = list.length
  if (!n) return []
  const slot = 100 / n
  return list.map((z, i) => ({
    ...z,
    x: round(i * slot),
    w: round(i === n - 1 ? 100 - i * slot : slot),
  }))
}

export function normalizeZonesState(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const zones = (Array.isArray(src.zones) ? src.zones : [])
    .slice(0, MAX_ZONES)
    .map((z, i) => normalizeZone(z, i))
  return { on: src.on === true, zones }
}

export function readZones(gameId) {
  const map = readJSON(ZONES_KEY, null)
  if (!map || typeof map !== 'object') return normalizeZonesState(null)
  return normalizeZonesState(map[gameId || NO_GAME])
}

export function writeZones(gameId, state) {
  const map = readJSON(ZONES_KEY, null)
  const next = map && typeof map === 'object' ? { ...map } : {}
  const clean = normalizeZonesState(state)
  if (!clean.zones.length && !clean.on) delete next[gameId || NO_GAME]
  else next[gameId || NO_GAME] = clean
  try { writeJSON(ZONES_KEY, next) } catch { /* 忽略：面板上还有内存态 */ }
  return clean
}

/* ══════════════════════════════════════════════════════════════════
   三、换算成 CSS
   ══════════════════════════════════════════════════════════════════ */

/**
 * 取景框 → background-size / background-position。
 * 推导见文件头注释。w / h 取 100 时位置没有可移动空间，直接用 0%。
 */
export function cropToBackground(crop) {
  const c = normalizeCrop(crop)
  const sizeX = round(10000 / c.w)
  const sizeY = round(10000 / c.h)
  const posX = c.w >= 100 ? 0 : round((c.x / (100 - c.w)) * 100)
  const posY = c.h >= 100 ? 0 : round((c.y / (100 - c.h)) * 100)
  return {
    backgroundSize: `${sizeX}% ${sizeY}%`,
    backgroundPosition: `${posX}% ${posY}%`,
  }
}

/** 一个区域的定位 + 底图样式（区域相对画布的百分比，不改任何盒模型） */
export function zoneBackgroundStyle(zone, image) {
  const style = {
    left: (zone ? zone.x : 0) + '%',
    top: (zone ? zone.y : 0) + '%',
    width: (zone ? zone.w : 100) + '%',
    height: (zone ? zone.h : 100) + '%',
  }
  if (zone && image && isDataUrl(image.dataUrl)) {
    const bg = cropToBackground(zone.crop)
    style.backgroundImage = `url("${image.dataUrl}")`
    style.backgroundSize = bg.backgroundSize
    style.backgroundPosition = bg.backgroundPosition
    style.backgroundRepeat = 'no-repeat'
  }
  return style
}

/** 分割线样式（位置由 side 决定；竖线给宽度，横线给高度） */
export function dividerStyle(zone, side) {
  const div = (zone && zone.divider) || {}
  const size = clamp(num(div.width, 3), 1, 12) + 'px'
  const horizontal = side === 'top' || side === 'bottom'
  const style = {
    // 空色 = 跟随当前内容主题的主色（见 ReportSheet 的 CSS 变量）
    background: div.color || 'var(--rt-accent)',
  }
  if (horizontal) style.height = size
  else style.width = size
  return style
}

export function dividerSide(zone) {
  const side = zone && zone.divider ? zone.divider.side : 'none'
  return DIVIDER_SIDES.includes(side) ? side : 'none'
}
