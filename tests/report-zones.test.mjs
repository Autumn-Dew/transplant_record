import { test } from 'node:test'
import assert from 'node:assert/strict'

globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}

const {
  MAX_ZONES,
  MAX_ZONE_IMAGES,
  normalizeCrop,
  cropToBackground,
  cropAspect,
  cropWidthRange,
  zoneBackgroundStyle,
  dividerStyle,
  dividerSide,
  makeZone,
  evenZones,
  normalizeZone,
  normalizeZonesState,
  readZones,
  writeZones,
  readZoneImages,
  addZoneImage,
  removeZoneImage,
  zoneImagesChars,
} = await import('../src/data/report-zones.js')

const DATA_URL = 'data:image/webp;base64,AAAA'
const CROP = (x, y, w, h) => ({ x, y, w, h })

test('cropToBackground：整张图 → size 100% / 位置 0%', () => {
  const bg = cropToBackground(CROP(0, 0, 100, 100))
  assert.equal(bg.backgroundSize, '100% 100%')
  assert.equal(bg.backgroundPosition, '0% 0%')
})

test('cropToBackground：左上角半块 → 放大两倍、贴左上', () => {
  const bg = cropToBackground(CROP(0, 0, 50, 50))
  assert.equal(bg.backgroundSize, '200% 200%')
  assert.equal(bg.backgroundPosition, '0% 0%')
})

test('cropToBackground：居中半块 → 位置 50%', () => {
  const bg = cropToBackground(CROP(25, 25, 50, 50))
  assert.equal(bg.backgroundSize, '200% 200%')
  assert.equal(bg.backgroundPosition, '50% 50%')
})

test('cropToBackground：右侧四分之一 → 位置推到 100%', () => {
  const bg = cropToBackground(CROP(75, 0, 25, 100))
  assert.equal(bg.backgroundSize, '400% 100%')
  assert.equal(bg.backgroundPosition, '100% 0%')
})

test('cropToBackground：宽高各不相同时两个轴独立换算', () => {
  const bg = cropToBackground(CROP(10, 60, 40, 20))
  assert.equal(bg.backgroundSize, '250% 500%')
  // 10 / (100 - 40) * 100 = 16.6667；60 / (100 - 20) * 100 = 75
  assert.equal(bg.backgroundPosition, '16.6667% 75%')
})

test('normalizeCrop：越界一律夹回图片内，且不低于最小取景', () => {
  const c = normalizeCrop(CROP(-20, 90, 500, 2))
  assert.ok(c.x >= 0)
  assert.ok(c.y + c.h <= 100)
  assert.ok(c.w <= 100)
  assert.ok(c.h >= 2)
})

test('zoneBackgroundStyle：区域定位是百分比，未选图时不带底图', () => {
  const z = normalizeZone({ x: 10, y: 5, w: 40, h: 60 })
  const style = zoneBackgroundStyle(z, null)
  assert.equal(style.left, '10%')
  assert.equal(style.top, '5%')
  assert.equal(style.width, '40%')
  assert.equal(style.height, '60%')
  assert.equal(style.backgroundImage, undefined)
})

test('zoneBackgroundStyle：选了图才有 background-* 三件套', () => {
  const z = normalizeZone({ x: 0, y: 0, w: 50, h: 100, imageId: 'img1', crop: CROP(25, 0, 50, 100) })
  const style = zoneBackgroundStyle(z, { id: 'img1', dataUrl: DATA_URL })
  assert.equal(style.backgroundImage, `url("${DATA_URL}")`)
  assert.equal(style.backgroundSize, '200% 100%')
  assert.equal(style.backgroundPosition, '50% 0%')
  assert.equal(style.backgroundRepeat, 'no-repeat')
})

