/**
 * 每日汇报 · 自定义皮肤（导入的 JSON 皮肤包）
 *
 * 皮肤包 = 一套主题 + 一套背景，各自带一段 CSS。导入后：
 *   · 存进 localStorage['tr-report-skins']（数组，可多条）
 *   · CSS 在 ReportSheet 挂载时注入 <style>，卸载时移除
 *   · 外观面板里和内置的 33 套主题 / 33 套背景并列显示，可单独删除
 *
 * ── 皮肤包格式 ──
 * {
 *   "type": "transplant-report-skin",
 *   "version": 1,
 *   "name": "夜航",
 *   "theme": {
 *     "label": "夜航主题",
 *     "tone": "dark",
 *     "css": ".rp-theme-skin-xxx { ... }"
 *   },
 *   "background": {
 *     "label": "夜航背景",
 *     "tone": "dark",
 *     "css": ".rp-bg-skin-xxx { ... }"
 *   }
 * }
 *
 * 每个皮肤会分到一个稳定 id（导入时生成，存进 localStorage），
 * 主题类名固定为 rp-theme-skin-<id>，背景类名 rp-bg-skin-<id>，
 * 皮肤包里的 css 可以只写这两个类内部的选择器，不需要自己拼类名。
 */

import { readJSON, writeJSON } from './storage.js'
import { agentExample } from './skin-agent-guide.js'
import { posterBackground, posterGuide } from './poster-art.js'
import { normalizeLook } from '../domain/canvas-appearance.js'

const SKIN_KEY = 'tr-report-skins'
const MAX_SKINS = 40

export function skinThemeClass(id) { return 'rp-theme-skin-' + id }
export function skinBgClass(id) { return 'rp-bg-skin-' + id }

/**
 * 主题皮肤能用的 CSS 变量（= 画布上的一套 --rt-*）。
 * 导出外观、生成示例都读这一份清单，别再各写一遍。
 */
export const SKIN_CSS_VARS = [
  '--rt-canvas', '--rt-ink', '--rt-ink-dim',
  '--rt-title-bg', '--rt-title-fg', '--rt-tab-edge', '--rt-tab-fg', '--rt-tab-on-bg', '--rt-tab-on-fg',
  '--rt-card-bg', '--rt-card-edge', '--rt-head-bg', '--rt-head-fg', '--rt-head-rule',
  '--rt-meta-bg', '--rt-meta-fg', '--rt-meta-edge', '--rt-meta-bar',
  '--rt-inp-bg', '--rt-inp-fg', '--rt-inp-edge',
  '--rt-radio', '--rt-radio-checked', '--rt-accent',
  '--rt-row-rule', '--rt-row-alt', '--rt-img-edge', '--rt-btn-edge', '--rt-btn-on-bg', '--rt-btn-on-fg',
]

