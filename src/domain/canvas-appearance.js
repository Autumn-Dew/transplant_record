// 只有清单中的选择器和属性会写入画布。布局仍由价格表骨架和日报模板决定。
export const parts = {
  price: {
    '画布': '', '全部文字': '*', '背景遮罩': '.pr-overlay',
    '店铺信息栏': '.pr-shop-info', '店铺标签': '.pr-shop-label', '店铺内容': '.pr-shop-val',
    '分类卡片': '.pr-cat, .pr-ef-card', '分类标题栏': '.pr-cat-head, .pr-ef-card-head',
    '分类名称': '.pr-cat-name, .pr-ef-cat-name', '分类编号': '.pr-ef-cat',
    '表头': '.pr-table th', '项目行': '.pr-table td, .pr-ef-item',
    '偶数行': '.pr-table tr:nth-child(even) td, .pr-ef-item:nth-child(even)',
    '项目编号': '.pr-ef-no', '项目名称': 'td.pr-col-name, .pr-ef-nm',
    '价格栏': 'td.pr-col-price, .pr-ef-pr', '价格数字': '.pr-price, .pr-ef-amount',
    '区间价': '.pr-range, .pr-ef-range', '单位': '.pr-unit, .pr-ef-unit', '备注': 'td.pr-col-note, .pr-ef-note-text',
    '署名栏': '.pr-sign', '署名标记': '.pr-sign-mark', '署名文字': '.pr-sign-name',
    '顶部色带': '.pr-ef-rail', '十字标': '.pr-ef-cross', '角标': '.pr-ef-corner',
    '卡片装饰': '.pr-ef-card-deco', '正文装饰': '.pr-content',
  },
  report: {
    '画布': '', '全部文字': '*', '标题栏': '.rp-title-row', '标题': '.rp-title',
    '汇报人标签': '.rp-author-label', '汇报人': '.rp-author-name',
    '游戏页签': '.rp-game-tabs button', '当前游戏': '.rp-game-tabs button.active',
    '托管信息栏': '.rp-meta', '托管天数': '.rp-num', '日期': '.rp-date-sm',
    '卡片': '.rp-card', '卡片标题': '.rp-card-head', '卡片正文': '.rp-card-body',
    '任务行': '.rp-task-row', '偶数行': '.rp-task-row:nth-child(even)', '任务名称': '.rp-task-label',
    '输入框': '.rp-inp', '占位提示': '.rp-inp::placeholder', '倒计时': '.rp-cd-inp', '时间单位': '.rp-cd-unit',
    '状态文字': '.rp-radio', '选中状态': '.rp-radio:has(:checked)', '选框': '.rp-radio-box',
    '已选框': '.rp-radio input:checked + .rp-radio-box', '资源行': '.rp-res-row', '资源名称': '.rp-res-name',
    '计划与备注': '.rp-lines', '明日计划': '[data-kind="plan"] .rp-lines', '备注': '[data-kind="note"] .rp-lines',
    '截图': '.rp-img', '图片遮罩': '.rp-zone-dim', '分割线': '.rp-zone-line',
  },
}

export const words = {
  price: {
    name: '项目', price: '价格', note: '备注', currency: '计价符号', range: '区间分隔符',
    unit: '单位分隔符', empty: '空备注', prefix: '分类编号前缀', signature: '署名',
    head: '工单抬头', tag: '工单标记',
  },
  report: {
    titleTpl: '标题（支持 {sign}）', authorLabel: '汇报人标签', metaPrefix: '托管前缀',
    metaDaysSuffix: '天数后缀', metaClose: '日期后缀', metaSlash: '天数分隔符', metaDash: '日期分隔符',
    cardDaily: '日常', cardWeekly: '周常',
    cardResources: '今日获取资源', cardPlan: '明日计划', cardNote: '备注', cardShots: '截图',
    days: '倒计时单位', done: '完成', undone: '未完成', before: '变更前', after: '变更后', fill: '填写', resource: '资源名',
  },
}

export const palette = {
  price: {
    canvas: '画布', 'card-bg': '卡片', texture: '纹理', ink: '正文', 'ink-2': '次级文字',
    'ink-dim': '辅助文字', 'ink-soft': '弱化文字', rule: '分隔线', 'rule-soft': '细线',
    lime: '强调色', accent: '色带一', 'accent-2': '色带二', 'head-bg': '分类底色', 'head-fg': '分类文字',
    'no-bg': '编号底色', 'no-fg': '编号文字', 'price-bg': '价格底色', 'price-fg': '价格文字',
    'meta-bg': '店铺底色', 'meta-fg': '店铺文字', 'meta-edge': '店铺边框', overlay: '图片遮罩',
  },
  report: {
    canvas: '画布', ink: '正文', 'ink-dim': '辅助文字', 'title-bg': '标题底色', 'title-fg': '标题文字',
    'tab-edge': '页签边框', 'tab-fg': '页签文字', 'tab-on-bg': '当前页签', 'tab-on-fg': '选中文字',
    'card-bg': '卡片', 'card-edge': '卡片边框', 'head-bg': '卡片标题底色', 'head-fg': '卡片标题文字',
    'head-rule': '标题分隔线', 'meta-bg': '信息栏', 'meta-fg': '信息文字', 'meta-edge': '信息边框',
    'meta-bar': '信息色条', 'inp-bg': '输入底色', 'inp-fg': '输入文字', 'inp-edge': '输入边框',
    radio: '选框', 'radio-checked': '已选框', accent: '强调色', 'row-rule': '行分隔线',
    'row-alt': '行底色', 'img-edge': '截图边框', 'btn-edge': '按钮边框', 'btn-on-bg': '按钮底色', 'btn-on-fg': '按钮文字',
  },
}

