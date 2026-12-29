// 价格一览的画布外观：原版（默认）+ 终末地风格
// 契约：外观独立持久化、不动业务数据；终末地风格只改画布内的布局 / 排版 / 元素。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

const STORAGE = 'src/data/storage.js'
const THEME = 'src/data/price-theme.js'
const PAGE = 'src/views/PricePage.vue'

test('价格画布外观有独立存储键，且与业务数据分开', () => {
  const storage = read(STORAGE)
  assert.match(storage, /PRICE_THEME:\s*'tr-price-theme'/, 'KEYS 需登记 PRICE_THEME')
  // 不允许把外观塞进业务键（价格数据是 tr-prices）
  assert.equal(/PRICE_THEME:\s*'tr-prices'/.test(storage), false, '外观不得占用 tr-prices')
})

test('原版是默认：未设置 / 未知值都回落到 classic', () => {
  const theme = read(THEME)
  assert.match(theme, /const PRICE_THEMES = \['classic', 'endfield'\]/, '两套外观')
  assert.match(
    theme,
    /PRICE_THEMES\.includes\(raw\) \? raw : 'classic'/,
    '未知值回落原版（不留「无外观」状态）',
  )
  assert.match(theme, /readPriceSetting\(KEYS\.PRICE_THEME, gameId\)/, '按游戏读取外观')

  const page = read(PAGE)
  assert.match(page, /const priceTheme = ref\(readPriceTheme\(\)\)/, '组件从封装层取初值')
  assert.equal(/readJSON\(KEYS\.PRICE_THEME/.test(page), false, '组件不得直接读存储键')
  assert.equal(/writeJSON\(KEYS\.PRICE_THEME/.test(page), false, '组件不得直接写存储键')
})

test('外观入口收进「皮肤」面板：内置两套 + 导入的皮肤都在里面', () => {
  const page = read(PAGE)
  // 工具栏只留一个「皮肤」按钮；原版 / 终末地不再各占一个快捷按钮
  assert.match(page, /@click="openSkinPanel"/, '皮肤入口')
  assert.equal(page.includes('原版价格表'), false, '旧的「原版」快捷按钮已移除')
  assert.match(page, /@click="setTheme\(o\.id\)"/, '面板里点一项即切换')
  assert.match(page, /writePriceTheme\(id, appearanceGameId\.value\)/, '切换时绑定当前游戏')
  assert.match(page, /watch\(appearanceGameId,[\s\S]*?readPriceTheme\(id\)[\s\S]*?readPriceBg\(id\)/, '切换游戏时恢复外观和背景')
  assert.match(page, /:class="canvasSkinClasses"/, '画布按骨架 + 皮肤挂类名')
  // 面板里的候选：内置原版 + 内置终末地（来自内置皮肤包）+ 导入的皮肤
  assert.match(page, /id: 'classic', label: '原版'/, '原版仍在列表里')
  assert.match(page, /BUILTIN_PRICE_SKINS/, '终末地来自内置皮肤包')
  assert.match(page, /v-if="!o\.builtin"/, '只有导入的皮肤才有删除按钮')
})

test('终末地风格改的是画布内的布局 / 排版 / 元素', () => {
  const page = read(PAGE)
  // 结构：原版 = 每分类一块表格；终末地 = 分类卡片（flex 两列）+ 每项一行
  assert.match(page, /<template v-if="!isEf">/, '原版才走表格结构')
  assert.match(page, /<div class="pr-ef-cards" v-else/, '终末地风格用卡片容器')
  assert.match(page, /class="pr-ef-card"/, '每个分类一张卡片')
  assert.match(page, /:class="\{ wide: ci === 0 \}"/, '第一张卡片占满一行')
  assert.match(page, /<div v-for="\(item, idx\) in cat\.items"[^>]*class="pr-ef-item"/, '每个单项独占一行')
  assert.match(page, /class="pr-ef-no"/, '每行带编号')
  // 布局：两列 flex + wide 占满
  assert.match(page, /\.pr-ef \.pr-ef-cards\s*\{[\s\S]{0,160}flex-wrap:\s*wrap/, '卡片容器按 flex 折行')
  assert.match(page, /\.pr-ef \.pr-ef-card\s*\{[\s\S]{0,240}flex:\s*1 1 calc\(50% - 5px\)/, '默认并排两列')
  assert.match(page, /\.pr-ef \.pr-ef-card\.wide\s*\{[^}]*flex:\s*1 1 100%/, 'wide 卡片占满一整行')
  assert.match(page, /\.pr-ef \.pr-ef-item\s*\{[\s\S]{0,200}display:\s*flex/, '单项按行排（编号 / 项目 / 说明 / 价格）')
  assert.match(page, /\.pr-ef \.pr-ef-pr\s*\{[\s\S]{0,200}tabular-nums/, '价格用等宽数字')
  // 装饰：三色条 / 眉标 / 条码 / 斜线纹 / 卡片角块与刻度
  assert.match(page, /\.pr-wrap\.pr-ef::before\s*\{[\s\S]{0,240}height:\s*3px/, '顶边三色条')
  // 眉标的文案搬进变量了（皮肤可以改写，见 --pr-deco-head）
  assert.match(page, /\.pr-wrap\.pr-ef::after\s*\{[\s\S]{0,240}content:\s*var\(--pr-deco-head\)/, '`//` 眉标走变量')
  assert.match(page, /--pr-deco-head:\s*'\/\/ PRICE LIST/, '默认眉标文案仍在（写在变量默认值里）')
  assert.match(page, /\.pr-ef \.pr-content::before\s*\{[\s\S]{0,260}repeating-linear-gradient/, '右缘条码')
  assert.match(page, /\.pr-ef \.pr-content::after\s*\{[\s\S]{0,260}repeating-linear-gradient/, '右下斜线纹')
  assert.match(page, /\.pr-ef \.pr-ef-card::before\s*\{[\s\S]{0,200}background:\s*var\(--pr-lime\)/, '卡片右上角块')
  assert.match(page, /\.pr-ef \.pr-ef-card::after\s*\{[\s\S]{0,260}repeating-linear-gradient/, '卡片右下刻度')
  assert.match(page, /\.pr-ef \.pr-ef-card-head::after\s*\{[\s\S]{0,200}background:\s*var\(--pr-lime\)/, '卡片头 lime 刻度')
  // 布局：竖版价目单，上留白给三色条与眉标让位
  // （块里先是颜色 / 字体变量，所以整块取出来再断言，不用字符窗口）
  const efBlock = (page.match(/\.pr-wrap\.pr-ef\s*\{([\s\S]*?)\}/) || [])[1] || ''
  assert.match(efBlock, /max-width:\s*1080px/, '画布宽度（1080，两列卡片更舒展）')
  assert.match(efBlock, /padding:\s*50px/, '上留白给三色条与眉标')
})

test('导出底色跟随外观，且不使用导出不支持的 CSS', () => {
  const page = read(PAGE)
  // 底色现在取画布上的 --pr-canvas：内置两套和导入的皮肤换底色，导出都跟着走
  assert.match(
    page,
    /backgroundColor:\s*getComputedStyle\(wrapRef\.value\)\.getPropertyValue\('--pr-canvas'\)/,
    '导出兜底底色取画布变量',
  )
  const style = page.slice(page.indexOf('.pr-wrap.pr-ef'))
  assert.equal(/clip-path\s*:/.test(style), false, '终末地风格不得使用 clip-path（html2canvas 不可靠）')
  assert.equal(/filter\s*:/.test(style), false, '不得使用 filter')
  assert.equal(/display:\s*grid/.test(style), false, '不使用 grid（导出排版不可靠）')
})

test('复制到剪切板：与每日汇报同款（ClipboardItem + PNG blob）', () => {
  const page = read(PAGE)
  // 入口：工具栏两个按钮，导出图片显式传 false、复制传 true
  assert.match(page, /@click="exportImage\(false\)"/, '导出图片入口')
  assert.match(page, /@click="exportImage\(true\)"/, '复制到剪切板入口')
  assert.match(page, /<span>复制到剪切板<\/span>/, '按钮文案与每日汇报一致')
  // 实现：canvas → blob → 公共剪贴板工具（utils/clipboard.js）
  assert.match(page, /async function exportImage\(toClipboard = false\)/, '按参数分流')
  assert.match(page, /canvas\.toBlob\(r, 'image\/png'\)/, '导出为 PNG blob')
  const clip = read('src/utils/clipboard.js')
  assert.match(
    clip,
    /navigator\.clipboard\.write\(\[new ClipboardItem\(\{ 'image\/png': blob \}\)\]\)/,
    '写系统剪贴板',
  )
  // 只复制时不触发下载（复制分支直接 return）
  const fn = page.slice(page.indexOf('async function exportImage'), page.indexOf('</script>'))
  const copyBranch = fn.slice(fn.indexOf('if (toClipboard)'), fn.indexOf('downloadBlob('))
  assert.equal(/downloadBlob|a\.download/.test(copyBranch), false, '复制分支不下载文件')
  assert.match(copyBranch, /copyPngBlob\(blob\)/, '复制分支写剪贴板')
})

test('备注列占最大比例，且列宽按固定值对齐', () => {  const page = read(PAGE)
  // 名称列不写死百分比：宽度 = 所有单项名称里最宽的那个（JS 量出来 → CSS 变量）
  assert.match(
    page,
    /\.pr-ef \.pr-ef-nm\s*\{[\s\S]{0,160}flex:\s*0 0 var\(--pr-ef-nm-w/,
    '名称列宽度由最长名称决定',
  )
  assert.match(page, /function measureNameColumn\(\)/, '有测量名称宽度的方法')
  assert.match(page, /el\.getBoundingClientRect\(\)\.width/, '逐条量名称宽度')
  assert.match(
    page,
    /'--pr-ef-nm-w': cardNameWidths\[ci\] \? cardNameWidths\[ci\] \+ 'px'/,
    '每张卡片各自写自己的名称列宽（占满整行的类别不会被全局最大值撑宽）',
  )
  assert.match(page, /\.pr-ef-measure\s*\{[\s\S]{0,240}white-space:\s*nowrap/, '量尺不换行，量的是自然宽度')
  assert.match(page, /\.pr-ef \.pr-ef-pr\s*\{[\s\S]{0,120}flex:\s*0 0 84px/, '价格列 84px 固定宽')
  assert.match(
    page,
    /\.pr-ef \.pr-ef-note\s*\{[\s\S]{0,240}flex:\s*1 1 auto/,
    '备注列吃掉剩余宽度（四列里最宽）',
  )
  // 备注短的时候右半边会空着，用点线引导把「备注 → 价格」连起来，不然看着孤立
  assert.match(
    page,
    /\.pr-ef \.pr-ef-note::after\s*\{[\s\S]{0,240}border-bottom:\s*1px dotted/,
    '备注到价格之间有点线引导',
  )
  assert.match(page, /\.pr-ef \.pr-ef-note\.is-empty::after\s*\{\s*content:\s*none/, '空备注不画点线')
  assert.match(page, /class="pr-ef-note-text"/, '备注文字单独一层，点线才不会被当成文字内容')
})

test('装饰不用多层 background-image 定位实心色块（导出会整层铺满变黑）', () => {
  const page = read(PAGE)
  // 去掉注释再断言：注释里解释了这个坑，会把「实心渐变」字样带进来。
  // 色值已经变量化，所以按「渐变端点写成 0 100%」这个形状来判断，不依赖具体颜色。
  const style = page.slice(page.indexOf('.pr-wrap.pr-ef')).replace(/\/\*[\s\S]*?\*\//g, '')
  assert.equal(
    /linear-gradient\(90deg,\s*[^,()]+ 0 100%\)/.test(style),
    false,
    '不得用实心渐变层做定位色块：html2canvas 忽略 background-size，会铺满画布',
  )
  // 定位色块改由真实元素承担（绝对定位，不占布局）
  assert.match(page, /<div class="pr-ef-deco" v-if="isEf" aria-hidden="true">/, '画布装饰层')
  assert.match(page, /<i class="pr-ef-card-deco" aria-hidden="true"><\/i>/, '卡片装饰层')
  assert.match(page, /\.pr-ef \.pr-ef-corner-lime\s*\{[\s\S]{0,160}background:\s*var\(--pr-lime\)/, '角块用元素 + 纯色')
  // 保留的 background-image 只能是平铺纹理（画布底纹块）
  const canvasBlocks = [...style.matchAll(/\.pr-wrap\.pr-ef\s*\{([\s\S]*?)\}/g)].map(m => m[1])
  const canvasBg = canvasBlocks.find(b => b.includes('background-image'))
  assert.ok(canvasBg, '画布底纹块存在')
  assert.equal(
    (canvasBg.match(/linear-gradient/g) || []).length,
    2,
    '画布底色只剩两层平铺网格（每层都是网格线，不是实心块）',
  )
  assert.match(canvasBg, /background-size: 24px 24px, 24px 24px;/, '网格步长 24px')
})
