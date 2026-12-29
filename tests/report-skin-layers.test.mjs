// 画布层级：导入的 JSON 背景皮肤不能盖住标题栏 / 游戏页签
//
// 皮肤包的 background.css 常写成 `.rp-bg-skin-x::before { position:absolute; inset:0 }`，
// 一旦作者给了正 z-index，标题和页签就会被吞掉。这几条断言把「谁在上面」钉死：
//   画布(.rp-wrap) 自身定位 → 内容层(.rp-inner) z-index 最高 → 标题行 / 页签再各提一层
//   → 背景皮肤伪元素被守卫压到 z-index: 0
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const sheet = readFileSync(join(ROOT, 'src/components/ReportSheet.vue'), 'utf8')

// report-skins.js 需要 localStorage 才能读皮肤，示例构造本身是纯函数
globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}
const { buildSkinExample, parseSkinPackage, SKIN_CSS_VARS } =
  await import('../src/data/report-skins.js')

const ruleOf = (selector) => {
  // 必须是「行首 + 选择器」，否则会误匹配脚本里拼出来的 `.rp-title-row { ... }` 守卫串
  const at = sheet.indexOf('\n' + selector + ' {')
  if (at < 0) return ''
  const end = sheet.indexOf('}', at)
  return end < 0 ? '' : sheet.slice(at, end)
}

test('画布自身定位：主题装饰与皮肤伪元素都以画布为基准', () => {
  assert.match(ruleOf('.rp-wrap'), /position:\s*relative/, '.rp-wrap 需要 position: relative')
})

test('内容层高于背景层', () => {
  const inner = ruleOf('.rp-inner')
  assert.match(inner, /z-index:\s*3/, '内容层 z-index 提到 3（背景伪元素被压到 0）')
})

test('标题栏与游戏页签各自再提一层', () => {
  assert.match(ruleOf('.rp-title-row'), /z-index:\s*2/, '标题行在内容层内再抬一层')
  assert.match(ruleOf('.rp-game-tabs'), /z-index:\s*2/, '游戏页签在内容层内再抬一层')
})

test('导入的背景皮肤：伪元素被守卫压到 z-index 0', () => {
  assert.match(
    sheet,
    /::before,\\n.*::after \{ z-index: 0 !important; \}/,
    '注入背景皮肤时追加的守卫规则',
  )
})

test('导出主题保留原始标题色，自定义标题色独立保存以便重置', () => {
  assert.doesNotMatch(sheet, /name === '--rt-title-(bg|fg)'/)
  assert.match(sheet, /appearance: look\.settings/)
  const appearance = { 'color/title-bg': '#002244', 'color/title-fg': '#ffffff' }
  const theme = { css: ':scope { --rt-title-bg: #123; --rt-title-fg: #abc; }', appearance }
  const parsed = parseSkinPackage({ theme })
  assert.equal(parsed.skin.theme.css, theme.css)
  assert.deepEqual(parsed.skin.theme.appearance, appearance)
})

test('皮肤包示例：能被自己的解析器接受，标题文字后可见画布且无底部粗线', () => {  const pkg = buildSkinExample()
  const parsed = parseSkinPackage(pkg)
  assert.equal(parsed.ok, true, '示例必须能被导入（parseSkinPackage 通过）')
  assert.ok(parsed.skin.theme && parsed.skin.background, '主题与背景都要有')

  // 变量清单完整：作者照着改不会漏项
  for (const name of SKIN_CSS_VARS) {
    assert.ok(pkg.theme.css.includes(name + ':'), `示例主题缺少变量 ${name}`)
  }
  // 标题会伸展到页签前，不能用文字块的底色盖住整行纹理。
  assert.match(pkg.theme.css, /--rt-title-bg: transparent;/)
  assert.match(pkg.theme.css, /\.rp-title, \.rp-author-box \{ background: transparent;/)
  assert.doesNotMatch(pkg.theme.css, /\.rp-title, \.rp-author-box, \.rp-game-tabs/)
  // 默认没有底部粗线（注释里举例的写法不算）
  const cssNoComments = pkg.theme.css.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.equal(/\.rp-title-row\s*\{[^}]*box-shadow/.test(cssNoComments), false, '默认不给标题栏加 box-shadow')
  // 背景层用伪元素也安全（注入时会被压到 z-index 0）
  assert.match(pkg.background.css, /:scope\s*\{/, '背景用 :scope 写')

  // 画布结构树：别的 agent 照着写 CSS 全靠它，类名不能缺
  assert.ok(Array.isArray(pkg.__画布结构) && pkg.__画布结构.length >= 10, '要有画布结构树')
  const tree = pkg.__画布结构.join('\n')
  for (const cls of [
    '.rp-wrap', '.rp-inner', '.rp-title-row', '.rp-title', '.rp-game-tabs', '.rp-meta',
    '.rp-card', '.rp-card-head', '.rp-task-row', '.rp-inp', '.rp-radio-box',
    '.rp-res-row', '.rp-lines', '.rp-images', '.rp-no-export',
  ]) {
    assert.ok(tree.includes(cls), '结构树里缺少 ' + cls)
  }
  // 每个变量都要有一句人话说明
  for (const name of SKIN_CSS_VARS) {
    assert.ok(pkg.__变量 && pkg.__变量[name], '变量说明缺少 ' + name)
  }
  // 安全边界：哪些能改、哪些会撑破导出
  assert.ok(Array.isArray(pkg.__安全边界) && pkg.__安全边界.length >= 4, '要有安全边界')
  assert.match(pkg.theme.css, /常用选择器速查/, 'CSS 里也带一份选择器速查')
})

test('仓库里的示例皮肤包（白银之城 · 档案）能被导入', () => {
  const raw = JSON.parse(readFileSync(join(ROOT, 'docs/report-skins/silver-palace.json'), 'utf8'))
  const parsed = parseSkinPackage(raw)
  assert.equal(parsed.ok, true, '示例包必须能通过导入校验')
  assert.equal(parsed.skin.theme.tone, 'light')
  assert.match(parsed.skin.theme.css, /--rt-title-bg: transparent;/, '标题栏默认无底色')
  const noComments = parsed.skin.theme.css.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.equal(/\.rp-title-row\s*\{[^}]*box-shadow/.test(noComments), false, '标题栏没有底部粗线')
  assert.match(parsed.skin.background.css, /:scope::before/, '背景用伪元素画内框（会被压到 z-index 0）')
})