export const REPORT_SKIN_GUIDE = {
  __画布结构: [
    '.rp-wrap                 画布本体：宽 920px、内边距 24px，position: relative —— 伪元素以它为基准，可以铺满整张画布',
    '└ .rp-inner              内容层：z-index 3，永远压在背景之上；主题不要动它的定位',
    '  ├ .rp-zones             画布背景图分区层（系统自带，透明度由用户在「画布背景图」里调）',
    '  └ .rp-content           正文层：z-index 1',
    '    ├ .rp-title-row       标题行：z-index 2，主题提过层级，皮肤装饰盖不住它',
    '    │ ├ .rp-title         汇报标题（用户可编辑的文本）',
    '    │ ├ .rp-author-box    汇报人：.rp-author-label 小标签 + .rp-author-name 名字',
    '    │ └ .rp-game-tabs     游戏页签：button，当前游戏带 .active',
    '    ├ .rp-meta            托管信息栏：托管项目下拉 + 「第 X / Y 天（起—止）」',
    '    └ .rp-card-flow       卡片流：flex-wrap，卡片间距 10px',
    '      └ .rp-card          卡片：.rp-half 半宽（并排两张） / .rp-full 整行',
    '        ├ .rp-card-head   卡片标题（每日 / 每周 / 今日获取资源 / 明日计划 …）',
    '        ├ .rp-card-body   卡片正文',
    '        │ ├ .rp-tasks          任务块容器',
    '        │ │ └ .rp-task-row.rp-task-grid   一行任务',
    '        │ │   ├ .rp-task-label   任务名',
    '        │ │   ├ .rp-inp          输入框：.rp-cell-wide 宽格 / .rp-num 数字 / .rp-date-sm 日期',
    '        │ │   ├ .rp-countdown    倒计时：.rp-cd-inp + .rp-cd-unit',
    '        │ │   └ .rp-radio        单选：.rp-radio-box 是自绘的方块',
    '        │ ├ .rp-res-row        资源行：.rp-res-name + 两个 .rp-inp',
    '        │ ├ .rp-lines          明日计划 / 备注（多行文本）',
    '        │ ├ .rp-progress       工具栏上的完成度（.rp-progress-bar / .rp-progress-seg）',
    '        │ └ .rp-images         截图：.rp-img-wrap > .rp-img',
    '        └ .rp-no-export    导出图片时隐藏的元素（屏幕提示 / 快捷按钮），别给它们做可见设计',
  ],
  __变量: {
    '--rt-canvas': '画布兜底色，主题缩略图也用它',
    '--rt-ink': '正文文字色',
    '--rt-ink-dim': '次要文字（标签 / 单位 / 说明）',
    '--rt-title-bg': '标题行底色默认 transparent，保留字后画布纹理',
    '--rt-title-fg': '标题行文字色',
    '--rt-tab-edge': '游戏页签描边色',
    '--rt-tab-fg': '游戏页签文字色（未选中）',
    '--rt-tab-on-bg': '当前游戏页签的底色',
    '--rt-tab-on-fg': '当前游戏页签的文字色',
    '--rt-card-bg': '卡片底色（可半透明，会透出画布背景）',
    '--rt-card-edge': '卡片边框色',
    '--rt-head-bg': '卡片标题栏底色',
    '--rt-head-fg': '卡片标题栏文字色',
    '--rt-head-rule': '卡片标题栏下方的细分隔线',
    '--rt-meta-bg': '托管信息栏底色',
    '--rt-meta-fg': '托管信息栏文字色',
    '--rt-meta-edge': '托管信息栏边框色',
    '--rt-meta-bar': '托管信息栏左侧色条',
    '--rt-inp-bg': '输入框底色',
    '--rt-inp-fg': '输入框文字色',
    '--rt-inp-edge': '输入框边框色',
    '--rt-radio': '单选方块描边色',
    '--rt-radio-checked': '单选选中色',
    '--rt-accent': '强调色（勾选 / 高亮 / 小标记）',
    '--rt-row-rule': '任务行之间的分隔线',
    '--rt-row-alt': '任务行隔行底色（不想隔行就写 transparent）',
    '--rt-img-edge': '截图边框色',
    '--rt-btn-edge': '按钮描边色',
    '--rt-btn-on-bg': '激活按钮底色',
    '--rt-btn-on-fg': '激活按钮文字色',
  },
  __安全边界: [
    '可以改：颜色、边框、字体、字重、字距、背景、伪元素装饰（不占布局的）。',
    '圆角和字号由自定义面板的部件样式设置，字号过大会使长文字换行。',
    '不要改：宽高 / padding / margin —— 画布要按固定尺寸导出图片，改尺寸会撑破分页。',
    '不要用：position: fixed、position: sticky、transform: scale、zoom —— 导出时会错位。',
    '伪元素：写 :scope::before / :scope::after（= 画布上）最安全，注入时系统会把背景皮肤的伪元素压到 z-index: 0；',
    '        写在子元素上（如 .rp-card::before）也可以，但记得它落在内容层里，不要盖住文字。',
    '选择器：直接写 :scope { ... } 或 .rp-card-head { ... }，系统会自动加作用域前缀（双类提高权重）。',
    '可以顺手做的三件事：卡片头加左侧色条（box-shadow: inset 3px 0 0 var(--rt-accent)）、',
    '任务行隔行（.rp-task-row:nth-child(even) { background: var(--rt-row-alt); }）、信息栏用 --rt-meta-bar 收边。',
  ],
  __约定: [
    'theme.css 只改颜色 / 边框 / 字型 / 细线，不要改尺寸与布局（导出尺寸是固定的）。',
    '标题行、主标题、汇报人区域保持透明，允许装饰从字后穿过。标题为弹性容器，单独铺底也会遮住整段留白。',
    '标题栏下方的粗线来自 .rp-title-row 的 box-shadow，默认不写就没有。',
    'background.css 的 ::before / ::after 会被压到 z-index: 0，不会盖住标题栏与游戏页签。',
    '主题类名与背景类名由系统自动加作用域，css 里直接写 :scope { ... } 或 .rp-card-head { ... } 即可。',
  ],
}