test('dividerStyle：空色跟随主题变量，竖线给宽度、横线给高度', () => {
  assert.equal(dividerStyle(normalizeZone({ divider: { color: '' } })).background, 'var(--rt-accent)')
  assert.equal(dividerStyle(normalizeZone({ divider: { color: '#ff0000' } })).background, '#ff0000')
  assert.equal(dividerStyle(normalizeZone({ divider: { width: 99 } })).width, '12px')
  assert.equal(dividerStyle(normalizeZone({ divider: { width: 0 } })).width, '1px')
  const top = dividerStyle(normalizeZone({ divider: { width: 4, side: 'top' } }), 'top')
  assert.equal(top.height, '4px')
  assert.equal(top.width, undefined)
})

test('dividerSide：不认识的值退回 none', () => {
  assert.equal(dividerSide(normalizeZone({ divider: { side: 'left' } })), 'left')
  assert.equal(dividerSide({ divider: { side: 'diagonal' } }), 'none')
  assert.equal(dividerSide(null), 'none')
})

test('evenZones：等分后首尾相接、总和 100，且保留各自设置', () => {
  const zones = [
    normalizeZone({ id: 'a', imageId: 'img1' }),
    normalizeZone({ id: 'b' }),
    normalizeZone({ id: 'c' }),
  ]
  const even = evenZones(zones)
  assert.equal(even[0].x, 0)
  assert.equal(even[0].w, 33.3333)
  assert.equal(even[2].x, 66.6667)
  assert.equal(even[2].x + even[2].w, 100)
  assert.equal(even[0].imageId, 'img1')
})

test('makeZone：默认整幅、右侧分割线、整张取景', () => {
  const z = makeZone()
  assert.equal(z.x, 0)
  assert.equal(z.w, 100)
  assert.equal(z.divider.side, 'right')
  assert.deepEqual(z.crop, { x: 0, y: 0, w: 100, h: 100 })
})

test('normalizeZonesState：区域数量封顶，on 只认真正的 true', () => {
  const many = Array.from({ length: MAX_ZONES + 4 }, () => ({}))
  assert.equal(normalizeZonesState({ on: 'yes', zones: many }).zones.length, MAX_ZONES)
  assert.equal(normalizeZonesState({ on: 'yes', zones: many }).on, false)
  assert.equal(normalizeZonesState(null).zones.length, 0)
})

test('分区按游戏隔离：互不覆盖', () => {
  localStorage.clear()
  writeZones('game-a', { on: true, zones: [makeZone({ w: 50 })] })
  writeZones('game-b', { on: false, zones: [] })
  const a = readZones('game-a')
  assert.equal(a.on, true)
  assert.equal(a.zones.length, 1)
  const b = readZones('game-b')
  assert.equal(b.on, false)
  assert.equal(b.zones.length, 0)
  // 没写过的游戏读到空方案，不会串到别的游戏
  assert.equal(readZones('game-c').zones.length, 0)
})

test('图库：写入读回、超量拒绝、删除后引用方自己处理', () => {
  localStorage.clear()
  let list = readZoneImages()
  assert.equal(list.length, 0)

  const added = addZoneImage(list, { name: '夜景', dataUrl: DATA_URL })
  assert.equal(added.ok, true)
  list = added.list
  assert.equal(list.length, 1)
  assert.equal(readZoneImages()[0].name, '夜景')
  assert.equal(zoneImagesChars(list), DATA_URL.length)

  // 满额后拒绝
  for (let i = 1; i < MAX_ZONE_IMAGES; i++) {
    list = addZoneImage(list, { name: 'p' + i, dataUrl: DATA_URL }).list
  }
  assert.equal(list.length, MAX_ZONE_IMAGES)
  const overflow = addZoneImage(list, { name: 'extra', dataUrl: DATA_URL })
  assert.equal(overflow.ok, false)
  assert.ok(overflow.reason.includes('最多存'))

  list = removeZoneImage(list, list[0].id)
  assert.equal(list.length, MAX_ZONE_IMAGES - 1)
  assert.equal(readZoneImages().length, MAX_ZONE_IMAGES - 1)
})

