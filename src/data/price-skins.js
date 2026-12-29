// ═══════════════════════════════════════════════════════════════════
// 价格一览的画布皮肤包（导入的 JSON）
//
// 与「每日汇报皮肤包」同一套思路，但作用于价格画布（.pr-wrap）：
//   · 一份包 = 内容主题 + 画布背景（两者都可选，至少给一个）
//   · 主题附带 base：选一套骨架（classic 原版表格 / endfield 终末地卡片），
//     皮肤自己只改配色 / 字体 / 装饰，不重排结构 —— 导出（html2canvas）才可靠
//   · CSS 的作用域由 scopeSkinCss 扫描加前缀（复用日报那份实现）
//
// 存储：tr-price-skins 为共用皮肤库，tr-price-theme 按游戏 ID 保存当前选择
// （classic / endfield / skin-<id>），与业务数据 tr-prices 完全无关。
// ═══════════════════════════════════════════════════════════════════

import { readJSON, writeJSON } from './storage.js'
import { normalizeLook } from '../domain/canvas-appearance.js'
import { agentExample } from './skin-agent-guide.js'
import { posterBackground, posterGuide } from './poster-art.js'
import { scopeSkinCss } from './report-skins.js'

const PRICE_SKIN_KEY = 'tr-price-skins'
const MAX_SKINS = 40
const CSS_LIMIT = 40000

export const PRICE_SKIN_TYPE = 'transplant-price-skin'
/** 皮肤可选的骨架：原版表格 / 终末地卡片 */
export const PRICE_SKIN_BASES = ['classic', 'endfield']
export const PRICE_SKIN_BASE_LABEL = { classic: '原版表格', endfield: '终末地卡片' }

/** 皮肤能改的 CSS 变量（价格画布上的 --pr-*） */
export const PRICE_SKIN_CSS_VARS = [
  '--pr-canvas', '--pr-card-bg', '--pr-texture',
  '--pr-font-ui', '--pr-font-mono',
  '--pr-ink', '--pr-ink-2', '--pr-ink-dim', '--pr-ink-soft',
  '--pr-rule', '--pr-rule-soft',
  '--pr-lime', '--pr-accent', '--pr-accent-2',
  '--pr-head-bg', '--pr-head-fg',
  '--pr-no-bg', '--pr-no-fg',
  '--pr-price-bg', '--pr-price-fg',
  '--pr-meta-bg', '--pr-meta-fg', '--pr-meta-edge',
  '--pr-overlay',
  // 装饰文字（值是带引号的字符串）
  '--pr-deco-head', '--pr-deco-tag',
]

/**
 * 导出 / 示例里附带的说明书：价格画布的结构、变量含义、能改与不能改的边界。
 * 系统不读取这些字段，纯粹给写皮肤的人（或别的 agent）看。
 */
