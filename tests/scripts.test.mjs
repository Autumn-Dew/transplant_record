// 话术速查：模板 + 预览两个框；价目作为 {price_list} 变量交给模板摆布
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const page = readFileSync(join(ROOT, 'src/views/ScriptPage.vue'), 'utf8')
const app = readFileSync(join(ROOT, 'src/App.vue'), 'utf8')

globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}

const S = await import('../src/data/scripts.js')

test('项目片段：项目名 + 价格连写，没价格就只出名字', () => {
  assert.equal(S.projectSnippet({ name: '丰碑留名·刻影', price: 60 }), '丰碑留名·刻影60r')
  assert.equal(S.projectSnippet({ name: '面议项目', price: '' }), '面议项目')
  assert.equal(S.projectSnippet(null), '')
})

test('价目段：与「价格一览 → 复制文案」同一格式', () => {
  const block = S.buildPriceBlock('终末地', [
    { name: '托管', items: [
      { name: '普托', price: 60, unit: '月', note: '理智清理+基建收菜' },
      { name: '全收集', price: '', note: '面议项' },
      { name: '区间价', price: 200, priceMax: 260 },
    ] },
    { name: '空分类', items: [] },
  ])
  assert.equal(
    block,
    '【终末地】\n\n◆ 托管\n· 普托 60/月（理智清理+基建收菜）\n· 全收集 面议（面议项）\n· 区间价 200~260',
    '游戏名 / ◆ 分类 / · 项目 价格（备注）；空分类跳过',
  )
  assert.equal(S.buildPriceBlock('X', []), '', '没有条目返回空串')
})

test('模板变量：已知替换、未知保留、空值保留占位', () => {
  const ctx = S.scriptContext({
    gameName: '终末地',
    service: { name: '普托', price: 60, unit: '月', note: '日常' },
    sign: '秋の露',
    link: 'http://x',
    games: '终末地 | 明日方舟',
    qq: '123',
    wechat: 'wx',
    priceList: '【终末地】\n◆ 托管\n· 普托 60/月',
  })
  assert.equal(
    S.fillScript('{service}{price}r，{sign}～{qq}/{wechat}/{link}/可接{games}', ctx),
    '普托60r，秋の露～123/wx/http://x/可接终末地 | 明日方舟',
  )
  // 价目段作为变量插进模板
  assert.equal(S.fillScript('前\n{price_list}\n后', ctx), '前\n【终末地】\n◆ 托管\n· 普托 60/月\n后')
  // 写错的变量、空值都原样保留
  assert.equal(S.fillScript('{nope}{link}', S.scriptContext({})), '{nope}{link}')
  // 全量价目也能插
  assert.equal(S.fillScript('{price_list_all}', S.scriptContext({ priceListAll: 'A\n\nB' })), 'A\n\nB')
})

test('模板与基础信息：读写往返', () => {
  localStorage.clear()
  assert.equal(S.readTemplate(), '', '默认没有模板（不预置文案）')
  S.writeTemplate('{service}{price}r，板板好')
  assert.equal(S.readTemplate(), '{service}{price}r，板板好')

  assert.equal(S.readScriptLink(), '')
  S.writeScriptLink('http://t.cn/AXHX86a9')
  assert.equal(S.readScriptLink(), 'http://t.cn/AXHX86a9')

  assert.deepEqual(S.readContact(), { qq: '', wechat: '' })
  S.writeContact({ qq: '123456', wechat: 'qiulu' })
  assert.deepEqual(S.readContact(), { qq: '123456', wechat: 'qiulu' })
})

test('快捷按钮：自定义文本 + 变量，存什么列什么', () => {
  localStorage.clear()
  assert.deepEqual(S.readButtons(), [], '默认没有快捷按钮')
  const saved = S.writeButtons([
    { title: '开场', body: '，板板好这里{sign}～可接{games}' },
    { title: '', body: '' },
    null, 'x', 3,
  ])
  assert.equal(saved.length, 1, '非法项被过滤')
  assert.equal(saved[0].title, '开场')
  assert.match(saved[0].body, /\{sign\}/, '变量原样保留（插入模板后才由项目决定取值）')
  assert.ok(saved[0].id, '自动生成 id')
  assert.equal(S.readButtons()[0].title, '开场', '能原样读回')
})

