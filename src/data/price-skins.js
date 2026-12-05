// ═══════════════════════════════════════════════════════════════════
// 价格一览的画布皮肤包（导入的 JSON）
//
// 与「每日汇报皮肤包」同一套思路，但作用于价格画布（.pr-wrap）：
//   · 一份包 = 内容主题 + 画布背景（两者都可选，至少给一个）
//   · 主题附带 base：选一套骨架（classic 原版表格 / endfield 终末地卡片），
//     皮肤自己只改配色 / 字体 / 装饰，不重排结构 —— 导出（html2canvas）才可靠
//   · CSS 的作用域由 scopeSkinCss 扫描加前缀（复用日报那份实现）
//
// 存储：tr-price-skins（数组，可多条）；当前选择仍存在 tr-price-theme
// （classic / endfield / skin-<id>），与业务数据 tr-prices 完全无关。
// ═══════════════════════════════════════════════════════════════════

import { readJSON, writeJSON } from './storage.js'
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
    '圆角改不了：项目有一条全局契约（html body #app * { border-radius: 0 !important }），全站一律直角。',
    '不要改：宽高 / padding / margin / font-size —— 画布按固定尺寸导出。',
    '不要用：position: fixed / sticky、display: grid、clip-path —— html2canvas 导出会错位或丢内容。',
    '正文不会被背景盖住（软保护）：.pr-content 的层级默认高于背景层与伪元素；',
    '        这是默认值而不是 !important —— 确实要把背景压到正文上，自己写 z-index 也能做到。',
    '骨架由 theme.base 决定（classic 表格 / endfield 卡片），皮肤只负责配色，不重排结构。',
  ],
}

/**
 * 软限制：这些不是硬规则，是「建议别这么做」——
 * 做了不会报错，但导出或可读性会打折。放在示例的 __软限制 里给作者看。
 */
export const PRICE_SKIN_SOFT_LIMITS = [
  '正文默认压在背景之上（.pr-content 层级更高）。这是默认值、不是 !important —— 你要把背景盖到正文上也能做到，但导出后表格会看不清，不建议。',
  '价格列 .pr-ef-pr 是固定 84px、名称列宽度由 JS 量出来后写进 --pr-ef-nm-w：别给这两列写死宽度，会挤掉说明列。',
  '导出的 PNG 底色取 --pr-canvas：不建议设成透明，否则导出的图背景是空的。',
  '皮肤规则的特异性已经比内置高一档（三连类），一般不用写 !important；写了会让用户之后切主题更难覆盖。',
  '--pr-deco-head / --pr-deco-tag 必须保持「带引号的字符串」，写错会退化成空字符串，那行装饰文字直接消失。',
  '圆角被全局契约锁成直角（html body #app * { border-radius: 0 !important }），写圆角不生效。',
  '骨架（表格 / 卡片）由 theme.base 决定，不要试图用 CSS 把表格改成卡片：导出走 html2canvas，重排结构很容易错位。',
]

/**
 * 「下载示例」用的完整示例包：**整个画布能改的地方都示范一遍**。
 * 它不进内置列表（内置的只有终末地那套），纯粹是一份可改可跑的模板。
 */