/** 独立的望海海报预设。 */
export function buildReportPoster() {
  const themeCss = [
    '/* 内容皮肤：只改颜色 / 边框 / 字型 / 字距，别写尺寸与布局 */',
    '/*',
    ' * 常用选择器速查（系统会自动加作用域前缀，直接写这些即可）：',
    ' *   :scope                      画布本体（= .rp-wrap），变量写在这里',
    ' *   .rp-title-row .rp-title     汇报标题',
    ' *   .rp-author-label            汇报人小标签',
    ' *   .rp-game-tabs button        游戏页签；.active 是当前游戏',
    ' *   .rp-meta                    托管信息栏（含下拉与天数输入）',
    ' *   .rp-card                    卡片；.rp-half 半宽、.rp-full 整行',
    ' *   .rp-card-head               卡片标题（每日 / 每周 / 明日计划 …）',
    ' *   .rp-task-row                一行任务；.rp-task-label 任务名',
    ' *   .rp-inp                     输入框；.rp-num 数字、.rp-date-sm 日期',
    ' *   .rp-radio-box              自绘单选方块',
    ' *   .rp-res-row .rp-res-name    资源行',
    ' *   .rp-lines                   明日计划 / 备注正文',
    ' *   .rp-images .rp-img          截图',
    ' *   .rp-no-export               导出时隐藏，别做可见设计',
    ' */',
    ':scope {',
    `  --rt-canvas: #0b2236;
  --rt-ink: #e4f2ec;
  --rt-ink-dim: #aecac9;
  --rt-title-bg: transparent;
  --rt-title-fg: #fff5d9;
  --rt-tab-edge: #83aaa9;
  --rt-tab-fg: #e4f2ec;
  --rt-tab-on-bg: #ffcf82;
  --rt-tab-on-fg: #0b2236;
  --rt-card-bg: #102e40;
  --rt-card-edge: #376171;
  --rt-head-bg: #194456;
  --rt-head-fg: #fff1d1;
  --rt-head-rule: #316274;
  --rt-meta-bg: #0b2236;
  --rt-meta-fg: #fff1d1;
  --rt-meta-edge: #47727a;
  --rt-meta-bar: #ffcf82;
  --rt-inp-bg: #0b2637;
  --rt-inp-fg: #e6f4ed;
  --rt-inp-edge: #406573;
  --rt-radio: #a6caca;
  --rt-radio-checked: #ffcf82;
  --rt-accent: #ffcf82;
  --rt-row-rule: #284859;
  --rt-row-alt: #143547;
  --rt-img-edge: #598987;
  --rt-btn-edge: #83aaa9;
  --rt-btn-on-bg: #ffcf82;
  --rt-btn-on-fg: #0b2236;
  font-family: "Microsoft YaHei", "PingFang SC", sans-serif;
}
.rp-title { font-family: "SimSun", "Songti SC", serif; text-shadow: 0 1px 4px #081b2c; }
.rp-author-name, .rp-game-tabs button:not(.active) { background: #0b2236; }
.rp-author-label { color: #fff1d1; }
.rp-card-head {
  font-family: "SimSun", "Songti SC", serif;
  box-shadow: inset 3px 0 var(--rt-accent);
  background-image: linear-gradient(112deg,transparent 0%,transparent 77%,rgba(142,208,194,.07) 77%,rgba(142,208,194,.07) 80%,transparent 80%,transparent 82%,rgba(142,208,194,.07) 82%);
}
.rp-card-head::after { white-space: nowrap; margin-left: auto; color: #b3d3cb; font: 11px Consolas, monospace; letter-spacing: 2px; }
[data-kind="daily"] .rp-card-head::after { content: "01   /   DAILY"; }
[data-kind="weekly"] .rp-card-head::after { content: "02   /   WEEKLY"; }
[data-kind="resources"] .rp-card-head::after { content: "03   /   STOCK"; }
[data-kind="plan"] .rp-card-head::after { content: "04   /   PLAN"; }
[data-kind="note"] .rp-card-head::after { content: "05   /   NOTES"; }
[data-kind="shots"] .rp-card-head::after { content: "06   /   GALLERY"; }
.rp-task-row:nth-child(odd) { background: transparent; }
.rp-radio { opacity: .78; }
.rp-radio input:checked + .rp-radio-box { border-color: var(--rt-accent); }
.rp-radio input:checked + .rp-radio-box::after { background: var(--rt-accent); }
.rp-inp::placeholder { color: #9ab8bd; }
.rp-lines { color: var(--rt-ink); }
.rp-meta { font-variant-numeric: tabular-nums; }
.rp-img { border-color: var(--rt-img-edge); }`,
  ].join('\n')
  const bgCss = posterBackground(true)

  return {
    type: 'transplant-report-skin',
    version: 1,
    name: '望海 · 夜航日报',
    __说明: '每日汇报 → 外观 → 自定义 → 导入皮肤。主题和海岸夜景可以独立混搭。',
    __自定义: posterGuide,
    ...REPORT_SKIN_GUIDE,
    theme: {
      label: '望海 · 夜航日报',
      tone: 'dark',
      css: themeCss,
      appearance: {
        'part/标题//font-size': '23px', 'part/标题//letter-spacing': '3px',
        'part/卡片标题//font-size': '15px', 'part/卡片标题//letter-spacing': '2px',
        'text/titleTpl': '{sign}的每日汇报',
      },
    },
    background: {
      label: '夜航 · 海上灯塔',
      tone: 'dark',
      css: bgCss,
    },
  }
}