test('价目段不含停用项目（分类里全停用就整段跳过）', () => {
  const out = S.buildPriceBlock('终末地', [
    {
      name: '托管',
      items: [
        { name: '普托', price: 60, unit: '月' },
        { name: '私单', price: 999, enabled: false },
      ],
    },
    { name: '全停', items: [{ name: 'X', price: 1, enabled: false }] },
  ])
  assert.match(out, /普托 60\/月/, '正常项目照旧')
  assert.equal(out.includes('私单'), false, '停用项目不进文案')
  assert.equal(out.includes('全停'), false, '分类里全停用 → 整段不出现')
  assert.equal(out.includes('999'), false, '停用项目的价格也不漏出来')
})

test('价目段同时跳过「隐藏」和「停用」的项目与分类', () => {
  const out = S.buildPriceBlock('终末地', [
    {
      name: '托管',
      items: [
        { name: '普托', price: 60 },
        { name: '隐藏项', price: 20, hidden: true },
        { name: '停用项', price: 30, enabled: false },
      ],
    },
    { name: '隐藏分类', hidden: true, items: [{ name: '分类里的项', price: 1 }] },
  ])
  assert.match(out, /普托 60/, '正常项目照旧')
  for (const bad of ['隐藏项', '停用项', '隐藏分类', '分类里的项']) {
    assert.equal(out.includes(bad), false, bad + ' 不该出现在文案里')
  }
})