export const PRICE_SKIN_GUIDE = {
  structure: [
    '.pr-wrap              画布本体（原版 900px / 终末地骨架 1080px；颜色变量都定义在这里）',
    '├ .pr-overlay         背景图上的蒙版（设置过画布背景图时才出现；色 = --pr-overlay）',
    '├ .pr-ef-deco         终末地装饰层：三色条 / 条码 / 角块（只有 endfield 骨架才有）',
    '└ .pr-content         正文（层级高于背景层：默认背景盖不住它）',
    '  ├ .pr-shop-info            店铺信息（头部）：底 = --pr-meta-bg、边 = --pr-meta-edge',
    '  ├ 原版骨架：.pr-cat        一个分类一块',
    '  │   ├ .pr-cat-head         分类头：底 = --pr-head-bg、字 = --pr-head-fg',
    '  │   └ table.pr-table       表头 th：.pr-col-name / .pr-col-price / .pr-col-note',
    '  ├ 终末地骨架：.pr-ef-cards 分类卡片流（第一张 .wide 占整行）',
    '  │   └ .pr-ef-card          卡片：底 = --pr-card-bg、边 = --pr-ink、左条 = --pr-lime',
    '  │       ├ .pr-ef-card-head 卡片头：底 = --pr-head-bg、字 = --pr-head-fg',
    '  │       └ .pr-ef-items > .pr-ef-item',
    '  │           编号 .pr-ef-no    底 = --pr-no-bg、字 = --pr-no-fg',
    '  │           名称 .pr-ef-nm    文字色 --pr-ink',
    '  │           说明 .pr-ef-note  次要色 --pr-ink-2',
    '  │           价格 .pr-ef-pr    底 = --pr-price-bg、字 = --pr-price-fg',
    '  ├ .pr-shop-info.pr-shop-tail  店铺信息（尾部）',
    '  └ .pr-sign                 右下角个人署名',
    '',
    '画布底色 = --pr-canvas；画布网格线 = --pr-texture（只有 endfield 骨架画网格）。',
    '装饰文字 = --pr-deco-head（左上眉标）/ --pr-deco-tag（卡片区左下编号）：',
    '        值是带引号的字符串，改写文案就改这两个变量；整行删掉也能去掉（写成 \'\' 即空）。',
  ],
  vars: {
    '--pr-canvas': '画布底色（导出图片时的底色也取它）',
    '--pr-card-bg': '卡片 / 分类的承载面底色',
    '--pr-texture': '画布网格线颜色（endfield 骨架的 24px 网格）',
    '--pr-font-ui': '正文字体（名称 / 说明）；量尺也读它，所以改字体不会让名称列宽度量歪',
    '--pr-font-mono': '编号 / 金额 / 日期 / 表头用的等宽字体',
    '--pr-ink': '主要文字与线条色',
    '--pr-ink-2': '次级文字（说明、备注）',
    '--pr-ink-dim': '更弱的信息（表头、单位）',
    '--pr-ink-soft': '编号、角标这类最浅的字',
    '--pr-rule': '实线（分类框、行分隔）',
    '--pr-rule-soft': '虚线 / 更浅的分隔线',
    '--pr-lime': '强调色（终末地用 lime：卡片左条、角块、价格右竖线）',
    '--pr-accent': '顶边三色条的第一段',
    '--pr-accent-2': '顶边三色条的第三段',
    '--pr-head-bg': '分类头 / 卡片头的底色（默认透明；想做成色块条就改它）',
    '--pr-head-fg': '分类头 / 卡片头的文字色',
    '--pr-no-bg': '编号列的底色（默认透明；可以做成小方块）',
    '--pr-no-fg': '编号列的文字色',
    '--pr-price-bg': '价格列的底色（默认透明；可以做成价签）',
    '--pr-price-fg': '价格列的文字色',
    '--pr-meta-bg': '店铺信息条的底色',
    '--pr-meta-fg': '店铺信息条的文字色',
    '--pr-meta-edge': '店铺信息条的边框色',
    '--pr-overlay': '背景图蒙版色（加过画布背景图时压在图上那层）',
    '--pr-deco-head': "画布左上角那行眉标文字；值是带引号的字符串，例如 --pr-deco-head: '// 价目工单 · NO.007';",
    '--pr-deco-tag': "卡片区左下角的工单编号；同样是带引号的字符串，例如 --pr-deco-tag: '// 第 007 号';",
  },
  limits: [
    '可以改：颜色、字体、字重、字距、边框、背景、伪元素装饰（不占布局的）。',
    '圆角和字号由自定义面板的部件样式设置，字号过大会使长文字换行。',
    '不要改：宽高 / padding / margin —— 画布按固定尺寸导出。',
    '不要用：position: fixed / sticky、display: grid、clip-path —— html2canvas 导出会错位或丢内容。',
    '保持 .pr-content 高于背景层与画布伪元素。仅在文字后方和卡片外露区域展示全幅装饰。',
    '骨架由 theme.base 决定（classic 表格 / endfield 卡片），皮肤可以改外观，不能重排结构。',
  ],
}

/**
 * 软限制：这些不是硬规则，是「建议别这么做」——
 * 做了不会报错，但导出或可读性会打折。放在示例的 __软限制 里给作者看。
 */