function str(v, max = 400) {
  return v == null ? '' : String(v).slice(0, max)
}

/** 读全部皮肤（损坏数据一律当空数组） */
function themeExtras(theme) {
  return {
    ...(theme.appearance ? { appearance: normalizeLook('report', theme.appearance) } : {}),
    ...(theme.baseTheme ? { baseTheme: str(theme.baseTheme, 60) } : {}),
  }
}

export function readSkins() {
  const raw = readJSON(SKIN_KEY, null)
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.list) ? raw.list : [])
  const out = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const id = str(item.id, 60)
    if (!id) continue
    out.push({
      id,
      name: str(item.name, 60) || '未命名皮肤',
      theme: item.theme && typeof item.theme === 'object' ? {
        label: str(item.theme.label, 40) || '自定义主题',
        tone: item.theme.tone === 'dark' ? 'dark' : 'light',
        css: str(item.theme.css, 40000),
        ...themeExtras(item.theme),
      } : null,
      background: item.background && typeof item.background === 'object' ? {
        label: str(item.background.label, 40) || '自定义背景',
        tone: item.background.tone === 'dark' ? 'dark' : 'light',
        css: str(item.background.css, 40000),
      } : null,
    })
  }
  return out.slice(0, MAX_SKINS)
}

export function writeSkins(list) {
  const arr = (Array.isArray(list) ? list : []).slice(0, MAX_SKINS)
  return writeJSON(SKIN_KEY, arr) ? arr : null
}

/**
 * 校验 + 规范化导入的皮肤包。
 * 返回 { ok, skin, error }：ok 为 false 时 error 说明原因。
 */
