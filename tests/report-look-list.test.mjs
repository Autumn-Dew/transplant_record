// 外观列表：内置主题 / 背景也能从列表里移除，并且能一键恢复
//
// 规则：
//   · 只影响「外观」面板里的候选列表，主题与背景本身的数据不动；
//   · 移除正在用的那一套 → 回落到经典主题 / 纯白背景；
//   · 导入的皮肤走原来的真删除（removeSkin），不受这里影响；
//   · 存的只是内置 id 数组，非法 id（classic / skin-* / 空）一律过滤掉。
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const sheet = readFileSync(join(ROOT, 'src/components/ReportSheet.vue'), 'utf8')

globalThis.localStorage = {
  _s: new Map(),
  getItem(k) { return this._s.has(k) ? this._s.get(k) : null },
  setItem(k, v) { this._s.set(k, String(v)) },
  removeItem(k) { this._s.delete(k) },
  clear() { this._s.clear() },
  key(i) { return [...this._s.keys()][i] },
  get length() { return this._s.size },
}

const themes = await import('../src/data/report-themes.js')
const bgs = await import('../src/data/report-backgrounds.js')

test('内置主题：写进去的只保留合法内置 id，可清空恢复', () => {
  localStorage.clear()
  assert.deepEqual(themes.readHiddenReportThemes(), [], '默认没有移除任何主题')
  const id = themes.REPORT_THEMES[0].id
  const saved = themes.writeHiddenReportThemes([id, id, 'classic', 'skin-abc', '', null])
  assert.deepEqual(saved, [id], '去重 + 过滤掉经典 / 皮肤 / 空值')
  assert.deepEqual(themes.readHiddenReportThemes(), [id], '能原样读回')
  assert.deepEqual(themes.writeHiddenReportThemes([]), [], '清空 = 恢复列表')
  assert.deepEqual(themes.readHiddenReportThemes(), [])
})

test('内置背景：同一套语义', () => {
  localStorage.clear()
  const id = bgs.REPORT_BACKGROUNDS[0].id
  assert.deepEqual(bgs.writeHiddenReportBgs([id, 'skin-x', 'pure-white']), [id])
  assert.deepEqual(bgs.readHiddenReportBgs(), [id])
  bgs.writeHiddenReportBgs([])
  assert.deepEqual(bgs.readHiddenReportBgs(), [])
})

test('列表渲染：候选列表会过滤掉被移除的内置项', () => {
  assert.match(sheet, /REPORT_THEMES\.filter\(t => !hiddenThemes\.value\.includes\(t\.id\)\)/)
  assert.match(sheet, /REPORT_BACKGROUNDS\.filter\(b => !hiddenBgs\.value\.includes\(b\.id\)\)/)
})

test('删除按钮对内置项也生效，且删掉正在用的那套会回落到经典', () => {
  // 不再只在导入皮肤上显示删除按钮
  assert.equal(/v-if="t\.skinId"/.test(sheet), false, '主题卡片的删除按钮不再只给皮肤')
  assert.equal(/v-if="b\.skinId"/.test(sheet), false, '背景卡片的删除按钮不再只给皮肤')
  assert.match(sheet, /@click\.stop="removeThemeItem\(t\)"/)
  assert.match(sheet, /@click\.stop="removeBgItem\(b\)"/)
  // 内置项：记进 hidden；皮肤：仍然真删除
  const themeFn = sheet.slice(sheet.indexOf('function removeThemeItem'), sheet.indexOf('function removeBgItem'))
  assert.match(themeFn, /if \(t\.skinId\) \{ removeSkin\(t\.skinId\); return \}/, '皮肤走真删除')
  assert.match(themeFn, /writeHiddenReportThemes/, '内置走「从列表移除」')
  assert.match(themeFn, /if \(reportThemeId\.value === t\.id\) setReportTheme\(CLASSIC_REPORT_THEME\.id\)/, '删掉在用的 → 回落经典')
  const bgFn = sheet.slice(sheet.indexOf('function removeBgItem'), sheet.indexOf('function restoreLookList'))
  assert.match(bgFn, /if \(reportBgId\.value === b\.id\) setReportBg\(CLASSIC_REPORT_BG\.id\)/, '删掉在用的 → 回落纯白')
})

test('面板里有「恢复列表」入口，只在真删过东西时出现', () => {
  assert.match(sheet, /function restoreLookList/)
  // 按钮本体（不是提示文案里提到的「恢复列表」）
  const at = sheet.indexOf('>恢复列表</button>')
  assert.ok(at > 0, '要有恢复按钮')
  const block = sheet.slice(Math.max(0, at - 500), at)
  assert.match(block, /v-if="hiddenThemes\.length \|\| hiddenBgs\.length"/, '没删过就不显示恢复按钮')
  assert.match(block, /@click="restoreLookList"/)
})
