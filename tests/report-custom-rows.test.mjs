// 自定义卡片的行类型 + 「今日获取资源」的单一数据来源
//
// 1) 资源行曾经有两条写入链路：hydrateResources（草稿 / 预设 + 运行时数值）
//    和 resetResourcesForGame（内置预设）。切到自建游戏时后者拿到的是空预设，
//    会把前者读出来的资源项覆盖成空 —— 表现为「新游戏的资源行要动一下别的才出现」。
// 2) 自定义卡片的行以前只有「按钮 / 文本」两档，内置任务项却有五种。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const sheet = readFileSync(join(ROOT, 'src/components/ReportSheet.vue'), 'utf8')
const panel = readFileSync(join(ROOT, 'src/components/ReportTemplatePanel.vue'), 'utf8')
// 断言看「代码」，不看注释 —— 注释里会提到被删掉的旧实现名
const stripComments = (s) => s
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^[ \t]*\/\/.*$/gm, '')
const sheetCode = stripComments(sheet)
const panelCode = stripComments(panel)

globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}
const { normalizeReportLayout, ROW_KINDS, moveReportItem, customKey, newCustomLine } = await import('../src/domain/report-layout.js')
const { readReportDrafts, writeReportDrafts } = await import('../src/data/report-draft.js')

test('资源行只有一个数据来源（切游戏不会被空预设覆盖）', () => {
  assert.equal(
    /resetResourcesForGame/.test(sheetCode),
    false,
    'resetResourcesForGame 已删除，资源项只由 hydrateResources 负责',
  )
  assert.equal(
    /defaultResourceLabels/.test(sheetCode),
    false,
    'defaultResourceLabels 一并删除',
  )
  // 切游戏的 watch 不再抢写资源列表
  assert.equal(
    /watch\(reportGame, \(game\) => \{\s*const roll/.test(sheetCode),
    false,
    'watch(reportGame) 里不再重建资源项',
  )
  // hydrateResources 保留 roll 兜底（选中项目时带出上次数值）
  const at = sheetCode.indexOf('function hydrateResources')
  const body = sheetCode.slice(at, sheetCode.indexOf('\n}', at))
  assert.match(body, /loadRoll\(\)/, 'hydrateResources 里要有旧机制 roll 兜底')
})

test('自定义卡片的行保持五种类型（数据层）', () => {
  assert.deepEqual(ROW_KINDS, ['check', 'text', 'countdown', 'oneshot', 'roll'])
  const layout = normalizeReportLayout([
    {
      id: 'c1',
      kind: 'custom',
      title: '测试卡',
      lines: [
        { label: '按钮', kind: 'check' },
        { label: '文本', kind: 'text' },
        { label: '计时', kind: 'countdown', base: 3, baseDate: '2026-01-01' },
        { label: '单次', kind: 'oneshot' },
        { label: '顺延', kind: 'roll' },
      ],
    },
  ])
  const card = layout.find(c => c.id === 'c1')
  assert.ok(card, '自定义卡片要被保留')
  assert.deepEqual(card.lines.map(l => l.kind), ROW_KINDS, '五种类型都要原样保留')
})

test('模板面板：自定义行通过下拉菜单直接选择全部五种类型', () => {
  assert.match(panelCode, /<select class="tpl-btn row-type"[^>]*@change="setLine\(card\.id, li, 'kind', \$event\.target\.value\)"/)
  const at = panelCode.indexOf('function setLine')
  const body = panelCode.slice(at, panelCode.indexOf('\n}', at))
  assert.match(body, /ROW_KINDS\.includes\(value\)/, 'setLine 要接受全部五种类型')
  assert.equal(
    /value === 'text' \? 'text' : 'check'/.test(panelCode),
    false,
    '旧的两档写死逻辑要清掉（setLine 与 setRowKind 两处）',
  )
  assert.match(panel, /<option v-for="kind in ROW_KINDS"[^>]*:value="kind">\{\{ ROW_KIND_LABEL\[kind\] \}\}/)
})

test('模板排序保留旧草稿的值索引、同名行和隐藏状态，重载后仍有效', () => {
  const layout = normalizeReportLayout([{ id: 'c1', lines: [
    { label: '同名', kind: 'text' }, { label: '同名', kind: 'text', visible: false },
    { label: '剩余', kind: 'countdown', base: 8, baseDate: '2026-01-01' },
  ] }])
  const card = layout.find(c => c.id === 'c1')
  const original = card.lines
  card.lines = moveReportItem(original, 0, 2)
  assert.equal(customKey(card, 2), '__custom:c1#0')
  assert.equal(original[0], card.lines[2])
  card.lines.push(newCustomLine())
  writeReportDrafts({ ak: { layout, daily: moveReportItem(['一', '二'], 1, 0), resources: ['a', 'b'] } })
  const { ak } = readReportDrafts()
  assert.deepEqual(ak.daily.map(line => line.label), ['二', '一'])
  const restored = ak.layout.find(c => c.id === 'c1')
  assert.equal(restored.lines[0].visible, false)
  assert.equal(restored.lines[1].base, 8)
  assert.equal(restored.lines.length, 4)
  assert.deepEqual(restored.lines.map((_, i) => customKey(restored, i)),
    ['__custom:c1#1', '__custom:c1#2', '__custom:c1#0', customKey(card, 3)])
  assert.equal(new Set(restored.lines.map(l => l.lineId)).size, 4)
  for (const [from, to] of [[-1, 1], [1, 4], [0, 0], [1.5, 0]]) {
    assert.equal(moveReportItem(original, from, to), original)
  }
})

test('画布：自定义卡片渲染计时 / 单次 / 顺延三种行', () => {
  assert.match(sheet, /function customCountdown/)
  assert.match(sheet, /function setCustomCountdown/)
  assert.match(sheet, /function customRoll/)
  assert.match(sheet, /function setCustomRoll/)
  assert.match(sheet, /function customOneshot/)
  assert.match(sheet, /function setCustomOneshot/)

  // 模板里三种分支都在，且都挂在 customKey 上
  const at = sheet.indexOf('<!-- 自定义卡片：标题 + 可增删的条目行')
  const block = sheet.slice(at, sheet.indexOf('</template>\n          </div>', at))
  assert.match(block, /line\.kind === 'countdown'/, '计时分支')
  assert.match(block, /line\.kind === 'roll'/, '顺延分支')
  assert.match(block, /line\.kind === 'oneshot'/, '单次分支')
  assert.match(block, /setCustomCountdown\(card, i,/)
  assert.match(block, /setCustomRoll\(card, i,/)
  assert.match(block, /setCustomOneshot\(card, i,/)
})