// 类型为 color 的字段也接受带透明度的 CSS 颜色。
export const properties = {
  color: ['文字颜色', 'color'], 'background-color': ['背景颜色', 'color'],
  'font-family': ['字体', '微软雅黑, sans-serif'], 'font-size': ['字号', '14px'],
  'font-weight': ['字重', '700'], 'font-style': ['字形', 'italic'], 'letter-spacing': ['字距', '1px'],
  'text-decoration': ['文字装饰', 'underline'], 'text-shadow': ['文字阴影', '1px 1px 2px #0003'],
  'border-color': ['边框颜色', 'color'], 'border-style': ['边框样式', 'dashed'],
  'border-radius': ['圆角', '6px'], 'box-shadow': ['阴影与描边', 'inset 0 0 0 2px #333'],
  opacity: ['不透明度', '0 到 1'], 'background-image': ['渐变与纹理', 'linear-gradient(90deg, #fff, #def)'],
  'background-size': ['纹理尺寸', '20px 20px'], 'background-position': ['底图取景', 'center'],
  'background-repeat': ['纹理重复', 'no-repeat'], 'background-blend-mode': ['背景混合', 'multiply'],
  'text-transform': ['英文大小写', 'uppercase'], 'font-variant-numeric': ['数字样式', 'tabular-nums'],
  'text-decoration-color': ['装饰线颜色', 'color'], 'outline': ['外描边', '1px solid #999'],
  'outline-offset': ['描边偏移', '-1px'], 'content': ['装饰文字', '仅用于前后装饰'],
}

export function variable(kind, name) {
  return (kind === 'price' ? '--pr-' : '--rt-') + name
}

export function validValue(prop, value) {
  if (typeof value !== 'string' || value.length > 320) return false
  if (prop === 'content') return true
  if (!Object.hasOwn(properties, prop) || /[;{}\\@!]|\/\*|(?:url|image-set|var|attr)\s*\(/i.test(value)) return false
  if (prop === 'background-image' && !/^(none|(?:repeating-)?(?:linear|radial|conic)-gradient\()/i.test(value)) return false
  return typeof CSS === 'undefined' || CSS.supports(prop, value)
}

// 每项使用稳定的字段名。导入时忽略未知字段，不接受自定义选择器和布局属性。
export function normalizeLook(kind, raw) {
  const result = {}
  if (!raw || typeof raw !== 'object') return result
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value !== 'string' || value.length > 320) continue
    const [group, name, pseudo, prop, path] = key.split('/')
    if (group === 'text' && Object.hasOwn(words[kind], name) && key === 'text/' + name) result[key] = value
    if (group === 'color' && Object.hasOwn(palette[kind], name) && key === 'color/' + name && validValue('color', value)) result[key] = value
    if (group === 'part' && Object.hasOwn(parts[kind], name) && ['', 'before', 'after'].includes(pseudo)
      && key === ['part', name, pseudo, prop].join('/') + (path ? '/' + path : '')
      && (!path || /^[1-9]\d{0,3}(?:\.[1-9]\d{0,3}){0,19}$/.test(path))
      && Object.hasOwn(properties, prop)
      && (prop !== 'content' || pseudo) && validValue(prop, value)) result[key] = value
  }
  return result
}

const quoted = value => JSON.stringify(value).replace(/[{}]/g, c => c === '{' ? '\\7b ' : '\\7d ')

export function lookCss(kind, settings, root) {
  const rules = []
  const components = []
  const positions = []
  const classic = {
    'card-bg': ['.pr-cat', 'background-color'], 'price-bg': ['td.pr-col-price', 'background-color'],
    'price-fg': ['td.pr-col-price', 'color'], 'ink-2': ['td.pr-col-note', 'color'],
    'ink-dim': ['.pr-table th', 'color'], rule: ['.pr-cat', 'border-color'],
    'rule-soft': ['.pr-table td', 'border-color'],
  }
  for (const [key, value] of Object.entries(settings)) {
    const [group, name, pseudo, prop, path] = key.split('/')
    if (group === 'color') {
      rules.push(root + '{' + variable(kind, name) + ':' + value + '!important}')
      if (kind === 'price' && classic[name]) {
        const [target, property] = classic[name]
        rules.push(root + ' :where(' + target + '){' + property + ':' + value + '!important}')
      }
      // 内置背景通常是渐变，需同时覆盖底层色和渐变。
      if (kind === 'report' && name === 'canvas') rules.unshift(root + '{background:' + value + '!important}')
    } else if (group === 'text' && kind === 'price' && ['head', 'tag'].includes(name)) {
      rules.push(root + '{--pr-deco-' + name + ':' + quoted(value) + '!important}')
    } else if (group === 'part') {
      const target = parts[kind][name]
      const suffix = pseudo ? '::' + pseudo : ''
      const selectors = path
        ? [root + path.split('.').map(i => ' > :nth-child(' + i + ')').join('') + suffix]
        : target.split(', ').map(s => root + (s ? ' ' + s.trim() : '') + suffix)
      const declaration = selectors.join(',') + '{' + prop + ':' + (prop === 'content' ? quoted(value) : value) + '!important}'
      if (path) positions.push(declaration)
      else components.push(declaration)
    }
  }
  return [...rules, ...components, ...positions].join('\n')
}