export const PRICE_SKIN_SOFT_LIMITS = [
  '画布图层越丰富，越要检查 .pr-content 的透明区域和卡片实底，避免文字局部对比不足。',
  '价格列 .pr-ef-pr 是固定 84px、名称列宽度由 JS 量出来后写进 --pr-ef-nm-w：别给这两列写死宽度，会挤掉说明列。',
  '导出的 PNG 底色取 --pr-canvas：不建议设成透明，否则导出的图背景是空的。',
  '皮肤规则的特异性已经比内置高一档（三连类），一般不用写 !important；写了会让用户之后切主题更难覆盖。',
  '--pr-deco-head / --pr-deco-tag 必须保持「带引号的字符串」，写错会退化成空字符串，那行装饰文字直接消失。',
  '建议通过 theme.appearance 设置圆角，普通 CSS 圆角会被全局直角样式覆盖。',
  '骨架（表格 / 卡片）由 theme.base 决定，不要试图用 CSS 把表格改成卡片：导出走 html2canvas，重排结构很容易错位。',
]

/** 望海作为独立海报预设，供面板直接套用。 */
export function buildPricePoster() {
  const themeCss = `/* 望海 · 朝汐 | 服务价目海报。卡片使用 endfield 骨架。 */
:scope {
  --pr-canvas: #f8f1df;
  --pr-card-bg: #fffdf5;
  --pr-texture: #d9d0b9;
  --pr-font-ui: "Microsoft YaHei", "PingFang SC", sans-serif;
  --pr-font-mono: "Consolas", "Cascadia Mono", monospace;
  --pr-ink: #133843;
  --pr-ink-2: #3e6065;
  --pr-ink-dim: #466973;
  --pr-ink-soft: #62797a;
  --pr-rule: #87a19e;
  --pr-rule-soft: #d1ded5;
  --pr-lime: #f15c30;
  --pr-accent: #173c46;
  --pr-accent-2: #efa557;
  --pr-head-bg: transparent;
  --pr-head-fg: #103a45;
  --pr-no-bg: transparent;
  --pr-no-fg: #668080;
  --pr-price-bg: transparent;
  --pr-price-fg: #b33818;
  --pr-meta-bg: #133843;
  --pr-meta-fg: #fff8e6;
  --pr-meta-edge: #133843;
  --pr-overlay: rgba(248,241,223,.84);
  --pr-deco-head: "服务价目表";
  --pr-deco-tag: "COASTLINE   /   SERVICE DIRECTORY";
  border-color: var(--pr-ink);
  font-family: var(--pr-font-ui);
}
/* 横幅上的署名、主标题和纸面细节均为装饰，保留原来的卡片流。 */
:scope::before {
  content: "WANGHAI    /    PRICE LIST"; top: 21px; left: 212px;
  background: none; color: var(--pr-ink-dim); font: 700 11px var(--pr-font-mono); letter-spacing: 2px;
}
:scope::after {
  color: var(--pr-ink); top: 9px; font: 900 26px "SimSun", "Songti SC", serif;
  letter-spacing: 5px; text-shadow: .4px 0 var(--pr-ink);
}
.pr-ef-deco, .pr-content::before, .pr-content::after, .pr-ef-card-deco,
.pr-ef-card::before, .pr-ef-card::after, .pr-ef-card-head::before, .pr-ef-card-head::after,
.pr-ef-cat::before, .pr-ef-pr::after, .pr-shop-info::after, .pr-shop-tail::before { opacity: 0; }
.pr-shop-info {
  box-shadow: -12px 0 var(--pr-meta-bg), -15px 0 var(--pr-lime), 12px 0 var(--pr-meta-bg);
  background: var(--pr-meta-bg); color: var(--pr-meta-fg); border-color: var(--pr-meta-edge);
}
.pr-shop-label { color: var(--pr-meta-fg); font-weight: 500; opacity: .88; }
.pr-shop-val { color: var(--pr-meta-fg); letter-spacing: 1px; }
.pr-shop-tail { box-shadow: none; background: transparent; border-color: var(--pr-rule); }
.pr-shop-tail .pr-shop-label, .pr-shop-tail .pr-shop-val { color: var(--pr-ink); }
.pr-ef-card, .pr-cat { background-image: none; border-color: #b9c9c1; box-shadow: inset 3px 0 var(--pr-ink); }
.pr-ef-card.wide { box-shadow: inset 3px 0 var(--pr-lime); }
.pr-ef-card-head, .pr-cat-head { border-color: var(--pr-rule); }
.pr-ef-cat { color: var(--pr-lime); font-weight: 900; font-size: 13px; }
.pr-ef-cat-name { font: 900 16px "SimSun", serif; letter-spacing: 2px; }
.pr-ef-item { border-bottom-style: solid; }
.pr-ef-no { color: var(--pr-no-fg); font-weight: 400; }
.pr-ef-nm { font-weight: 700; }
.pr-ef-note { color: var(--pr-ink-2); font-style: normal; }
.pr-ef-note::after { opacity: .25; }
.pr-ef-pr { font-weight: 800; }
.pr-ef-unit { color: var(--pr-ink-dim); font-size: 11px; }
.pr-ef-cards::before { content: none; }
.pr-sign { position: relative; }
.pr-sign::before {
  content: var(--pr-deco-tag); position: absolute; left: 0; bottom: 0;
  color: var(--pr-ink-dim); font: 10px var(--pr-font-mono); letter-spacing: 1.5px;
}
.pr-sign-name { font-weight: 700; letter-spacing: 2px; }`
  const bgCss = posterBackground(false)

  return {
    type: PRICE_SKIN_TYPE,
    version: 1,
    name: '望海 · 朝汐价目表',
    __说明: '价格一览 → 皮肤 → 自定义 → 导入皮肤。使用卡片画布和内嵌海岸插画。',
    __自定义: posterGuide,
    __画布结构: PRICE_SKIN_GUIDE.structure,
    __变量: PRICE_SKIN_GUIDE.vars,
    __软限制: PRICE_SKIN_SOFT_LIMITS,
    __安全边界: PRICE_SKIN_GUIDE.limits,
    theme: {
      label: '望海 · 朝汐价目表',
      base: 'endfield',
      tone: 'light',
      css: themeCss,
      appearance: { 'text/prefix': 'N°', 'part/价格数字//font-size': '16px', 'part/价格数字//font-weight': '800' },
    },
    background: {
      label: '朝汐 · 海岸日出',
      tone: 'light',
      css: bgCss,
    },
  }
}
export function priceSkinThemeClass(id) { return 'pr-skin-theme-' + id }
export function priceSkinBgClass(id) { return 'pr-skin-bg-' + id }

