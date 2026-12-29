import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { lookCss, normalizeLook } from '../src/domain/canvas-appearance.js'
import { parsePriceSkinPackage, buildPricePoster } from '../src/data/price-skins.js'
import { parseSkinPackage, buildReportPoster } from '../src/data/report-skins.js'

for (const [kind, build, parse] of [
  ['price', buildPricePoster, parsePriceSkinPackage],
  ['report', buildReportPoster, parseSkinPackage],
]) {
  test(kind + ' 海报示例与下载内容一致，导入后保留插画和可编辑属性', () => {
    const file = new URL('../docs/' + kind + '-skins/wanghai.json', import.meta.url)
    const example = JSON.parse(readFileSync(file, 'utf8'))
    assert.deepEqual(example, build())
    const { skin } = parse(example)
    assert.deepEqual(skin.theme.appearance, example.theme.appearance)
    assert.equal(skin.background.css, example.background.css)
    assert.match(skin.background.css, /data:image\/svg\+xml,/)
    assert.doesNotMatch(skin.background.css, /url\(["']?https?:/)
    assert.ok(lookCss(kind, skin.theme.appearance, '.preview').includes('font-size:'))
  })
  test(kind + ' 支持仅包含自定义参数的主题，忽略布局和跨画布选择器', () => {
    const appearance = { 'color/ink': '#443322', 'part/画布//width': '100px',
      'part/画布//color/1.2} body {': '#abcdef', 'part/画布//color': 'red;position:absolute' }
    const { skin } = parse({ type: build().type, theme: { appearance } })
    assert.deepEqual(skin.theme.appearance, { 'color/ink': '#443322' })
    assert.ok(parse({ type: build().type, theme: { appearance: { 'part/画布//display': 'none' } } }).ok === false)
  })
}

test('单个位置样式与同类样式共存，装饰文字不会变成 CSS 规则', () => {
  const settings = normalizeLook('price', {
    'part/价格数字//color/1.2': '#2255ff', 'part/价格数字//color': '#333',
    'text/head': '海岸"} body { color: red; }',
  })
  const css = lookCss('price', settings, '.test')
  assert.match(css, /\.test > :nth-child\(1\) > :nth-child\(2\)\{color:#2255ff/)
  assert.match(css, /\.test \.pr-price,\.test \.pr-ef-amount\{color:#333/)
  assert.doesNotMatch(css, /body \{/)
})