test('页面形态：左栏项目 + 右栏「模板 / 预览」两个框，抽屉只有基础信息', () => {
  assert.match(app, /key: 'scripts',\s*\n\s*label: '话术速查'/, '侧栏有话术速查')
  assert.match(app, /scripts: ScriptPage/, '页面映射已注册')

  // 左栏：游戏按钮 + 按类别分行
  assert.match(page, /v-for="g in gameGroups"/, '游戏用按钮区分')
  assert.match(page, /class="sc-game-btn"/)
  assert.match(page, /v-for="c in visibleCats"/, '项目按类别分行')
  assert.match(page, /@click="pickProject\(activeGroup, s\)"/, '点项目只切换取值，不改文本')
  assert.equal(/filter\(s => s\.enabled/.test(page), false, '不按 enabled 过滤项目')
  assert.equal(/usableGames/.test(page), false, '不能用 usableGames')
  assert.match(page, /grid-template-columns:\s*clamp\(300px, 32%, 460px\)/, '左栏随窗口调整')
  assert.match(page, /v-model="projectFilter"/, '支持搜索分类和项目')
  assert.match(page, /watch\(activeGameId, .*projectFilter.value = ''/, '切换游戏重置搜索')
  // 两栏共同填满标题下方的剩余空间，不写死顶栏高度。
  assert.match(page, /align-items: stretch/, '两栏拉满同一行高')
  assert.match(page, /\.sc-layout \{[^}]*flex: 1; min-height: 0; display: grid;/)

  // 右栏：模板（可写）+ 预览（只读），预览在上
  assert.match(page, /v-model="template"/, '模板框')
  assert.match(page, /class="sc-preview"/, '预览框')
  assert.match(page, /previewText = computed\(\(\) => fillScript\(template\.value, ctx\.value\)\)/, '预览 = 模板填变量')
  assert.match(page, /copyText\(text\)/, '复制预览内容')
  assert.ok(page.indexOf('class="sc-preview"') < page.indexOf('v-model="template"'), '预览在模板之前（位置互换）')

  // 快捷按钮：自定义文本 + 变量，编辑 / 删除都在「按钮管理」窗口里
  assert.match(page, /class="sc-qbtn"/, '快捷按钮')
  assert.match(page, /@click="insertButton\(b\)"/, '点一下插进模板')
  assert.match(page, /@click="openBtnManager"/, '入口叫按钮管理')
  assert.match(page, />按钮管理</, '窗口标题 / 按钮文案是「按钮管理」')
  assert.match(page, /class="sc-btn-manage-item"/, '管理窗口里有按钮列表')
  assert.match(page, /@click="editButton\(b\)"/, '列表里能编辑')
  assert.match(page, /@click="removeButton\(b\)"/, '列表里能删除')
  assert.equal(/sc-qbtn-edit|sc-qbtn-del/.test(page), false, '按钮上不再挂编辑 / 删除小图标')
  assert.match(page, /v-model="btnDraft\.body"/, '按钮文本可编辑')
  assert.match(page, /appendVarToButton\(v\)/, '编辑按钮时能插变量')
  assert.match(page, /writeButtons\(/, '按钮落盘')
  // 变量格子带说明 + 插到光标处
  assert.match(page, /class="sc-var-cell"/, '变量格子')
  assert.match(page, /\{\{ v\.label \}\}/, '每个变量都带说明文字')
  assert.match(page, /:title="'例：' \+ v\.sample"/, '悬停显示示例值')
  assert.match(page, /setSelectionRange\(pos, pos\)/, '变量插到光标处')
  // 快捷按钮弹窗的文本框要撑满宽度（没写 flex 时会被标签挤成 153px）
  assert.match(page, /\.sc-btn-textarea \{[\s\S]{0,120}flex: 1; min-width: 0;/, '文本框撑满标签右侧宽度')
  assert.match(page, /\.sc-btn-popup \.sc-var-grid \{ grid-template-columns: repeat\(2/, '变量格子两列一排')
  // 两个侧边窗口：字段标题都在输入框上面
  assert.match(
    page,
    /\.sc-drawer \.sc-field,\s*\n\.sc-btn-popup \.sc-field \{\s*\n\s*flex-direction: column/,
    '设置抽屉与快捷按钮弹窗的字段标题移到上面',
  )
  // 常用的名称和正文相邻，变量紧跟正文，避免编辑时反复上下滚动。
  const nameAt = page.indexOf('v-model="btnDraft.title"')
  const varAt = page.indexOf('@click="appendVarToButton(v)"')
  const bodyAt = page.indexOf('class="sc-textarea sc-btn-textarea"')
  assert.ok(nameAt > 0 && nameAt < bodyAt && bodyAt < varAt, '按钮名称、正文、变量按编辑顺序排列')
  assert.match(page, /@click="editButton\(b, true\)"/)
  assert.match(page, /if \(!canDiscardButton\(\)\) return/)

  // 抽屉只剩信誉链接 + QQ / 微信
  assert.match(page, /class="edit-popup pd-popup sc-drawer"/)
  assert.match(page, /class="sc-link-inp"/, '信誉链接')
  assert.match(page, /v-model="contact\.qq"/, 'QQ')
  assert.match(page, /v-model="contact\.wechat"/, '微信')
  // 之前那套「套话列表 / 套话编辑 / 价目格式 / 前言结语」全部清掉
  assert.equal(/sc-tpl-btn/.test(page), false, '不再有套话按钮列表')
  assert.equal(/sc-custom-list/.test(page), false, '不再有自定义套话清单')
  assert.equal(/priceFormat/.test(page), false, '不再有价目格式编辑')
  assert.equal(/priceHead|priceTail/.test(page), false, '不再有价目前言/结语')
  assert.equal(/sc-block-hint|sc-quote-hint/.test(page), false, '主页面不放提示文字')

  // 两个框：模板 textarea + 快捷按钮编辑弹窗（共两个 textarea）
  assert.equal((page.match(/<textarea/g) || []).length, 2, '模板 + 快捷按钮编辑，共两个 textarea')
  assert.match(page, /\.sc-main \{[^}]*grid-template-rows: auto minmax\(172px, 1fr\)/, '多余空间给预览')
  assert.match(page, /\.sc-preview \{[^}]*overflow: auto/, '长话术可滚动')
  assert.match(page, /\.sc-editor \.sc-textarea \{[^}]*resize: vertical/, '模板可手动增高')
})