function str(v, max = 400) {
  return v == null ? '' : String(v).slice(0, max)
}
function cssOf(part) {
  if (!part) return ''
  return typeof part === 'string' ? part : str(part.css, CSS_LIMIT)
}

/**
 * 内置第一套皮肤：现有的「终末地风格」。
 * 值就是 .pr-ef 里那组默认变量 —— 放在这里一是给「下载示例」当起点，
 * 二是让「导出外观」与导入走同一份格式（导出的包能原样再导入）。
 */
export const BUILTIN_PRICE_SKINS = [
  {
    id: 'endfield',
    name: '终末地风格',
    base: 'endfield',
    tone: 'light',
    hint: '工单卡片 / 三色条 / 宽体数字',
    theme: {
      label: '终末地风格',
      tone: 'light',
      css: [
        ':scope {',
        '  --pr-canvas: #f4f4f2;',
        '  --pr-card-bg: #ffffff;',
        '  --pr-texture: rgba(22, 22, 22, 0.032);',
        '  --pr-font-ui: var(--font-ui);',
        '  --pr-font-mono: var(--font-mono);',
        '  --pr-ink: #161616;',
        '  --pr-ink-2: #454545;',
        '  --pr-ink-dim: #6e6e68;',
        '  --pr-ink-soft: #b0b0ab;',
        '  --pr-rule: #d9d9d6;',
        '  --pr-rule-soft: #e0e0dc;',
        '  --pr-lime: #b8ff3d;',
        '  --pr-accent: #ff00f0;',
        '  --pr-accent-2: #00ffa2;',
        '  --pr-head-bg: transparent;',
        '  --pr-head-fg: #161616;',
        '  --pr-no-bg: transparent;',
        '  --pr-no-fg: #6e6e68;',
        '  --pr-price-bg: transparent;',
        '  --pr-price-fg: #161616;',
        '  --pr-meta-bg: transparent;',
        '  --pr-meta-fg: #161616;',
        '  --pr-meta-edge: rgba(0, 0, 0, 0.12);',
        '  --pr-overlay: rgba(255, 255, 255, 0.72);',
        "  --pr-deco-head: '// PRICE LIST / 价目工单　·　TR-PRICE 001';",
        "  --pr-deco-tag: '// TR-PRICE / NO.001';",
        '}',
      ].join('\n'),
    },
    background: null,
  },
]