export function parseSkinPackage(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '不是 JSON 对象' }
  if (raw.type && raw.type !== 'transplant-report-skin') {
    return { ok: false, error: '不是日报皮肤包（type 应为 transplant-report-skin）' }
  }
  const name = str(raw.name, 60) || '导入的皮肤'
  const theme = raw.theme && typeof raw.theme === 'object' ? raw.theme : null
  const background = raw.background && typeof raw.background === 'object' ? raw.background : null
  if (!theme && !background) return { ok: false, error: '皮肤包至少要包含 theme 或 background' }
  const cssOf = (obj) => str(obj && obj.css, 40000)
  const extras = theme && themeExtras(theme)
  const themeCss = cssOf(theme).trim() || (Object.keys(extras?.appearance || {}).length ? ':scope {}' : '')
  if (theme && !themeCss) return { ok: false, error: 'theme.css 为空' }
  if (background && !cssOf(background)) return { ok: false, error: 'background.css 为空' }

  const id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  return {
    ok: true,
    skin: {
      id,
      name,
      theme: theme ? {
        label: str(theme.label, 40) || name,
        tone: theme.tone === 'dark' ? 'dark' : 'light',
        css: themeCss,
        ...extras,
      } : null,
      background: background ? {
        label: str(background.label, 40) || name,
        tone: background.tone === 'dark' ? 'dark' : 'light',
        css: cssOf(background),
      } : null,
    },
  }
}

/**
 * 把皮肤里的 CSS 关进固定的类名作用域。
 *
 * 皮肤作者写的 CSS 有两种可能：
 *   1. 直接写属性（color: red; background: ...）→ 包进 .rp-theme-skin-<id> { ... }
 *   2. 自带选择器（.rp-card-head { ... }、:scope { --rt-ink: ... }）→ 逐条加前缀
 *
 * 为什么不用 @scope：@scope 内规则的优先级等价于 :where()，比内置主题的
 * `.rp-theme-x .rp-card` 还低，导入的皮肤会被默认样式盖掉，看着像没生效。
 * 这里改成手写前缀，优先级与内置主题持平，靠后插入取胜。
 */
export function scopeSkinCss(css, scopeClass, repeat = 2) {
  const text = String(css || '').trim()
  if (!text) return ''
  // 重复类名提升特异性：内置变量定义在 `.rp-wrap` 上（单类 0,1,0），
  // 皮肤必须压过它才生效，而 `.x.x` 是 0,2,0，比内置主题的 `.rp-theme-y .z` 也高一级。
  // 价格画布那边终末地变量写在 `.pr-wrap.pr-ef`（同样是 0,2,0），所以那边传 repeat=3。
  // 用重复类名而不是 !important —— 皮肤作者不需要关心优先级。
  const prefix = new Array(Math.max(1, repeat)).fill('.' + scopeClass).join('')
  // 只有属性、没有选择器：直接包一层
  if (text.indexOf('{') < 0) return prefix + ' { ' + text + ' }'
  return prefixRules(text, prefix)
}

/**
 * 扫描顶层规则逐条加前缀。手写而不是正则：正则处理不了嵌套与注释。
 * @media / @supports / @layer / @container 递归进去处理；
 * @keyframes / @font-face / @property 原样保留（它们内部不是选择器）。
 */
function prefixRules(css, prefix) {
  let out = ''
  let i = 0
  const n = css.length
  while (i < n) {
    // 跳过空白
    while (i < n && /\s/.test(css[i])) { out += css[i]; i++ }
    if (i >= n) break
    // 注释原样保留
    if (css[i] === '/' && css[i + 1] === '*') {
      const close = css.indexOf('*/', i + 2)
      const stop = close < 0 ? n : close + 2
      out += css.slice(i, stop)
      i = stop
      continue
    }
    // 读选择器直到 {
    const open = css.indexOf('{', i)
    if (open < 0) { out += css.slice(i); break }
    const selector = css.slice(i, open).trim()
    // 找匹配的 }（考虑嵌套）
    let depth = 0
    let close = open
    for (; close < n; close++) {
      if (css[close] === '{') depth++
      else if (css[close] === '}') { depth--; if (depth === 0) break }
    }
    if (close >= n) { out += css.slice(i); break }
    const body = css.slice(open + 1, close)

    if (/^@(media|supports|layer|container)\b/i.test(selector)) {
      out += selector + ' {' + prefixRules(body, prefix) + '}'
    } else if (/^@/.test(selector)) {
      // @keyframes / @font-face / @property：内部不是选择器，原样保留
      out += selector + '{' + body + '}'
    } else {
      const scoped = selector.split(',').map(one => {
        const t = one.trim()
        if (!t) return t
        if (t === ':scope' || t === '&') return prefix
        if (t.startsWith(':scope')) return prefix + t.slice(6)
        if (t.startsWith('&')) return prefix + t.slice(1)
        return prefix + ' ' + t
      }).join(', ')
      out += scoped + '{' + body + '}'
    }
    i = close + 1
  }
  return out
}