test('图库：非图片 dataURL 与超大图都不入库', () => {
  localStorage.clear()
  assert.equal(addZoneImage([], { dataUrl: 'https://x/y.png' }).ok, false)
  assert.equal(addZoneImage([], { dataUrl: 'data:text/plain;base64,AA' }).ok, false)
  const huge = 'data:image/webp;base64,' + 'A'.repeat(1024 * 1024)
  assert.equal(addZoneImage([], { dataUrl: huge }).ok, false)
})

test('图库：记下图片像素尺寸（取景等比要用）', () => {
  localStorage.clear()
  const res = addZoneImage([], { name: 'wide', dataUrl: DATA_URL, w: 1600, h: 900 })
  assert.equal(res.ok, true)
  const img = readZoneImages()[0]
  assert.equal(img.w, 1600)
  assert.equal(img.h, 900)
})

test('cropAspect：宽扁图和竖栏 → 取景框自动变窄', () => {
  const img = { w: 1600, h: 900 }
  // 区域像素宽高比 = 画布比例 0.7 × (宽 100 / 高 100) = 0.7
  const k = cropAspect({ w: 100, h: 100 }, img, 0.7)
  assert.ok(Math.abs(k - (0.7 * 900) / 1600) < 1e-9)
})

test('等比约束：任意区域形状下，图片铺进去都不变形，且铺满区域', () => {
  const img = { id: 'i', dataUrl: DATA_URL, w: 1600, h: 900 }
  const canvasRatio = 0.7
  const rects = [
    { w: 100, h: 100 },
    { w: 30, h: 100 },
    { w: 100, h: 20 },
    { w: 45, h: 65 },
  ]
  for (const rect of rects) {
    const zone = { ...rect, crop: { x: 0, y: 0, w: 100, h: 100 } }
    const k = cropAspect(zone, img, canvasRatio)
    const crop = normalizeCrop({ x: 0, y: 0, w: 100 }, k)
    const bg = cropToBackground(crop)
    const [sizeX, sizeY] = bg.backgroundSize.split(' ').map(parseFloat)
    // 区域像素尺寸（用相对量：宽 = canvasRatio × zone.w，高 = zone.h）
    const regW = canvasRatio * rect.w
    const regH = rect.h
    const dispW = (regW * sizeX) / 100
    const dispH = (regH * sizeY) / 100
    // 1) 图片显示比例 = 原图比例 → 没有拉伸
    assert.ok(Math.abs(dispW / dispH - img.w / img.h) < 1e-3, `区域 ${rect.w}×${rect.h} 变形了`)
    // 2) 显示尺寸不小于区域 → 铺满，不露底
    assert.ok(dispW >= regW - 1e-6 && dispH >= regH - 1e-6, `区域 ${rect.w}×${rect.h} 露底了`)
  }
})

test('cropWidthRange：极端比例下宽度范围不会越界', () => {
  const wide = cropWidthRange(5)
  assert.equal(wide.max, 100)
  assert.ok(wide.min > 0 && wide.min < wide.max)
  const narrow = cropWidthRange(0.05)
  assert.ok(narrow.max <= 100)
  assert.ok(narrow.min <= narrow.max)
  // 用这个范围取任何宽度，另一边都落在 2~100
  for (const ratio of [0.05, 0.3, 1, 3, 20]) {
    const { min, max } = cropWidthRange(ratio)
    for (const w of [min, (min + max) / 2, max]) {
      const c = normalizeCrop({ w }, ratio)
      assert.ok(c.h >= 2 - 1e-9 && c.h <= 100 + 1e-9, `ratio=${ratio} w=${w} → h=${c.h}`)
      assert.ok(Math.abs(c.w / c.h - ratio) < 1e-3, `ratio=${ratio} 比例被破坏`)
    }
  }
})