/**
 * 校验并规范化一份皮肤包。
 * @returns {{ ok: true, skin: object } | { ok: false, error: string }}
 */
export function parsePriceSkinPackage(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: '不是 JSON 对象' }
  if (raw.type !== PRICE_SKIN_TYPE) {
    return { ok: false, error: '不是价格一览皮肤包（type 应为 ' + PRICE_SKIN_TYPE + '）' }
  }
  const theme = raw.theme
  const background = raw.background
  if (!theme && !background) return { ok: false, error: '皮肤包至少要包含 theme 或 background' }
  const appearance = normalizeLook('price', theme?.appearance)
  const themeCss = cssOf(theme).trim() || (Object.keys(appearance).length ? ':scope {}' : '')
  const bgCss = cssOf(background)
  if (theme && !themeCss.trim()) return { ok: false, error: 'theme.css 为空' }
  if (background && !bgCss.trim()) return { ok: false, error: 'background.css 为空' }

  const base = PRICE_SKIN_BASES.includes(theme && theme.base) ? theme.base : 'classic'
  const id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const name = str(raw.name, 40).trim() || str(theme && theme.label, 40).trim() || str(background && background.label, 40).trim() || '导入的皮肤'
  return {
    ok: true,
    skin: {
      id,
      name,
      base,
      tone: (theme && theme.tone) === 'dark' ? 'dark' : 'light',
      theme: theme ? {
        ...(theme.appearance ? { appearance } : {}),
        label: str(theme.label, 40) || name, base,
        tone: theme.tone === 'dark' ? 'dark' : 'light', css: themeCss,
      } : null,
      background: background ? { label: str(background.label, 40) || name, tone: (background.tone === 'dark' ? 'dark' : 'light'), css: bgCss } : null,
    },
  }
}

export function readPriceSkins() {
  try {
    const raw = readJSON(PRICE_SKIN_KEY, [])
    if (!Array.isArray(raw)) return []
    return raw.filter(k => k && typeof k === 'object' && k.id).slice(0, MAX_SKINS)
  } catch { return [] }
}

export function writePriceSkins(list) {
  const next = (Array.isArray(list) ? list : []).filter(k => k && typeof k === 'object' && k.id).slice(0, MAX_SKINS)
  return writeJSON(PRICE_SKIN_KEY, next) ? next : null
}

/** 注入用的样式文本（主题 / 背景各自的类名不同，互不干扰） */
export function priceSkinStyleText(skin) {
  const out = []
  // scopeSkinCss 的第二个参数是「类名」，它自己补点号。
  // repeat=3：价格画布的内置变量写在 `.pr-wrap.pr-ef`（0,2,0），
  // 皮肤必须比它高一级才盖得住，所以用三连类（0,3,0）。
  if (skin && skin.theme && skin.theme.css) {
    out.push(scopeSkinCss(skin.theme.css, priceSkinThemeClass(skin.id), 3))
  }
  if (skin && skin.background && skin.background.css) {
    out.push(scopeSkinCss(skin.background.css, priceSkinBgClass(skin.id), 3))
  }
  return out.join('\n')
}