export function buildSkinExample() {
  const css = `/* 常用选择器速查见 __部件。终末地台账，以纸白、墨色、荧光绿构建层级。 */
:scope {
  --rt-canvas: #F4F4F2;
  --rt-ink: #161616;
  --rt-ink-dim: rgba(22,22,22,.55);
  --rt-title-bg: transparent;
  --rt-title-fg: #161616;
  --rt-tab-edge: rgba(22,22,22,.32);
  --rt-tab-fg: #161616;
  --rt-tab-on-bg: #161616;
  --rt-tab-on-fg: #F4F4F2;
  --rt-card-bg: #FFFFFF;
  --rt-card-edge: #D9D9D6;
  --rt-head-bg: #161616;
  --rt-head-fg: #EDEDED;
  --rt-head-rule: #B8FF3D;
  --rt-meta-bg: #161616;
  --rt-meta-fg: #EDEDED;
  --rt-meta-edge: #161616;
  --rt-meta-bar: #B8FF3D;
  --rt-inp-bg: #FFFFFF;
  --rt-inp-fg: #161616;
  --rt-inp-edge: #D9D9D6;
  --rt-radio: #161616;
  --rt-radio-checked: #161616;
  --rt-accent: #161616;
  --rt-row-rule: #E4E4E0;
  --rt-row-alt: transparent;
  --rt-img-edge: #D9D9D6;
  --rt-btn-edge: #161616;
  --rt-btn-on-bg: #161616;
  --rt-btn-on-fg: #F4F4F2;
  color: var(--rt-ink);
}
.rp-title-row::before {
  content: '// DAILY RECORD'; position: absolute; left: 0; top: -11px; pointer-events: none;
  color: #5C5C5C; font: 8px Consolas, monospace; letter-spacing: 2.4px;
}
.rp-meta { background: var(--rt-meta-bg); }
.rp-card {
  background: var(--rt-card-bg);
  box-shadow: inset 0 -2px var(--rt-ink), inset 0 -4px var(--rt-head-rule), 0 2px var(--rt-ink);
}
.rp-title, .rp-author-box { background: transparent; }
.rp-title-row::before, .rp-title, .rp-author-label, .rp-author-name { text-shadow: 0 0 2px var(--rt-canvas), 0 0 4px var(--rt-canvas); }
.rp-author-label { color: var(--rt-ink); }
.rp-title { font-weight: 800; letter-spacing: .4px; }
.rp-meta, .rp-meta .rp-inp { font-family: Consolas, monospace; font-variant-numeric: tabular-nums; }
.rp-card-head {
  box-shadow: inset 4px 0 var(--rt-head-rule), inset 7px 0 var(--rt-head-bg), inset 8px 0 var(--rt-head-rule);
  border-bottom-color: var(--rt-head-rule);
  background-image: repeating-linear-gradient(120deg,var(--rt-head-rule) 0 2px,transparent 2px 4px);
  background-position: right 3px center; background-size: 8px 74%; background-repeat: no-repeat;
}
.rp-task-label { font-weight: 600; letter-spacing: .02em; }
.rp-task-row:nth-child(odd) { background: transparent; }
.rp-radio input:checked + .rp-radio-box::after { background: var(--rt-radio); }`
  return agentExample('report', {
    type: 'transplant-report-skin', version: 1, name: '终末地 · 每日汇报 · Agent 制作示例',
    theme: {
      label: '终末地 · 台账', tone: 'light', css,
      appearance: {
        'text/titleTpl': '{sign}的每日汇报', 'color/meta-bar': '#B8FF3D',
        'part/卡片标题//letter-spacing': '1.6px', 'part/标题栏/before/content': '// DAILY RECORD',
        'part/托管天数//font-weight': '900',
      },
    },
  }, REPORT_SKIN_GUIDE)
}
