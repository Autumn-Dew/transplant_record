import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parts, words, palette, properties, normalizeLook, lookCss } from '../src/domain/canvas-appearance.js'
import { parsePriceSkinPackage, buildPriceSkinExample, PRICE_SKIN_CSS_VARS } from '../src/data/price-skins.js'
import { parseSkinPackage, buildSkinExample, SKIN_CSS_VARS } from '../src/data/report-skins.js'

import { buildBatchGuide } from '../src/data/skin-batch-guide.js'

test('两个单套示例和批量指南均要求先询问并确认文件名', () => {
  const batch = buildBatchGuide()
  for (const guide of [buildPriceSkinExample(), buildSkinExample(), batch]) {
    assert.match(guide.__给制作者.第一步, /询问用户.*确认文件名.*不得生成/)
    assert.deepEqual(guide.__文件命名, batch.__文件命名)
    assert.match(guide.__文件命名.批量确认, /同一个名称.*分目录/)
    assert.match(guide.__文件命名.冲突处理, /禁止自行追加.*禁止静默覆盖/)
    assert.match(guide.__最终检查 || guide.__交付检查[0], /__文件命名/)
    assert.doesNotMatch(guide.__给制作者.交付, /文件名含主题|按主题和画布命名/)
  }
})

test('批量与单套共用明暗验收标准，批量指南不预设小刻的固定色板', () => {
  const batch = buildBatchGuide()
  for (const guide of [buildPriceSkinExample(), buildSkinExample(), batch]) {
    assert.deepEqual(guide.__配色与明暗, batch.__配色与明暗)
    assert.match(guide.__配色与明暗.明版, /蜜橙/)
    assert.match(guide.__配色与明暗.暗版, /暮金/)
    assert.match(guide.__配色与明暗.成套制作, /theme\.tone.*background\.tone.*light.*dark/)
    assert.match(guide.__配色与明暗.验收, /4\.5:1/)
    assert.match(guide.__最终检查 || guide.__交付检查.join(''), /__配色与明暗/)
  }
  assert.ok(!batch.__小刻配色示例)
  assert.doesNotMatch(JSON.stringify(batch.__配色与明暗), /#[\da-f]{6}/i)
})

test('批量指南覆盖两种协议，保留字段字典且不携带成品视觉代码', () => {
  const batch = buildBatchGuide()
  assert.deepEqual(JSON.parse(readFileSync(new URL('../docs/skin-batch-agent.json', import.meta.url), 'utf8')), batch)
  for (const [page, sample] of [['价格一览', buildPriceSkinExample()], ['每日汇报', buildSkinExample()]]) {
    const spec = batch[page]
    assert.equal(spec.type, sample.type)
    assert.equal(spec.version, sample.version)
    assert.deepEqual(spec.__部件, sample.__部件)
    assert.deepEqual(spec.__变量, sample.__变量)
    assert.deepEqual(batch.__属性, sample.__属性)
    assert.deepEqual(batch.__装饰硬指标, sample.__装饰硬指标)
    assert.deepEqual(spec.__构图与验收, sample.__构图与验收)
    assert.deepEqual(batch.__批量差异化, sample.__批量差异化)
    assert.equal(Object.keys(batch.__批量差异化.比较项).length, 6)
    assert.ok(!spec.theme && !spec.background)
    assert.doesNotMatch(JSON.stringify(spec), /终末地参考|data:image|stroke-dasharray/)
    assert.doesNotMatch(JSON.stringify(sample), /只交付一个 UTF-8|只输出一份可导入文件/)
  }
  assert.ok(batch.每日汇报.__占位符)
  assert.match(batch.__批量差异化.差异门槛, /至少三项/)
  assert.match(batch.__最终检查, /满卡验收/)
  assert.doesNotMatch(JSON.stringify(batch), /可选装饰|只在参考图有运动依据|允许静态方案/)
})

for (const [kind, build, parse, variables] of [
  ['price', buildPriceSkinExample, parsePriceSkinPackage, PRICE_SKIN_CSS_VARS],
  ['report', buildSkinExample, parseSkinPackage, SKIN_CSS_VARS],
]) {
  const file = new URL('../docs/' + kind + '-skins/endfield-agent.json', import.meta.url)
  const guide = JSON.parse(readFileSync(file, 'utf8'))
  test(kind + ' 明暗配色示例与小刻两版的实际变量一致', () => {
    const page = kind === 'price' ? '价格一览' : '每日汇报'
    const key = kind === 'price' ? '--pr-price-fg' : '--rt-radio-checked'
    assert.ok(guide.__构图与验收.配色落点.includes(key))
    for (const [style, suffix, tone] of [['蜜橙', '明', 'light'], ['暮金', '暗', 'dark']]) {
      const pack = JSON.parse(readFileSync(new URL('终末地-小刻-' + page + '-' + suffix + '.json', file), 'utf8'))
      const { ok, skin } = parse(pack)
      assert.ok(ok)
      assert.equal(skin.theme.tone, tone)
      assert.equal(skin.background.tone, tone)
      const swatches = guide.__小刻配色示例[style]
      assert.ok(swatches[key])
      const colors = new Map([...skin.theme.css.matchAll(/(--[\w-]+)\s*:\s*(#[\da-f]{6});/gi)].map(([, k, v]) => [k, v]))
      for (const [name, value] of Object.entries(swatches)) assert.equal(colors.get(name), value, name)
    }
  })

  test(kind + ' 小刻成品可独立导入，装饰、动画与可编辑字段完整保留', () => {
    const page = kind === 'price' ? '价格一览' : '每日汇报'
    const pack = JSON.parse(readFileSync(new URL('终末地-小刻-' + page + '.json', file), 'utf8'))
    assert.deepEqual(Object.keys(pack).sort(), ['background', 'name', 'theme', 'type', 'version'])
    assert.equal(pack.type, guide.type)
    assert.equal(pack.version, guide.version)
    const { ok, skin } = parse(pack)
    assert.ok(ok)
    assert.deepEqual(skin.theme, pack.theme)
    assert.deepEqual(skin.background, pack.background)
    if (kind === 'price') {
      for (const { theme } of [guide, pack]) {
        assert.equal(theme.appearance['text/head'], '')
        assert.match(theme.css, /--pr-deco-head:\s*'';/)
        assert.doesNotMatch(theme.css, /价目表|价格表|价目工单|PRICE LIST/i)
      }
    }
    assert.doesNotMatch(pack.theme.css, /url\(/i)
    const images = [...pack.background.css.matchAll(/url\("data:image\/svg\+xml,([^"]+)"\)/g)]
    const minimum = guide.__装饰硬指标.最少数量
    assert.ok(images.length >= minimum.内嵌SVG)
    const loops = new Set()
    for (const [, encoded] of images) {
      const svg = decodeURIComponent(encoded)
      assert.doesNotMatch(svg, /<script|href=/i)
      for (const [, name] of svg.matchAll(/@keyframes (\w+)/g)) {
        assert.match(svg, /prefers-reduced-motion:\s*no-preference/)
        assert.ok(svg.includes('animation:' + name + ' ') && svg.includes('infinite'))
        loops.add(name)
      }
    }
    assert.ok(loops.size >= minimum.独立循环动画)
  })

  test(kind + ' 独立规范在样例之前说明取景、遮挡与模板清理', () => {
    const rules = guide.__构图与验收
    assert.ok(Object.keys(guide).indexOf('__构图与验收') < Object.keys(guide).indexOf('theme'))
    assert.match(rules.可见空间, kind === 'price' ? /通栏卡/ : /游戏页签/)
    assert.match(rules.基底清理, kind === 'price' ? /\.pr-ef-deco/ : /\.rp-title-row/)
    assert.match(rules.起稿, /不要嵌入原图/)
    assert.match(guide.__素材与纹理.本例验收, kind === 'price' ? /放射点/ : /流束/)
  })

  test(kind + ' 装饰四项在起稿与交付时都必须核对', () => {
    const requirements = guide.__装饰硬指标
    assert.deepEqual(requirements.最少数量, {
      画布图层: 6, 内嵌SVG: 3, 全幅主纹: 1, 每周期主纹长线或纹样组: 12, 每周期点缀: 24, 每卡细节: 3, 独立循环动画: 3, 动画方式: 2,
    })
    assert.equal(Object.keys(requirements.画布图层).length, 6)
    assert.match(requirements.画布图层.全幅主纹, /12 条.*repeat-y/)
    assert.match(requirements.画布图层.中景点缀, /24 个/)
    assert.match(requirements.满卡验收.join(''), /横向卡缝.*纵缝/)
    assert.match(guide.__交付检查.join(''), /__装饰硬指标/)
    assert.doesNotMatch(JSON.stringify(guide.__给制作者), /允许静态方案|可选技法/)
    const minimum = guide.__构图与验收.最低装饰
    for (const key of ['页眉主图形', '画布边饰', '卡片边界', '局部细节']) {
      assert.ok(minimum[key] && guide.__交付检查.some(line => line.includes(key)))
    }
    assert.match(minimum.卡片边界, kind === 'price' ? /分类/ : /分区/)
    assert.doesNotMatch(guide.theme.css, /border-image:/)
    assert.match(guide.theme.css, kind === 'price' ? /width: 15px/ : /inset 0 -4px/)
    assert.doesNotMatch(JSON.stringify(guide.__构图与验收), /只用纯色与排印/)
  })

  test(kind + ' 卡片内实底，卡外文字允许透出画布纹理', () => {
    const rules = guide.__构图与验收
    assert.match(rules.原图转译.join(''), /极简/)
    assert.match(rules.文字保护.保护范围, kind === 'price' ? /金额/ : /托管：第/)
    assert.match(rules.文字保护.示例CSS, kind === 'price' ? /\.pr-ef-card/ : /\.rp-meta/)
    assert.match(guide.theme.css, /--(?:pr|rt)-card-bg: #[0-9a-f]{6};/i)
    assert.match(guide.theme.css, kind === 'price' ? /--pr-meta-bg: transparent;/ : /--rt-meta-bg: #[0-9a-f]{6};/i)
    assert.match(guide.theme.css, kind === 'price' ? /\.pr-sign \{ background: transparent;/ : /--rt-title-bg: transparent;/)
    assert.match(rules.文字保护.硬规则, /卡片外的文字背景默认透明/)
    assert.doesNotMatch(guide.background.css, /rgba\(244,244,242,\.95\)/)
    assert.doesNotMatch(guide.theme.css, /url\(/i)
    assert.doesNotMatch(JSON.stringify(guide.theme.appearance), /url\(|background-image/i)
  })

  test(kind + ' 流线示例内嵌可解码的 SVG，静态轨迹和动态粒子分层', () => {
    const css = guide.background.css
    const layers = [...css.matchAll(/url\("data:image\/svg\+xml,([^"]+)"\)/g)].map(m => decodeURIComponent(m[1]))
    const minimum = guide.__装饰硬指标.最少数量
    assert.ok(layers.length >= minimum.内嵌SVG)
    const [svg, edges, footer, accents, field] = layers
    assert.match(edges, /class="dial"/)
    assert.match(footer, /<path /)
    assert.ok((accents.match(/M\d/g) || []).length >= minimum.每周期点缀)
    assert.match(field, kind === 'price' ? /width="1080"/ : /width="920"/)
    assert.ok((field.match(/M-10 /g) || []).length >= minimum.每周期主纹长线或纹样组)
    const animated = layers.filter(layer => layer.includes('@keyframes'))
    assert.ok(animated.length >= minimum.独立循环动画)
    for (const layer of animated) {
      const name = layer.match(/@keyframes (\w+)/)[1]
      assert.ok(layer.includes('animation:' + name + ' ') && layer.includes('infinite'))
      assert.match(layer, /prefers-reduced-motion:no-preference/)
    }
    assert.match(edges, /rotate\(360deg\)/)
    const repeats = css.match(/background-repeat: ([^;]+)/)[1].split(', ')
    assert.ok(repeats.length >= minimum.画布图层)
    assert.equal(repeats.at(-2), 'repeat-y')
    assert.match(css, /background-size: .*100% auto, auto;/)
    assert.match(field, /class="dust"/)
    assert.match(field, /prefers-reduced-motion:no-preference/)
    assert.doesNotMatch(field, /<script|href=/i)
    assert.match(css, /no-repeat, no-repeat, repeat-y/)

    assert.ok(guide.__素材与纹理.全画布粒子)
    assert.match(svg, /prefers-reduced-motion:no-preference/)
    assert.match(svg, /stroke-dashoffset/)
    assert.ok(svg.split('class="p"')[0].match(/<path /g).length >= 12)
    assert.doesNotMatch(css, /image\/(?:png|webp|jpeg)/)
    assert.match(svg, /^<svg .*viewBox=.*<path .*<\/svg>$/s)
    assert.doesNotMatch(svg, /<script|href=/i)
    assert.match(css, /radial-gradient/)
    assert.match(css, /repeating-linear-gradient/)
    assert.ok(css.length < 40000)
    const result = parse({ ...guide, background: { ...guide.background, css } })
    assert.equal(result.skin.background.css, css)
  })

  test(kind + ' 独立文件与应用生成的终末地示例一致，含说明也可直接导入', () => {
    assert.deepEqual(guide, build())
    assert.match(guide.name, /终末地/)
    assert.deepEqual(new Set(Object.keys(guide.__变量)), new Set(variables))
    const { skin } = parse(guide)
    assert.equal(skin.theme.css, guide.theme.css)
    assert.equal(skin.background.css, guide.background.css)
    assert.deepEqual(skin.theme.appearance, guide.theme.appearance)
    assert.ok(!Object.keys(skin).some(k => k.startsWith('__')))
  })

  test(kind + ' 每个编辑器字段都有可复用的独立规范', () => {
    assert.deepEqual(Object.keys(guide.__部件), Object.keys(parts[kind]))
    assert.deepEqual(Object.keys(guide.__配色), Object.keys(palette[kind]).map(k => 'color/' + k))
    assert.deepEqual(Object.keys(guide.__文案), Object.keys(words[kind]).map(k => 'text/' + k))
    assert.deepEqual(Object.keys(guide.__属性), Object.keys(properties))
    for (const [name, item] of Object.entries(guide.__部件)) {
      assert.equal(item.选择器, parts[kind][name] || ':scope')
      assert.ok(item.识别与限制 && item.例键.startsWith('part/' + name + '/'))
    }
    for (const item of Object.values(guide.__配色)) {
      assert.ok(item.范围 && item.用途 && item.终末地参考 && guide.__变量[item.变量])
    }
    for (const item of Object.values(guide.__文案)) {
      assert.ok(item.用途 && typeof item.默认参考 === 'string')
    }
    for (const item of Object.values(guide.__属性)) assert.ok(item.取值 && item.例值)
  })

  test(kind + ' 仅用文件内字典组装无说明的交付包，全部示例键通过解析', () => {
    const { type, version, theme, background } = guide
    const appearance = {}
    for (const [key, entry] of Object.entries(guide.__配色)) appearance[key] = entry.终末地参考
    for (const [key, entry] of Object.entries(guide.__文案)) appearance[key] = entry.默认参考
    for (const { 例键: key } of Object.values(guide.__部件)) {
      appearance[key] = guide.__属性[key.split('/')[3]].例值
    }
    for (const [property, entry] of Object.entries(guide.__属性)) {
      const layer = property === 'content' ? 'before' : ''
      appearance['part/画布/' + layer + '/' + property] = entry.例值
    }
    const result = parse({ type, version, name: '按图生成', theme: { ...theme, appearance }, background })
    assert.deepEqual(result.skin.theme.appearance, appearance)
    assert.deepEqual(normalizeLook(kind, appearance), appearance)
    assert.doesNotMatch(lookCss(kind, appearance, '.test'), /undefined|\{(?:display|width|height|margin|padding):/)
  })
}