/** 示例本身即可导入。只保留实际用于终末地工单的短规则，方便按图改写。 */
export function buildPriceSkinExample() {
  const base = BUILTIN_PRICE_SKINS.find(item => item.id === 'endfield')
  const css = base.theme.css + `
/* 常用选择器速查。顶边、卡片、标签、金额与署名。 */
:scope::before { background: linear-gradient(90deg,var(--pr-accent) 0 33%,var(--pr-lime) 33% 67%,var(--pr-accent-2) 67%); }
.pr-ef-card, .pr-cat { background: var(--pr-card-bg); }
.pr-shop-info, .pr-shop-tail { background: var(--pr-meta-bg); }
.pr-sign { background: transparent; }
:scope::after, .pr-shop-label, .pr-shop-val, .pr-sign::before, .pr-sign-name {
  text-shadow: 0 0 2px var(--pr-canvas), 0 0 4px var(--pr-canvas);
}
:scope::after { color: var(--pr-ink-2); }
.pr-ef-card { box-shadow: inset 3px 0 var(--pr-lime), inset 5px 0 var(--pr-ink), inset 0 -2px var(--pr-ink); }
.pr-ef-card::after { bottom: 2px; height: 4px; width: 78px; background: repeating-linear-gradient(90deg,var(--pr-ink) 0 2px,transparent 2px 5px,var(--pr-lime) 5px 11px,transparent 11px 13px); }
.pr-ef-card-head { border-color: var(--pr-ink); }
.pr-content::before, .pr-content::after { content: none; }
.pr-ef-card-head::before {
  top: auto; bottom: -2px; right: 0; width: 30%; height: 2px;
  background: linear-gradient(90deg,var(--pr-lime) 0 50%,var(--pr-ink) 50% 57%,var(--pr-lime) 57% 100%);
}
.pr-ef-card-head::after { width: 15px; height: 7px; background: repeating-linear-gradient(115deg,var(--pr-ink) 0 2px,transparent 2px 5px); }
.pr-ef-no { color: var(--pr-no-fg); }
.pr-ef-pr { color: var(--pr-price-fg); font-variant-numeric: tabular-nums; }
.pr-ef-item { border-bottom-color: var(--pr-rule-soft); }
.pr-ef-nm { font-weight: 800; }
.pr-ef-note { color: var(--pr-ink-2); }
.pr-shop-label { color: var(--pr-meta-fg); opacity: 1; }
.pr-sign-name { font-weight: 700; color: var(--pr-ink-2); opacity: 1; }
.pr-ef-cards::before { content: none; }
.pr-sign { position: relative; }
.pr-sign::before {
  content: var(--pr-deco-tag); position: absolute; left: 0; bottom: 0; pointer-events: none;
  font: 10px var(--pr-font-mono); letter-spacing: 1px; color: var(--pr-ink-2);
}
/* classic 专用的标题栏 */
.pr-cat-head { background: var(--pr-head-bg); color: var(--pr-head-fg); }`
  return agentExample('price', {
    type: PRICE_SKIN_TYPE, version: 1, name: '终末地 · 价格一览 · Agent 制作示例',
    theme: {
      base: 'endfield', label: '终末地 · 价目工单', tone: 'light', css,
      appearance: {
        'text/head': '// PRICE LIST   /   服务价目表', 'text/tag': '// SERVICE RECORD',
        'color/lime': '#B8FF3D', 'part/分类名称//font-weight': '800',
        'part/价格数字//font-variant-numeric': 'tabular-nums', 'part/画布/after/letter-spacing': '2px',
      },
    },
  }, {
    __画布结构: PRICE_SKIN_GUIDE.structure, __变量: PRICE_SKIN_GUIDE.vars,
    __软限制: PRICE_SKIN_SOFT_LIMITS, __安全边界: PRICE_SKIN_GUIDE.limits,
  })
}
