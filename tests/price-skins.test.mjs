// 价格一览的皮肤包：格式校验、骨架选择、作用域、内置终末地这一套
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(join(ROOT, 'src/views/PricePage.vue'), 'utf8')

globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}

const skins = await import('../src/data/price-skins.js')
const theme = await import('../src/data/price-theme.js')

test('内置第一套就是「终末地」：骨架 + 完整变量', () => {
  const ef = skins.BUILTIN_PRICE_SKINS[0]
  assert.equal(ef.id, 'endfield')
  assert.equal(ef.base, 'endfield')
  for (const v of skins.PRICE_SKIN_CSS_VARS) {
    assert.ok(ef.theme.css.includes(v + ':'), '内置终末地缺少变量 ' + v)
  }
})

test('类型 / 内容校验', () => {
  assert.equal(skins.parsePriceSkinPackage(null).ok, false)
  assert.equal(skins.parsePriceSkinPackage({ type: 'wrong', theme: { css: 'a{}' } }).ok, false)
  assert.equal(skins.parsePriceSkinPackage({ type: skins.PRICE_SKIN_TYPE }).ok, false, '至少要 theme 或 background')
  assert.equal(skins.parsePriceSkinPackage({ type: skins.PRICE_SKIN_TYPE, theme: { css: '  ' } }).ok, false, '空 CSS 不收')
  const ok = skins.parsePriceSkinPackage({
    type: skins.PRICE_SKIN_TYPE,
    name: '深海',
    theme: { label: '深海', base: 'endfield', tone: 'dark', css: ':scope { --pr-ink: #fff; }' },
  })
  assert.equal(ok.ok, true)
  assert.equal(ok.skin.base, 'endfield')
  assert.equal(ok.skin.tone, 'dark')
  assert.equal(ok.skin.background, null, '只给主题时背景为空')
})

test('非法 base 回落到原版骨架', () => {
  const r = skins.parsePriceSkinPackage({
    type: skins.PRICE_SKIN_TYPE,
    theme: { base: 'whatever', css: ':scope { --pr-ink: #000; }' },
  })
  assert.equal(r.ok, true)
  assert.equal(r.skin.base, 'classic')
})

test('作用域：:scope 换成皮肤自己的三连类（要压过 .pr-wrap.pr-ef）', () => {
  const r = skins.parsePriceSkinPackage({
    type: skins.PRICE_SKIN_TYPE,
    theme: { base: 'classic', css: ':scope { --pr-ink: #123456; } .pr-cat-head { color: var(--pr-ink); }' },
    background: { css: ':scope { background-color: #fafafa; }' },
  })
  const text = skins.priceSkinStyleText(r.skin)
  const triple = cls => new RegExp('\\.' + cls + '\\.' + cls + '\\.' + cls)
  assert.match(text, triple(skins.priceSkinThemeClass(r.skin.id)))
  assert.match(text, new RegExp(triple(skins.priceSkinThemeClass(r.skin.id)).source + ' \\.pr-cat-head'))
  assert.match(text, triple(skins.priceSkinBgClass(r.skin.id)))
})

test('当前外观：skin- 原样保留，骨架按皮肤自带的 base', () => {
  assert.equal(theme.normalizePriceTheme('skin-abc'), 'skin-abc')
  assert.equal(theme.normalizePriceTheme('nope'), 'classic')
  assert.equal(theme.priceThemeBase('classic'), 'classic')
  assert.equal(theme.priceThemeBase('endfield'), 'endfield')
  const list = [{ id: 'abc', base: 'endfield' }, { id: 'def', base: 'classic' }]
  assert.equal(theme.priceThemeBase('skin-abc', list), 'endfield')
  assert.equal(theme.priceThemeBase('skin-def', list), 'classic')
  assert.equal(theme.priceThemeBase('skin-ghost', list), 'classic', '找不到皮肤就回原版骨架')
})

test('工具栏只保留「皮肤」入口，原版 / 终末地都收进面板', () => {
  const tpl = page.slice(0, page.indexOf('<script'))
  assert.equal(tpl.includes('原版价格表'), false, '旧的「原版」快捷按钮已移除')
  assert.equal(tpl.includes('工单卡片 / 三色条'), false, '旧的「终末地」快捷按钮已移除')
  assert.match(tpl, /@click="openSkinPanel"/, '入口是「皮肤」按钮')
  assert.match(tpl, /v-if="skinPanelOpen"/, '面板仍在')
  assert.match(page, /const lookLabel = computed/, '按钮上显示当前外观名')
})

test('下载示例：整画布改造示范 + 软限制说明', () => {
  const ex = skins.buildPriceSkinExample()
  assert.equal(skins.parsePriceSkinPackage(ex).ok, true, '示例必须能通过导入校验')

  // 变量一个都不能少（作者照着改不会漏项）
  for (const v of skins.PRICE_SKIN_CSS_VARS) {
    assert.ok(ex.theme.css.includes(v + ':'), '示例缺少变量 ' + v)
  }
  // 每个结构的「额外装饰」都示范了一遍
  for (const sel of [
    ':scope::before', '.pr-ef-card', '.pr-ef-card-head',
    '.pr-ef-no', '.pr-ef-pr', '.pr-ef-item', '.pr-ef-nm', '.pr-ef-note',
    '.pr-shop-label', '.pr-sign-name',
  ]) {
    assert.ok(ex.theme.css.includes(sel), '示例缺少 ' + sel + ' 的示范')
  }
  // 原版骨架的选择器也要指出来（base=classic 时用）
  assert.match(ex.theme.css, /pr-cat-head/, '示例里要提到原版骨架的选择器')
  // 背景示例
  assert.match(ex.background.css, /background-image/)

  // 说明书四件套
  assert.ok(Array.isArray(ex.__画布结构) && ex.__画布结构.length >= 10, '画布结构树')
  assert.equal(Object.keys(ex.__变量).length, skins.PRICE_SKIN_CSS_VARS.length, '变量说明要全覆盖')
  assert.ok(Array.isArray(ex.__软限制) && ex.__软限制.length >= 5, '软限制清单')
  assert.ok(Array.isArray(ex.__安全边界) && ex.__安全边界.length >= 4, '安全边界')
  // 软限制得真的说清「为什么」而不是只列禁令
  assert.ok(ex.__软限制.some(x => x.includes('不建议')), '软限制要带理由')
  // 骨架默认 endfield，且示例不带 !important（软保护）
  assert.equal(ex.theme.base, 'endfield')
  assert.equal(/!important/.test(ex.theme.css), false, '示例不该教人写 !important')
})

test('价格页：颜色与字体变量化 + 皮肤注入 + 面板入口都在', () => {
  // 变量默认值定义在画布上，终末地骨架覆盖它们
  assert.match(page, /\.pr-wrap \{[^}]*--pr-canvas: #ffffff;/)
  assert.match(page, /\.pr-wrap\.pr-ef \{[^}]*--pr-canvas: #f4f4f2;/)
  // 画布类由骨架 + 皮肤作用域拼出来
  assert.match(page, /const canvasSkinClasses = computed/)
  assert.match(page, /:class="canvasSkinClasses"/)
  // 导入 / 导出 / 示例 / 删除
  assert.match(page, /function importSkin\(\)/)
  assert.match(page, /function exportLook\(\)/)
  assert.match(page, /function downloadExample\(\)/)
  assert.match(page, /function removeSkin\(skinId\)/)
  // 内置项不给删除按钮
  assert.match(page, /v-if="!o\.builtin"/)
  // 导出底色取画布变量，皮肤换底色也跟着走
  assert.match(page, /getPropertyValue\('--pr-canvas'\)/)
})