export function buildPriceSkinExample() {
  const themeCss = [
    '/* ══════════════════════════════════════════════════════════════',
    '   价格一览皮肤 · 全画布改造示例',
    '   改法：① 改下面的变量（颜色 / 字体 / 色块 / 装饰文字）',
    '         ② 需要额外装饰时，在变量后面追加选择器规则',
    '   骨架：theme.base = endfield（卡片）或 classic（表格）',
    '   ══════════════════════════════════════════════════════════════ */',
    ':scope {',
    '  /* ── 画布 ── */',
    '  --pr-canvas: #FFF6E9;            /* 画布底色（导出 PNG 的底色也取它） */',
    '  --pr-card-bg: #FFFFFF;           /* 卡片 / 分类承载面 */',
    '  --pr-texture: rgba(255, 160, 0, 0.18);  /* 画布网格线（endfield 骨架才有） */',
    '',
    '  /* ── 字体 ── */',
    '  --pr-font-ui: "Microsoft YaHei", "PingFang SC", sans-serif;   /* 名称 / 说明 */',
    '  --pr-font-mono: "Cascadia Code", Consolas, monospace;         /* 编号 / 金额 / 表头 */',
    '',
    '  /* ── 文字与线条 ── */',
    '  --pr-ink: #1A1A1A;               /* 主要文字与线条 */',
    '  --pr-ink-2: #5A4A3A;             /* 次级文字（说明 / 备注） */',
    '  --pr-ink-dim: #8A7860;           /* 表头、单位这类弱信息 */',
    '  --pr-ink-soft: #B8A78C;          /* 编号、角标这类最浅的字 */',
    '  --pr-rule: #FFA000;              /* 实线（分类框 / 行分隔） */',
    '  --pr-rule-soft: #FFE2B0;         /* 虚线 / 更浅的分隔 */',
    '',
    '  /* ── 强调色 ── */',
    '  --pr-lime: #FF3E8A;              /* 卡片左条 / 角块 / 价格右竖线 */',
    '  --pr-accent: #FF8A00;            /* 顶边三色条第一段 */',
    '  --pr-accent-2: #7C3AED;          /* 顶边三色条第三段 */',
    '',
    '  /* ── 色块（想做色块条就改这些）── */',
    '  --pr-head-bg: #FF3E8A;           /* 分类头 / 卡片头底色 */',
    '  --pr-head-fg: #FFFFFF;           /* 分类头 / 卡片头文字 */',
    '  --pr-no-bg: #7C3AED;             /* 编号列底色 */',
    '  --pr-no-fg: #FFFFFF;             /* 编号列文字 */',
    '  --pr-price-bg: #1A1A1A;          /* 价格列底色 */',
    '  --pr-price-fg: #FFD84D;          /* 价格列文字 */',
    '  --pr-meta-bg: #FFD84D;           /* 店铺信息条底色 */',
    '  --pr-meta-fg: #1A1A1A;           /* 店铺信息条文字 */',
    '  --pr-meta-edge: #1A1A1A;         /* 店铺信息条边框 */',
    '  --pr-overlay: rgba(255, 246, 233, 0.78);  /* 画布背景图的蒙版色 */',
    '',
    '  /* ── 装饰文字（值是带引号的字符串，换文案就改这里）── */',
    "  --pr-deco-head: '// TAYII HANDBOOK / 塔卫二手册　·　NO.007';",
    "  --pr-deco-tag: '// ARCHIVE / NO.007';",
    '}',
    '',
    '/* ══════════ 以下是「额外装饰」的示范，删掉也不影响变量生效 ══════════ */',
    '',
    '/* ① 画布内框：伪元素默认压在正文之下，盖不住表格与卡片 */',
    ":scope::before {",
    "  content: '';",
    '  position: absolute;',
    '  inset: 12px;',
    '  border: 4px solid #FFA000;',
    '  pointer-events: none;',
    '}',
    '',
    '/* ② 分类卡片：粗描边 + 硬投影（直角，圆角改了也不生效） */',
    '.pr-ef-card {',
    '  border: 3px solid var(--pr-ink);',
    '  box-shadow: 7px 7px 0 var(--pr-accent);',
    '}',
    '',
    '/* ③ 卡片头：底色与字色已在变量里，这里只补下边框与字距 */',
    '.pr-ef-card-head {',
    '  border-bottom: 3px solid var(--pr-ink);',
    '  letter-spacing: 2px;',
    '}',
    '',
    '/* ④ 编号 / 价格：色块来自变量，这里补内边距让色块不贴字 */',
    '.pr-ef-no { padding: 0 5px; font-weight: 800; }',
    '.pr-ef-pr { padding: 0 7px; font-weight: 800; }',
    '',
    '/* ⑤ 行分隔线 + 名称字重 */',
    '.pr-ef-item { border-bottom: 1px dashed rgba(255, 160, 0, 0.55); }',
    '.pr-ef-nm { font-weight: 800; letter-spacing: 0.02em; }',
    '.pr-ef-note { font-style: normal; }',
    '',
    '/* ⑥ 店铺信息条：底色 / 边框在变量里，这里补字重 */',
    '.pr-shop-label { font-weight: 800; }',
    '.pr-shop-val { font-weight: 900; }',
    '',
    '/* ⑦ 右下角署名 */',
    '.pr-sign-name { font-weight: 800; letter-spacing: 0.08em; }',
    '',
    '/* ⑧ 原版骨架（base=classic）时可用这些选择器：',
    '   .pr-cat / .pr-cat-head / .pr-cat-name / table.pr-table',
    '   th.pr-col-name / th.pr-col-price / th.pr-col-note',
    '   .pr-price / .pr-range / .pr-unit',
    '   它们在两套骨架里都存在，只是 classic 下才渲染。 */',
  ].join('\n')

  const bgCss = [
    '/* 画布底层：底色 + 点阵纸纹 + 内框（伪元素默认在正文之下，不会挡字） */',
    ':scope {',
    '  background-color: var(--pr-canvas);',
    '  background-image: radial-gradient(circle at 12px 12px, rgba(255, 160, 0, 0.16) 0 2.5px, transparent 2.5px);',
    '  background-size: 24px 24px;',
    '  background-repeat: repeat;',
    '}',
    ':scope::before {',
    "  content: '';",
    '  position: absolute;',
    '  inset: 12px;',
    '  border: 4px solid #FFA000;',
    '  pointer-events: none;',
    '}',
  ].join('\n')

  return {
    type: PRICE_SKIN_TYPE,
    version: 1,
    name: '示例 · 全画布改造',
    __说明: '这是一份「整个画布能改什么」的示例：变量、色块、字体、装饰文字、额外装饰都示范了一遍。改完直接导入即可。导入入口：价格一览 → 皮肤 → 导入皮肤。',
    __画布结构: PRICE_SKIN_GUIDE.structure,
    __变量: PRICE_SKIN_GUIDE.vars,
    __软限制: PRICE_SKIN_SOFT_LIMITS,
    __安全边界: PRICE_SKIN_GUIDE.limits,
    theme: {
      label: '示例 · 全画布改造',
      base: 'endfield',
      tone: 'light',
      css: themeCss,
    },
    background: {
      label: '示例背景',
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
  const themeCss = cssOf(theme)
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
      theme: theme ? { label: str(theme.label, 40) || name, base, tone: (theme.tone === 'dark' ? 'dark' : 'light'), css: themeCss } : null,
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
  try { writeJSON(PRICE_SKIN_KEY, next) } catch { /* 存储失败不影响当前会话 */ }
  return next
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
