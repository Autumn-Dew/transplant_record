// UI 冒烟测试：用 Electron 加载 dist 产物，逐页截图并做关键 DOM 断言
//
//   npm run ui:smoke          → 截图输出到系统临时目录（默认 <tmp>/tr-shots）
//
// 说明：
//   · 使用**独立 userData 目录**（<tmp>/tr-shots-userdata），绝不触碰用户的真实数据；
//   · 默认显示窗口。TR_HEADLESS=1 时在后台验证 DOM，不依赖截图做断言；
//   · 本脚本不加载 electron/main.js（因此 IPC handler 未注册，渲染进程会打印
//     "No handler registered for ..."，属预期噪音，已在断言中忽略）；
//   · 断言失败时进程以非 0 退出，可作为回归门禁。
const { app, BrowserWindow } = require('electron')
const path = require('path')
const fs = require('fs')
const os = require('os')

const ROOT = path.join(__dirname, '..')
const OUT = path.join(os.tmpdir(), 'tr-shots')
fs.mkdirSync(OUT, { recursive: true })
app.setPath('userData', path.join(os.tmpdir(), 'tr-shots-userdata'))
try { app.disableHardwareAcceleration() } catch {}

const sleep = ms => new Promise(r => setTimeout(r, ms))

// 写入「有真实感」的测试数据（含连续托管两期），仅在隔离的 userData 中生效
const SEED = `(() => {
  const d = (n) => { const t = new Date(); t.setDate(t.getDate() + n); const p = x => String(x).padStart(2,'0'); return t.getFullYear()+'-'+p(t.getMonth()+1)+'-'+p(t.getDate()) }
  const iso = (n) => { const t = new Date(); t.setDate(t.getDate() + n); return t.toISOString() }
  const games = [
    { id:'endfield', name:'终末地', short:'EF', order:1, enabled:true, archived:false, services:[
      { id:'ef1', name:'普托', price:30, unit:'月', note:'日常托管', enabled:true, order:1 },
      { id:'ef2', name:'当前版本全托', price:150, unit:'月', note:'', enabled:true, order:2 },
      { id:'ef3', name:'基建毕业', price:0, unit:'', note:'不含矿点', enabled:true, order:3 },
      { id:'ef4', name:'已停用项目', price:10, unit:'', note:'', enabled:false, order:4 } ] },
    { id:'ak', name:'明日方舟', short:'AK', order:2, enabled:true, archived:false, services:[
      { id:'ak1', name:'普托', price:30, unit:'月', note:'理智清理+基建收菜', enabled:true, order:1 },
      { id:'ak2', name:'精托', price:90, unit:'月', note:'', enabled:true, order:2 },
      { id:'ak3', name:'全托', price:150, unit:'月', note:'', enabled:true, order:3 } ] },
  ]
  localStorage.setItem('tr-games', JSON.stringify(games))
  const common = { account:'13800138000', password:'pw', wechatName:'老板A', preferredPlatform:'wechat', status:2, kind:'hosting', state:'active', schemaVersion:3 }
  const host = (s,e,pt) => ({ startDate:s, endDate:e, cycle:'month', cycleDays:30, plan:{mode:'daily',weekdays:[],timesPerDay:1}, plannedTimes:pt, completedTimes:0, skippedTimes:0, abnormalTimes:0, cancelledTimes:0, skippedDates:[] })
  localStorage.setItem('tr-accounts', JSON.stringify([
    Object.assign({}, common, { id:'p1', game:'endfield', gameName:'终末地', service:'普托', host:host(d(-9), d(20), 30),
      plannedTimes:30, createdAt:iso(-9), totalFee:100, actualFee:100, paidAt:d(-9), hostingChainId:'p1',
      locked:false, remainingDays:30, lastConfirmDate:d(-1), note:'老板很好说话', emailTag:'keep' }),
    Object.assign({}, common, { id:'p2', game:'endfield', gameName:'终末地', service:'普托', host:host(d(21), d(50), 30),
      plannedTimes:30, createdAt:iso(21), totalFee:100, actualFee:'', paidAt:d(0), hostingChainId:'p1', prevTaskId:'p1',
      locked:true, remainingDays:30, note:'' }),
    Object.assign({}, common, { id:'p3', account:'13900139000', wechatName:'老板B', game:'ak', gameName:'明日方舟', status:1, kind:'oneoff', state:'pending',
      service:'主线推图', plannedDate:d(0), plannedTimes:1, createdAt:iso(-2), totalFee:15, remainingDays:1, schemaVersion:3 }),
    Object.assign({}, common, { id:'p4', account:'13700137000', wechatName:'老板C', game:'ak', gameName:'明日方舟', service:'精托', host:host(d(-40), d(-11), 30),
      plannedTimes:30, completedTimes:30, createdAt:iso(-40), totalFee:90, actualFee:90, paidAt:d(-40), hostingChainId:'p4',
      state:'completed', status:0, remainingDays:0, archivedAt:iso(-5), archived:true }),
  ]))
  localStorage.setItem('tr-completions', JSON.stringify([
    { id:'c1', projectId:'p1', taskId:'p1', date:d(-1), completedDate:d(-1), plannedDate:d(-1), time:'21:00:00', game:'终末地', gameName:'终末地', service:'普托', account:'13800138000', displayName:'老板A', fee:100, totalFee:100, status:2, wasHosting:true, result:'done', content:'基建收菜完成', note:'', images:[], hostingChainId:'p1', periodStart:d(-9), periodEnd:d(20), chainStart:d(-9), chainEnd:d(50), chainDayIndex:9, chainRemainingDays:60 },
    { id:'c2', projectId:'p1', taskId:'p1', date:d(-2), completedDate:d(-2), plannedDate:d(-2), time:'20:30:00', game:'终末地', gameName:'终末地', service:'普托', account:'13800138000', displayName:'老板A', fee:100, status:2, wasHosting:true, result:'skipped', content:'', note:'账号异常', images:[], hostingChainId:'p1' },
    { id:'c3', projectId:'p4', taskId:'p4', date:d(-38), completedDate:d(-38), time:'19:00:00', game:'明日方舟', gameName:'明日方舟', service:'精托', account:'13700137000', displayName:'老板C', fee:90, status:0, wasHosting:true, result:'done', content:'', note:'', images:[] },
  ]))
  localStorage.setItem('tr-blueprints', JSON.stringify([
    { id:'b1', group:'谷地', code:'EF-0021-A', name:'四号谷地滑索', land:'5x5', products:'滑索', source:'主线', color:'#FF6D00' },
    { id:'b2', group:'谷地', code:'EF-0022-B', name:'矿点拉线', land:'3x3', products:'铁矿', source:'探索', color:'#00B0FF' },
    { id:'b3', group:'武陵', code:'EF-0031-A', name:'武陵主基地', land:'6x6', products:'综合', source:'主线', color:'#00E676' },
  ]))
  localStorage.setItem('tr-blueprint-groups', JSON.stringify(['谷地','武陵']))
  const cats = [
    { name:'托管', mode:'preset', items:[
      { key:1, name:'普托', price:30, unit:'月', note:'理智清理+基建收菜+日常+周常+剿灭' },
      { key:2, name:'精托', price:90, unit:'月', note:'含 SideStory 活动' },
      { key:3, name:'全托', price:150, unit:'月', note:'含所有限时活动与干员养成' },
      { key:11, name:'隐藏项目', price:20, unit:'', note:'', hidden:true } ] },
    { name:'主线推图', mode:'preset', items:[
      { key:4, name:'0-2章', price:15, unit:'章', note:'含突袭' },
      { key:5, name:'3章全包', price:25, unit:'章', note:'含突袭与隐藏' },
      { key:6, name:'4-6章', price:40, unit:'章', note:'' },
      { key:7, name:'7-17章', price:80, unit:'章', note:'练度需求较高，可能需要额外时间' } ] },
    { name:'基建', mode:'preset', items:[
      { key:8, name:'基建毕业（不含矿点）', price:60, unit:'', note:'' },
      { key:9, name:'四号谷地基建套餐', price:120, unit:'', note:'' } ] },
    // 价格表里有这一条，但游戏目录（tr-games）里同名服务是停用的 → 不该进价目段
    { name:'已停用分类', mode:'preset', items:[
      { key:10, name:'已停用项目', price:10, unit:'', note:'' } ] },
    // 数据管理里隐藏的整类 → 价格一览会跳过，话术速查也不能出现
    { name:'隐藏分类', hidden:true, mode:'preset', items:[
      { key:12, name:'隐藏分类里的项', price:5, unit:'', note:'' } ] },
  ]
  localStorage.setItem('tr-prices', JSON.stringify({ __version:2, endfield:{categories:cats}, ak:{categories:cats} }))
  localStorage.setItem('tr-shop-info', JSON.stringify([
    { id:'c1', label:'代肝联系方式', value:'QQ 123456789', position:'head' },
    { id:'c2', label:'代肝游戏名称', value:'终末地 / 明日方舟', position:'head' },
    { id:'t1', label:'备注', value:'长期合作可优惠', position:'tail' } ]))
  localStorage.setItem('tr-services', JSON.stringify(['基建','打boss','大地图探索','谷地开荒','武陵开荒','托管']))
  // 返图排版：清掉上一轮冒烟留下的布局 / 模板，保证起点确定（原版预设）
  localStorage.removeItem('tr-report-layout-active')
  localStorage.removeItem('tr-report-layouts')
  // 汇报外观：主题与背景都回到默认，保证断言起点确定
  localStorage.removeItem('tr-report-theme')
  localStorage.removeItem('tr-report-bg')
  // 话术速查：种一份模板（用 {} 变量），保证「模板 → 预览」的断言起点确定
  localStorage.removeItem('tr-script-link')
  localStorage.removeItem('tr-script-contact')
  localStorage.setItem('tr-script-template', JSON.stringify(
    '{service}{price}r，板板好这里{sign}～可接{games}\\n\\n{price_list}\\n\\n—— {sign}'))
  localStorage.setItem('tr-script-buttons', JSON.stringify([
    { id: 'b1', title: '开场', body: '，板板好这里{sign}～可接{games}' },
  ]))
  return 'seeded'
})()`

async function main() {
  const failures = []
  const check = (name, ok, extra) => {
    if (!ok) failures.push(name + (extra ? ' — ' + JSON.stringify(extra) : ''))
  }
  const win = new BrowserWindow({
    width: 1440, height: 1000, show: process.env.TR_HEADLESS !== '1', backgroundColor: '#101923',
    webPreferences: {
      // 后台检查也需要正常的合成帧，侧栏过渡和外观预览依赖 requestAnimationFrame。
      offscreen: process.env.TR_HEADLESS === '1',
      preload: path.join(ROOT, 'electron', 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: false,
    },
  })
  if (process.env.TR_HEADLESS === '1') win.webContents.setBackgroundThrottling(false)
  const errors = []
  win.webContents.on('console-message', (e, level, message, line, source) => {
    const msg = String(message)
    if (level < 2 || msg.indexOf('Security Warning') >= 0) return
    if (msg.indexOf('No handler registered') >= 0) return   // 独立 main 进程未注册 IPC，预期噪音
    errors.push('[console:' + level + '] ' + msg + ' @' + String(source || '').split('/').pop() + ':' + line)
  })
  const js = async code => {
    try { return await win.webContents.executeJavaScript(code) } catch (e) { return { __err: e.message } }
  }
  const shot = async name => {
    const img = await win.webContents.capturePage()
    fs.writeFileSync(path.join(OUT, name + '.png'), img.toPNG())
    console.log('shot ' + name)
  }
  const clickByTitle = async (label) => {
    await js(`(() => { const b = [...document.querySelectorAll('.rc-sub-func-btn')].find(x => (x.title||'') === ${JSON.stringify(label)}); if (b) b.click(); return !!b })()`)
    await sleep(900)
  }
  const clickText = async (selector, text) => js(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find(x => x.textContent.trim() === ${JSON.stringify(text)}); if (b) b.click(); return !!b })()`)
  const openDetail = `(() => { const b = document.querySelector('.song-btn[title="详细信息"]'); if (b) b.click(); return !!b })()`
  const isHalfDrawer = async selector => js(`(() => {
    const rect = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect()
    return !!rect && Math.abs(rect.width - innerWidth / 2) < 1 && Math.abs(rect.right - innerWidth) < 1
  })()`)
  const batchGuideVisible = () => js(`(() => {
    const btn = [...document.querySelectorAll('.appearance .look-actions button')].find(b => b.textContent.trim() === '批量指南')
    if (!btn || btn.disabled) return false
    const { x, y, width, height } = btn.getBoundingClientRect()
    return btn.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  })()`)
  // 保存类按钮也是「连点 4 次生效」（全站写操作统一机制）
  const clickSave = async (selector, text) => js(`(() => {
    const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find(x => x.textContent.trim() === ${JSON.stringify(text)})
    if (!b) return false
    for (let i = 0; i < 4; i++) b.click()
    return true
  })()`)

  win.webContents.on('did-finish-load', () => {
    win.webContents.executeJavaScript(`window.__errs = []; window.addEventListener('error', e => { (window.__errs = window.__errs || []).push(String((e.error && e.error.stack) || e.message)) })`).catch(() => {})
  })
  await win.loadFile(path.join(ROOT, 'dist', 'index.html'))
  await sleep(1600)
  check('首屏已渲染（.rc-main-container 存在）', await js(`!!document.querySelector('.rc-main-container')`))
  check('资源账簿已从导航移除', await js(`!document.querySelector('.rc-sub-func-btn[title="资源账簿"]')`))
  await js(SEED)
  await win.webContents.reload()
  await sleep(2200)

  await shot('00-accounts-today')
  await clickText('.tl-entry-btn', '全部'); await sleep(600); await shot('01-accounts-all')
  await clickText('.tl-entry-btn', '代办'); await sleep(600); await shot('02-accounts-todo')

  // ── 主题：设置页只选「配色方案」（3 个），侧栏按钮只管浅 / 深 ──
  await clickByTitle('设置'); await sleep(700)
  const themeSeq = []
  const bgSeq = []
  const clickThemeTrigger = () => js(`(() => { const b = document.querySelector('.rc-theme-trigger'); if (b) b.click(); return !!b })()`)
  const clickFamily = label => js(`(() => { const b = [...document.querySelectorAll('.settings-page .theme-preview-option')].find(x => ((x.querySelector('.theme-preview-caption > span:first-child') || {}).textContent || '').trim() === ${JSON.stringify(label)}); if (b) b.click(); return !!b })()`)
  const ensureMode = async mode => {
    for (let i = 0; i < 4; i++) {
      const cur = await js(`document.documentElement.dataset.theme`)
      if (String(cur).endsWith('-' + mode)) return true
      await clickThemeTrigger()
      await sleep(220)
    }
    return false
  }
  const themeLabels = await js(`[...document.querySelectorAll('.settings-page .theme-preview-option')].map(b => (b.querySelector('.theme-preview-caption > span:first-child') || {}).textContent.trim())`)
  check('设置页只列 3 个配色方案（不标浅 / 暗）', themeLabels.length === 3, themeLabels)
  for (const label of themeLabels) {
    for (const mode of ['light', 'dark']) {
      await ensureMode(mode)
      await clickFamily(label)
      await sleep(240)
      themeSeq.push(await js(`document.documentElement.dataset.theme`))
      bgSeq.push(await js(`getComputedStyle(document.documentElement).getPropertyValue('--bg-primary').trim()`))
    }
  }
  console.log('    主题循环：', JSON.stringify(themeSeq))
  console.log('    背景变量：', JSON.stringify(bgSeq))
  check('六套主题都能到达（每个方案保持明暗）', new Set(themeSeq).size === 6, themeSeq)
  check('浅色 / 深色各有独立色板（≥5 种底色）', new Set(bgSeq).size >= 5)
  check('P3R 主题已生效（含深蓝 #031B43）', bgSeq.includes('#031B43'))
  check('终末地主题已生效（含纸白 #F4F4F2 与石墨黑 #191919）', bgSeq.includes('#F4F4F2') && bgSeq.includes('#191919'))
  // 方案顺序是「终末地 → 瑞士 → P3R」，bgSeq 前两项是终末地、第 3/4 项是瑞士、第 5/6 项是 P3R。
  // 不写死具体色值：调色板调整后这条不会误报。
  check('瑞士主题已生效（两套各有独立底色）', !!bgSeq[2] && !!bgSeq[3] && bgSeq[2] !== bgSeq[3] && bgSeq[2] !== bgSeq[0] && bgSeq[3] !== bgSeq[1])
  check('方案顺序为 终末地 → 瑞士 → P3R', themeSeq[0] === 'endfield-light' && themeSeq[2] === 'swiss-light' && themeSeq[4] === 'p3r-light', themeSeq)
  const storedTheme = await js(`(() => { try { return JSON.parse(localStorage.getItem('tr-theme')) } catch { return localStorage.getItem('tr-theme') } })()`)
  check('主题已写入 tr-theme 并可恢复', themeSeq.includes(storedTheme))

  // 侧栏按钮只切浅 / 深：方案保持不变
  await ensureMode('light')
  await clickFamily('P3R')
  await sleep(260)
  const beforeMode = await js(`document.documentElement.dataset.theme`)
  await clickThemeTrigger()
  await sleep(260)
  const afterMode = await js(`document.documentElement.dataset.theme`)
  check('侧栏主题按钮只切浅 / 深，不改方案', beforeMode === 'p3r-light' && afterMode === 'p3r-dark', { beforeMode, afterMode })

  // 通过设置页把主题定为 P3R 深色，再逐页截图核对（走真实入口，不手改 DOM）
  await clickByTitle('设置'); await sleep(600)
  await ensureMode('dark')
  await clickFamily('P3R')
  await sleep(400)
  check('设置页可切到 P3R 深夜', await js(`document.documentElement.dataset.theme === 'p3r-dark'`))
  await shot('02c-p3r-dark-settings')
  for (const [key, shotName] of [['代肝代办', '02d-p3r-dark-accounts'], ['蓝图记录', '02e-p3r-dark-blueprints'], ['代肝记录', '02f-p3r-dark-diary'], ['新增记录', '02g-p3r-dark-add'], ['价格一览', '02h-p3r-dark-prices'], ['数据管理', '02i-p3r-dark-admin']]) {
    await clickByTitle(key); await sleep(650); await shot(shotName)
    if (key === '代肝代办') {
      await clickText('.tl-entry-btn', '全部')
      await sleep(350)
      await js(openDetail)
      await sleep(500)
      check('P3R 页面入场后，详情抽屉仍贴齐窗口右边缘并占半屏', await isHalfDrawer('.modal-mask .pd-popup') === true)
      await clickText('.pd-btn', '关闭')
    }
  }
  // 切回终末地白皮书，保持后续用例的稳定视觉前提
  await clickByTitle('设置'); await sleep(500)
  await ensureMode('light')
  await clickFamily('终末地')
  await sleep(400)
  check('可切回终末地 · 白皮书', await js(`document.documentElement.dataset.theme === 'endfield-light'`))

  // ── 项目详情（与「代肝记录」同一套弹窗版式；不再有托管链 / 分区 tab）──
  await clickByTitle('代肝代办')
  await clickText('.tl-entry-btn', '全部')   // 详情按钮在列表行视图里
  await sleep(700)
  const clickBtn = label => js(`(() => { const b = [...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim().startsWith(${JSON.stringify(label)})); if (b) b.click(); return !!b })()`)

  check('详情入口可打开', await js(openDetail))
  await sleep(600)
  check('详情弹窗已打开（与代肝记录同一套版式）', await js(`!!document.querySelector('.modal-mask .edit-popup .detail-grid')`))
  check('详情里不再有托管链 / 分区 tab / 抽屉', await js(`!document.querySelector('.pd-tab') && !document.querySelector('.pd-drawer') && !document.querySelector('.pd-period-head')`))
  check('不再有暂停 / 恢复 / 延期 / 提前结束按钮', await js(`(() => {
    const labels = [...document.querySelectorAll('.pd-btn')].map(x => x.textContent.trim())
    return !labels.some(x => /暂停|恢复|延期|提前结束/.test(x))
  })()`))
  check('保留原版字段（延后收费 / 收费归属日 / 平台名称 5 项）', await js(`(() => {
    const t = document.querySelector('.edit-popup').textContent
    return t.includes('延后收费') && t.includes('收费归属日') && t.includes('小红书') && t.includes('抖音') && t.includes('B站')
  })()`))
  await shot('04a-detail')

  // 账号 / 密码：只读态点击即可复制（真实值进剪贴板，界面仍显示掩码）
  // 注意：冒烟用合成 click，Electron 可能因为没有「用户手势」拒绝写剪贴板 ——
  // 所以这里只断言「点击有反馈」（已复制 / 复制失败都算绑定生效），不把剪贴板权限当门禁。
  const copyView = await js(`(async () => {
    const fields = [...document.querySelectorAll('.modal-mask .edit-popup .detail-field')]
    const pick = label => fields.find(x => { const dl = x.querySelector('.dl'); return dl && dl.textContent.trim() === label })
    const acctField = pick('账号')
    const pwdField = pick('密码')
    const acct = acctField && acctField.querySelector('.cf')
    const pwd = pwdField && pwdField.querySelector('.cf')
    if (!acct || !pwd) return { acct: !!acct, pwd: !!pwd }
    const shown = acct.textContent.trim()
    acct.click()
    for (let i = 0; i < 12; i++) {
      if (acct.classList.contains('cf-copied') || acct.classList.contains('cf-failed')) break
      await new Promise(r => setTimeout(r, 60))
    }
    return {
      acct: true, pwd: true, shown,
      ok: acct.classList.contains('cf-copied'),
      failed: acct.classList.contains('cf-failed'),
    }
  })()`)
  check(
    '账号 / 密码字段可点击复制（界面仍显示掩码）',
    !!(copyView.acct && copyView.pwd && (copyView.ok || copyView.failed) && copyView.shown.includes('*')),
    copyView,
  )

  // 编辑态：托管周期可直接修改（开始日 / 结束日 / 天数）
  check('编辑按钮可用', await clickBtn('编辑'))
  await sleep(400)
  check('详情下拉项贴近触发框，Esc 收起菜单并保留编辑状态', await js(`(async () => {
    const trigger = document.querySelector('.pd-editing .sb-trigger')
    if (!trigger) return false
    trigger.click()
    await new Promise(resolve => setTimeout(resolve, 200))
    const box = trigger.getBoundingClientRect()
    const menu = document.querySelector('.pd-editing .sb-panel')?.getBoundingClientRect()
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true }))
    await Promise.resolve()
    return !!menu && Math.abs(menu.left - box.left) < 2 && menu.right <= innerWidth &&
      !!document.querySelector('.pd-editing') && !document.querySelector('.pd-editing .sb-panel')
  })()`))
  check('编辑态可直接修改托管周期', await js(`(() => {
    const fields = [...document.querySelectorAll('.edit-popup .detail-field')]
    const hasInput = label => fields.some(f => {
      const dl = f.querySelector('.dl')
      return dl && dl.textContent.trim() === label && !!f.querySelector('input')
    })
    return hasInput('开始日') && hasInput('结束日') && hasInput('托管天数')
  })()`))
  await shot('04b-detail-edit-period')
  await clickBtn('取消编辑')
  await sleep(300)

  // 续费 = 在原项目上加天数 + 记一笔收费（不新建项目）
  check('续费按钮可用', await clickBtn('续费'))
  await sleep(400)
  check('续费区可填天数 / 金额 / 收费日期', await js(`(() => {
    const box = document.querySelector('.pd-renew')
    if (!box) return false
    const nums = box.querySelectorAll('input[type="number"]')
    const date = box.querySelector('input[type="date"]')
    return nums.length >= 2 && !!date && !!date.value
  })()`))
  await shot('04c-detail-renew')
  await clickBtn('取消续费')

  check('归档按钮存在（消耗全部天数并完成托管）', await js(`!![...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim() === '归档')`))
  check('关闭按钮存在', await js(`!![...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim() === '关闭')`))
  await js(`(() => { const b = [...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim() === '关闭'); if (b) b.click(); return !!b })()`)
  await sleep(600)
  check('详情可关闭', await js(`!document.querySelector('.modal-mask')`))

  // ── 侧边弹窗占页面一半宽度 ──
  check('详情入口可打开（量宽度）', await js(openDetail))
  await sleep(500)
  check('详情抽屉占右半屏', await isHalfDrawer('.modal-mask .pd-popup') === true)
  await js(`(() => { const b = [...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim() === '关闭'); if (b) b.click(); return !!b })()`)
  await sleep(500)

  // ── 修改托管天数：结果必须正好等于填写值（含首尾：结束日 = 开始日 + 天数 − 1）──
  await clickText('.tl-entry-btn', '全部'); await sleep(400)
  // 列宽：备注要比「名称 + 账号」更宽
  const colW = await js(`(() => {
    const info = document.querySelector('.song-item .song-info')
    const note = document.querySelector('.song-item .col-note')
    if (!info || !note) return null
    return { info: Math.round(info.getBoundingClientRect().width), note: Math.round(note.getBoundingClientRect().width) }
  })()`)
  console.log('    列宽 名称/账号 vs 备注：', JSON.stringify(colW))
  check('代肝代办：备注列比名称/账号列更宽', !!colW && colW.note > colW.info)
  check('详情入口可打开（改天数前）', await js(openDetail))
  await sleep(500)
  await clickBtn('编辑')
  await sleep(300)
  const setDays = n => js(`(() => {
    const fields = [...document.querySelectorAll('.modal-mask .edit-popup .detail-field')]
    const f = fields.find(x => { const dl = x.querySelector('.dl'); return dl && dl.textContent.trim() === '托管天数' })
    const inp = f && f.querySelector('input[type="number"]')
    if (!inp) return false
    inp.value = String(${n})
    inp.dispatchEvent(new Event('input', { bubbles: true }))
    inp.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  check('编辑态可以改托管天数', await setDays(20))
  await sleep(200)
  await clickSave('.pd-btn', '保存')
  await sleep(700)
  // 保存后详情会 refreshDetail，直接读窗口里显示的值（编辑态是输入框，只读态是文本）
  const shownDays = await js(`(() => {
    const fields = [...document.querySelectorAll('.modal-mask .edit-popup .detail-field')]
    const get = label => {
      const f = fields.find(x => { const dl = x.querySelector('.dl'); return dl && dl.textContent.trim() === label })
      if (!f) return null
      const inp = f.querySelector('input')
      if (inp) return inp.value
      const dv = f.querySelector('.dv')
      return dv ? dv.textContent.trim() : null
    }
    return { start: get('开始日'), end: get('结束日'), days: get('托管天数'), progress: get('执行进度') }
  })()`)
  console.log('    详情显示：', JSON.stringify(shownDays))
  check('改 20 天后：详情里的托管天数 = 20（不少一天）', !!shownDays && /^20\s*天$/.test(String(shownDays.days)))
  const endOk = (() => {
    if (!shownDays || !shownDays.start || !shownDays.end) return false
    const s = new Date(shownDays.start + 'T00:00:00')
    const e = new Date(shownDays.end + 'T00:00:00')
    return Math.round((e - s) / 86400000) === 19
  })()
  check('改 20 天后：结束日 = 开始日 + 19 天（含首尾 20 天）', endOk)
  check('改 20 天后：计划次数同步为 20', !!shownDays && /\/\s*20\s*次/.test(String(shownDays.progress)))

  // ── 增加天数（20 → 45）──
  await clickBtn('编辑')
  await sleep(300)
  check('编辑态可以增加托管天数', await setDays(45))
  await sleep(200)
  await clickSave('.pd-btn', '保存')
  await sleep(700)
  const grown = await js(`(() => {
    const fields = [...document.querySelectorAll('.modal-mask .edit-popup .detail-field')]
    const get = label => {
      const f = fields.find(x => { const dl = x.querySelector('.dl'); return dl && dl.textContent.trim() === label })
      if (!f) return null
      const inp = f.querySelector('input')
      if (inp) return inp.value
      const dv = f.querySelector('.dv')
      return dv ? dv.textContent.trim() : null
    }
    return { start: get('开始日'), end: get('结束日'), days: get('托管天数'), progress: get('执行进度') }
  })()`)
  console.log('    增加后天数：', JSON.stringify(grown))
  check('改成 45 天后：详情里的托管天数 = 45', !!grown && /^45\s*天$/.test(String(grown.days)))
  const growEndOk = (() => {
    if (!grown || !grown.start || !grown.end) return false
    const s = new Date(grown.start + 'T00:00:00')
    const e = new Date(grown.end + 'T00:00:00')
    return Math.round((e - s) / 86400000) === 44
  })()
  check('改成 45 天后：结束日 = 开始日 + 44 天', growEndOk)
  await js(`(() => { const b = [...document.querySelectorAll('.pd-btn')].find(x => x.textContent.trim() === '关闭'); if (b) b.click(); return !!b })()`)
  await sleep(500)

  // ── 蓝图记录编辑：HEX 直填 / 不再有字号修改项 / 以已有蓝图为基准确认 ──
  await clickByTitle('蓝图记录')
  await sleep(700)
  const bpShown = await js(`document.querySelectorAll('.song-item').length`)
  const bpBefore = await js(`JSON.parse(localStorage.getItem('tr-blueprints') || '[]').length`)
  check('蓝图列表已渲染记录', bpShown > 0)
  // ── 蓝图分组：默认只展开第一个 ──
  const bpFold = await js(`(() => {
    const heads = [...document.querySelectorAll('.bp-group-head')]
    if (heads.length < 2) return { total: heads.length, collapsed: 0 }
    return {
      total: heads.length,
      collapsed: heads.filter(h => h.querySelector('.bp-collapsed-hint')).length,
    }
  })()`)
  console.log('    分组折叠：', JSON.stringify(bpFold))
  check('蓝图分组默认只展开第一个（其余收起）', bpFold.total < 2 || bpFold.collapsed === bpFold.total - 1)
  check('详情入口可打开', await js(`(() => { const b = document.querySelector('.song-btn[title="详细信息/编辑"]'); if (b) b.click(); return !!b })()`))
  await sleep(500)
  check('蓝图详情已打开', await js(`!!document.querySelector('.modal-mask .edit-popup')`))
  await js(`(() => { const b = [...document.querySelectorAll('.save-btn')].find(x => x.textContent.trim() === '编辑'); if (b) b.click(); return !!b })()`)
  await sleep(400)
  check('详情编辑态不再提供字号修改项', await js(`!document.querySelector('.bp-sizes') && !document.querySelector('.bp-size-btn') && !document.querySelector('.bp-size-inp')`))
  check('颜色支持直接输入 HEX', await js(`!!document.querySelector('.bp-hex')`))
  await shot('05b-blueprint-edit')

  // HEX 直填颜色（可省略 #）
  await js(`(() => { const i = document.querySelector('.bp-hex'); if (!i) return false; i.value = '00B0FF'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); return true })()`)
  await sleep(300)
  await clickSave('.save-btn', '保存')
  await sleep(600)
  check('HEX 被补全 # 后写入记录', await js(`(localStorage.getItem('tr-blueprints') || '').includes('#00B0FF')`))
  await shot('05c-blueprint-color')

  // 以此为基础新建：生成完全独立副本
  check('存在「以此为基础新建」入口', await clickSave('.cancel-btn', '以此为基础新建'))
  await sleep(600)
  check('副本已创建（记录数 +1）', await js(`JSON.parse(localStorage.getItem('tr-blueprints') || '[]').length === ${bpBefore + 1}`))
  check('副本与原记录内容一致但 id 不同', await js(`(() => {
    const list = JSON.parse(localStorage.getItem('tr-blueprints') || '[]')
    const byName = {}
    list.forEach(r => { const k = (r.name || '') + '|' + (r.code || ''); byName[k] = (byName[k] || 0) + 1 })
    const dup = Object.values(byName).some(n => n >= 2)
    const ids = new Set(list.map(r => r.id))
    return dup && ids.size === list.length
  })()`))
  check('副本继承颜色配置', await js(`(() => {
    const list = JSON.parse(localStorage.getItem('tr-blueprints') || '[]')
    return list.filter(r => r.color === '#00B0FF').length >= 2
  })()`))

  // 修改副本不得影响原蓝图
  await js(`(() => { const ins = [...document.querySelectorAll('.detail-grid .form-select')]; const name = ins[2]; if (!name) return false; name.value = '副本改名测试'; name.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
  await sleep(300)
  await clickSave('.save-btn', '保存')
  await sleep(600)
  check('改副本不影响原蓝图（原记录数量与名称保持）', await js(`(() => {
    const list = JSON.parse(localStorage.getItem('tr-blueprints') || '[]')
    const renamed = list.filter(r => r.name === '副本改名测试').length
    return renamed === 1 && list.length === ${bpBefore + 1} && list.at(-1).name === '副本改名测试'
  })()`))
  await shot('05d-blueprint-copy')

  check('导航中已无独立「游戏管理」入口', await js(`![...document.querySelectorAll('.rc-sub-func-btn')].some(b => (b.title||'') === '游戏管理')`))

  for (const [label, name] of [
    ['蓝图记录', '05-blueprints'], ['代肝记录', '06-diary'],
    ['新增记录', '07-add'], ['价格一览', '08-prices'], ['话术速查', '08b-scripts'], ['代肝日报', '09-report'],
    ['数据管理', '10-admin'], ['设置', '11-settings'],
  ]) {
    await clickByTitle(label)
    check(`${label} 页面已渲染`, await js(`!document.querySelector('.rc-player-content').textContent.includes('undefined')`))
    await shot(name)
  }

  // ── 话术速查：左栏项目 + 右栏「模板 / 预览」两个框 ──
  await clickByTitle('话术速查')
  await sleep(500)
  const scriptPage = await js(`(() => ({
    projects: document.querySelectorAll('.sc-proj-btn').length,
    gameBtns: document.querySelectorAll('.sc-game-btn').length,
    cats: document.querySelectorAll('.sc-cat-row').length,
    offs: document.querySelectorAll('.sc-proj-btn.is-off').length,
    hasTpl: !!document.querySelector('.sc-main .sc-textarea'),
    hasPreview: !!document.querySelector('.sc-main .sc-preview'),
    preview: (document.querySelector('.sc-preview') || {}).textContent || '',
  }))()`)
  check('话术速查：左栏游戏按钮 + 按类别分行，右栏模板与预览都在',
    scriptPage.projects >= 4 && scriptPage.gameBtns >= 2 && scriptPage.cats > 0
    && scriptPage.hasTpl && scriptPage.hasPreview, scriptPage)
  check('数据管理里停用的项目也要列出来（弱化显示，不是消失）', scriptPage.offs > 0, scriptPage)
  check('预览已把模板里的变量填上（含价目段与署名）',
    scriptPage.preview.includes('【') && scriptPage.preview.includes('◆') && scriptPage.preview.includes('——'),
    { preview: scriptPage.preview.slice(0, 70) })

  // 按钮自适应宽度（不是一行一个），且按类别分行
  const scriptLayout = await js(`(() => {
    const body = document.querySelector('.sc-side-body')
    const bodyW = body ? body.getBoundingClientRect().width : 0
    const btns = [...document.querySelectorAll('.sc-proj-btn')]
    return {
      catRows: document.querySelectorAll('.sc-cat-row').length,
      total: btns.length,
      noneFullWidth: btns.every(b => b.getBoundingClientRect().width < bodyW * 0.9),
    }
  })()`)
  check('项目按钮自适应宽度、按类别分行',
    scriptLayout.catRows > 0 && scriptLayout.total > 0 && scriptLayout.noneFullWidth, scriptLayout)

  // 左右两栏底部对齐
  const twoCols = await js(`(() => {
    const s = document.querySelector('.sc-side')
    const m = document.querySelector('.sc-main')
    if (!s || !m) return null
    const a = s.getBoundingClientRect()
    const b = m.getBoundingClientRect()
    return { sideBottom: Math.round(a.bottom), mainBottom: Math.round(b.bottom), sideTop: Math.round(a.top), mainTop: Math.round(b.top) }
  })()`)
  check('左右两栏底部在一条线上',
    twoCols && Math.abs(twoCols.sideBottom - twoCols.mainBottom) <= 2, twoCols)
  check('左右两栏高度完全相同（固定 100vh − 160px）',
    twoCols && Math.abs((twoCols.sideBottom - twoCols.sideTop) - (twoCols.mainBottom - twoCols.mainTop)) <= 2,
    twoCols && { sideH: twoCols.sideBottom - twoCols.sideTop, mainH: twoCols.mainBottom - twoCols.mainTop })

  // 点另一个项目 → 预览跟着变
  const previewBefore = scriptPage.preview
  await js(`(() => {
    const btns = [...document.querySelectorAll('.sc-proj-btn')]
    const b = btns[1] || btns[0]
    if (b) b.click()
    return !!b
  })()`)
  await sleep(400)
  const previewAfter = await js(`(document.querySelector('.sc-preview') || {}).textContent || ''`)
  check('点项目后预览跟着变', previewAfter !== previewBefore, { before: previewBefore.slice(0, 40), after: previewAfter.slice(0, 40) })

  // 快捷按钮：点一下插进模板，之后点项目预览仍会跟着变
  const btnCount = await js(`document.querySelectorAll('.sc-qbtn:not(.is-add)').length`)
  check('快捷按钮已渲染', btnCount >= 1, { btnCount })
  await js(`(() => { const b = document.querySelector('.sc-qbtn:not(.is-add)'); if (b) b.click(); return !!b })()`)
  await sleep(350)
  const tplAfterBtn = await js(`document.querySelector('.sc-main .sc-textarea').value || ''`)
  check('点快捷按钮会把文本插进模板，且变量原样保留',
    tplAfterBtn.includes('{sign}') && tplAfterBtn.length > 0, { tplAfterBtn: tplAfterBtn.slice(0, 70) })
  const previewBeforeBtn = await js(`(document.querySelector('.sc-preview') || {}).textContent || ''`)
  await js(`(() => { const btns = [...document.querySelectorAll('.sc-proj-btn')]; const b = btns[2] || btns[0]; if (b) b.click(); return !!b })()`)
  await sleep(400)
  const previewAfterBtn = await js(`(document.querySelector('.sc-preview') || {}).textContent || ''`)
  check('插入快捷按钮后再点项目，预览仍会变（变量没被写死）',
    previewAfterBtn !== previewBeforeBtn, { before: previewBeforeBtn.slice(0, 40), after: previewAfterBtn.slice(0, 40) })

  // 按钮管理：列表里有编辑 / 删除，下方能新建或编辑
  await js(`(() => { const b = document.querySelector('.sc-qbtn.is-add'); if (b) b.click(); return !!b })()`)
  await sleep(450)
  const btnManager = await js(`(() => {
    const pop = document.querySelector('.sc-btn-popup')
    if (!pop) return { open: false }
    const title = ((pop.querySelector('h4') || {}).textContent || '').trim()
    const items = [...pop.querySelectorAll('.sc-btn-manage-item')]
    const rowButtons = items.map(it => [...it.querySelectorAll('button')].map(x => (x.textContent || '').trim()))
    const cells = [...pop.querySelectorAll('.sc-var-cell')]
    return {
      open: true,
      title,
      items: items.length,
      rowButtons,
      cells: cells.length,
      allHaveLabel: cells.every(c => ((c.querySelector('.sc-var-label') || {}).textContent || '').trim()),
    }
  })()`)
  check('按钮管理窗口打开，标题是「按钮管理」', btnManager.open && btnManager.title === '按钮管理', btnManager)
  check('按钮管理：每个按钮一行，带「编辑」「建副本」「删除」',
    btnManager.items >= 1 && btnManager.rowButtons.every(b => b.includes('编辑') && b.includes('建副本') && b.includes('删除')), btnManager)
  check('按钮管理窗口里每个变量都带说明',
    btnManager.cells >= 12 && btnManager.allHaveLabel, btnManager)
  const btnActions = await js(`(() => {
    const acts = document.querySelector('.sc-btn-popup .edit-actions')
    if (!acts) return null
    const btns = [...acts.querySelectorAll('button')]
    return {
      count: btns.length,
      sameRow: new Set(btns.map(b => Math.round(b.getBoundingClientRect().top))).size === 1,
    }
  })()`)
  check('按钮管理窗口：关闭 / 新建 排成一行', btnActions && btnActions.count === 2 && btnActions.sameRow, btnActions)
  const btnLabelAbove = await js(`(() => {
    const f = document.querySelector('.sc-btn-popup .sc-field')
    if (!f) return null
    const l = f.querySelector('label')
    const i = f.querySelector('input')
    return l && i ? Math.round(l.getBoundingClientRect().bottom) <= Math.round(i.getBoundingClientRect().top) + 1 : null
  })()`)
  check('按钮管理窗口的字段标题在输入框上面', btnLabelAbove === true, { btnLabelAbove })
  // 点一个变量 → 插进按钮文本
  await js(`(() => { const c = document.querySelector('.sc-btn-popup .sc-var-cell'); if (c) c.click(); return !!c })()`)
  await sleep(300)
  const btnBody = await js(`(document.querySelector('.sc-btn-popup .sc-btn-textarea') || {}).value || ''`)
  check('点变量会插进按钮文本', /\{\w+\}/.test(btnBody), { btnBody })
  // 点列表里的「编辑」→ 表单载入该按钮
  const editTitle = await js(`(() => {
    const it = document.querySelector('.sc-btn-manage-item')
    if (!it) return null
    const edit = [...it.querySelectorAll('button')].find(x => (x.textContent || '').trim() === '编辑')
    if (!edit) return null
    const confirm = window.confirm
    try {
      let asked = false
      window.confirm = () => { asked = true; return false }
      edit.click()
      if (!asked) return null
      window.confirm = () => true
      edit.click()
    } finally { window.confirm = confirm }
    return (it.querySelector('.sc-manage-name') || {}).textContent || ''
  })()`)
  await sleep(350)
  const formTitle = await js(`(document.querySelector('.sc-btn-popup .sc-field .sc-input') || {}).value || ''`)
  check('点「编辑」会把按钮载入表单',
    !!editTitle && formTitle.trim() === editTitle.trim(), { editTitle, formTitle })

  // 重新打开管理窗口（回到「新建」状态），新建一个按钮
  await js(`(() => {
    const masks = [...document.querySelectorAll('.modal-mask')]
    const last = masks[masks.length - 1]
    if (last) last.click()
    return true
  })()`)
  await sleep(300)
  await js(`(() => { const b = document.querySelector('.sc-qbtn.is-add'); if (b) b.click(); return !!b })()`)
  await sleep(400)
  await js(`(() => {
    const pop = document.querySelector('.sc-btn-popup')
    const setVal = (el, v) => { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })) }
    setVal(pop.querySelector('.sc-field .sc-input'), '冒烟按钮')
    setVal(pop.querySelector('.sc-btn-textarea'), '自己写的文本{sign}')
    return true
  })()`)
  await sleep(350)
  const saveLabel = await js(`(() => {
    const pop = document.querySelector('.sc-btn-popup')
    const save = [...pop.querySelectorAll('.edit-actions button')].find(x => (x.textContent || '').includes('新建'))
    if (save) save.click()
    return save ? (save.textContent || '').trim() : null
  })()`)
  await sleep(500)
  const afterSave = await js(`(() => {
    const pop = document.querySelector('.sc-btn-popup')
    if (!pop) return { open: false }
    const titles = [...pop.querySelectorAll('.sc-manage-name')].map(x => (x.textContent || '').trim())
    return { open: true, titles }
  })()`)
  check('在按钮管理里新建后列表变长，包含新按钮',
    afterSave.open && afterSave.titles.includes('冒烟按钮'), { saveLabel, ...afterSave })
  // 删除刚建的按钮 → 列表里消失
  await js(`(() => {
    const items = [...document.querySelectorAll('.sc-btn-manage-item')]
    const it = items.find(x => ((x.querySelector('.sc-manage-name') || {}).textContent || '').trim() === '冒烟按钮')
    if (!it) return null
    const del = [...it.querySelectorAll('button')].find(x => (x.textContent || '').trim() === '删除')
    const confirm = window.confirm
    try {
      window.confirm = () => true
      if (del) del.click()
    } finally { window.confirm = confirm }
    return true
  })()`)
  await sleep(450)
  const afterDelete = await js(`(() => {
    const pop = document.querySelector('.sc-btn-popup')
    return pop ? [...pop.querySelectorAll('.sc-manage-name')].map(x => (x.textContent || '').trim()) : []
  })()`)
  check('在按钮管理里删除后按钮消失', !afterDelete.includes('冒烟按钮'), { afterDelete })
  await js(`(() => {
    const masks = [...document.querySelectorAll('.modal-mask')]
    const last = masks[masks.length - 1]
    if (last) last.click()
    return true
  })()`)
  await sleep(250)

  // 停用（enabled:false）的项目：按钮区照旧淡显，但不进文案的价目段
  const offBtn = await js(`document.querySelectorAll('.sc-proj-btn.is-off').length`)
  check('停用项目在按钮区仍可见（淡显）', offBtn >= 1, { offBtn })
  const priceText = await js(`(() => {
    const t = (document.querySelector('.sc-preview') || {}).textContent || ''
    const i = t.indexOf('【')
    return i >= 0 ? t.slice(i) : t
  })()`)
  check('停用项目不进文案的价目段', !!priceText && !priceText.includes('已停用项目'),
    { priceText: (priceText || '').slice(0, 140) })

  // 隐藏（数据管理里 hidden:true）的分类 / 项目：和价格一览一样，展示与文案都跳过
  const hiddenProbe = await js(`(() => {
    const btns = [...document.querySelectorAll('.sc-proj-btn')].map(b => (b.textContent || '').trim())
    const t = (document.querySelector('.sc-preview') || {}).textContent || ''
    const i = t.indexOf('【')
    const pricePart = i >= 0 ? t.slice(i) : t
    return {
      inButtons: btns.some(x => x.includes('隐藏项目') || x.includes('隐藏分类里的项')),
      inText: pricePart.includes('隐藏项目') || pricePart.includes('隐藏分类里的项'),
      pricePart: pricePart.slice(0, 140),
    }
  })()`)
  check('隐藏项目 / 隐藏分类不出现在按钮区', hiddenProbe.inButtons === false, hiddenProbe)
  check('隐藏项目 / 隐藏分类不进文案的价目段', hiddenProbe.inText === false, hiddenProbe)

  // 设置抽屉：只剩信誉链接 + QQ / 微信
  await js(`(() => { const b = [...document.querySelectorAll('.sc-head-tools .sc-btn-sm')].find(x => (x.textContent || '').includes('设置')); if (b) b.click(); return !!b })()`)
  await sleep(450)
  const scriptDrawer = await js(`(() => ({
    open: !!document.querySelector('.sc-drawer'),
    hasLink: !!document.querySelector('.sc-drawer .sc-link-inp'),
    inputs: document.querySelectorAll('.sc-drawer .sc-input').length,
    sections: [...document.querySelectorAll('.sc-drawer .detail-section')].map(x => x.textContent.trim()),
  }))()`)
  check('设置抽屉只剩信誉链接与 QQ / 微信',
    scriptDrawer.open && scriptDrawer.hasLink && scriptDrawer.inputs === 2
    && scriptDrawer.sections.length === 1 && scriptDrawer.sections[0].includes('基础信息'), scriptDrawer)
  const drawerLabelAbove = await js(`(() => {
    const f = document.querySelector('.sc-drawer .sc-field')
    if (!f) return null
    const l = f.querySelector('label')
    const i = f.querySelector('input')
    return l && i ? Math.round(l.getBoundingClientRect().bottom) <= Math.round(i.getBoundingClientRect().top) + 1 : null
  })()`)
  check('设置抽屉的字段标题在输入框上面', drawerLabelAbove === true, { drawerLabelAbove })
  await js(`(() => { const m = document.querySelector('.modal-mask'); if (m) m.click(); return true })()`)
  await sleep(300)

  // 复制预览
  await js(`(() => { const b = document.querySelector('.sc-copy'); if (b) b.click(); return !!b })()`)
  await sleep(400)
  const scriptNotice = await js(`(document.querySelector('.sc-notice') || {}).textContent || ''`)
  check('点「复制」有反馈（已复制 / 复制失败）', /已复制|复制失败|预览是空的/.test(scriptNotice), scriptNotice)

  // 代肝记录 · 收入统计收在侧边抽屉里（概览 3 张卡 + 逐月表）
  await clickByTitle('代肝记录')
  await sleep(400)
  const incomeBtn = await js(`(() => {
    const b = document.querySelector('.wd-summary .wd-income-open')
    if (b) b.click()
    return !!b
  })()`)
  await sleep(350)
  const incomeView = await js(`(() => {
    const pop = document.querySelector('.wd-income-popup')
    if (!pop) return { popup: false }
    return {
      popup: true,
      cards: pop.querySelectorAll('.wd-income-card').length,
      monthRows: pop.querySelectorAll('.wd-income-table .wd-income-row').length,
      games: pop.querySelectorAll('.wd-income-game').length,
    }
  })()`)
  check('代肝记录的收入统计在侧边弹窗里（概览 + 逐月）', !!(incomeBtn && incomeView.popup && incomeView.cards === 3), incomeView)
  check('收入统计抽屉占右半屏', await isHalfDrawer('.modal-mask .wd-income-popup') === true)
  await shot('06b-diary-income')
  await js(`(() => { const b = document.querySelector('.wd-income-popup .cancel-btn'); if (b) b.click(); return !!b })()`)
  await sleep(200)

  // 设置抽屉应贴齐右半屏，帮助页的版本号与安装包共用同一来源。
  await clickByTitle('设置')
  await sleep(400)
  await clickText('.settings-page .guide-trigger', '使用说明')
  await sleep(400)
  check('使用说明抽屉占右半屏', await isHalfDrawer('.guide-popup') === true)
  check('使用说明显示操作步骤和应用版本', await js(`(() => {
    const guide = document.querySelector('.guide-popup')
    return guide?.querySelectorAll('.guide-steps li').length === 5 && guide.innerText.includes('连点确认音量') &&
      guide.querySelector('.drawer-foot').textContent.includes(${JSON.stringify('v' + require('../package.json').version)})
  })()`) === true)
  await shot('11a-settings-guide')
  await clickText('.guide-popup nav button', '排轴编辑')
  check('说明目录切换到多排轴操作', await js(`document.querySelector('#guide-title')?.textContent === '排轴编辑' &&
    document.querySelector('#guide-article')?.innerText.includes('多套排轴')`) === true)
  win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
  win.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
  await sleep(200)
  check('按 Esc 关闭说明', await js(`!document.querySelector('.guide-popup')`))
  await js(`[...document.querySelectorAll('.settings-page button')].find(b => b.textContent.includes('关于本应用'))?.click()`)
  await sleep(500)
  check('关于抽屉占右半屏', await isHalfDrawer('.about-popup') === true)
  await js(`document.querySelector('.about-popup .cancel-btn')?.click()`)
  await sleep(150)
  const openedHealth = await js(`(() => {
    const b = [...document.querySelectorAll('.settings-page .tl-entry-btn')].find(x => x.textContent.includes('检查托管进度'))
    if (b) b.click()
    return !!b
  })()`)
  await sleep(400)
  const healthView = await js(`(() => {
    const pop = document.querySelector('.health-popup')
    if (!pop) return { popup: false }
    return { popup: true, rows: document.querySelectorAll('.health-item').length, empty: !!pop.querySelector('.health-empty') }
  })()`)
  check('数据体检面板能打开', !!(openedHealth && healthView.popup), healthView)
  check('数据体检抽屉占右半屏', await isHalfDrawer('.health-popup') === true)
  await shot('11b-settings-health')
  await js(`(() => { const b = document.querySelector('.health-popup .cancel-btn'); if (b) b.click(); return !!b })()`)
  await sleep(200)

  // 数据管理 → 游戏与服务（原独立「游戏管理」页面已并入，且不使用图标）
  await clickByTitle('数据管理')
  await clickText('.tl-entry-btn', '游戏与服务')
  await sleep(700)
  check('数据管理含「游戏与服务」分类且已渲染', await js(`!!document.querySelector('.gm-root') && !!document.querySelector('.gm-col-list')`))
  check('游戏设置中没有图标字段', await js(`!document.querySelector('.gm-fields').textContent.includes('图标')`))
  check('游戏列表已显示目录内容', await js(`document.querySelectorAll('.gm-item').length > 0`))
  await shot('10b-games-merged')

  // 价格表：预设与调整面板
  await clickByTitle('价格一览')
  await clickText('.pv-chip', '调整'); await sleep(400); await shot('12-prices-panel')
  await clickText('.pv-chip', '航天档案式'); await sleep(800); await shot('13-prices-archive')
  await clickText('.pv-chip', '工业终端式'); await sleep(800); await shot('14-prices-terminal')

  // ── 价格一览的皮肤包：内置项固定、导入的皮肤才可删、能导出与下载示例 ──
  const skinBtn = await js(`(() => {
    const b = [...document.querySelectorAll('.rc-global-btn')].find(x => (x.textContent || '').trim().startsWith('皮肤'))
    if (b) b.click()
    return !!b
  })()`)
  await sleep(500)
  const pricePanel = await js(`(() => {
    const pop = document.querySelector('.modal-mask .pr-skin-popup')
    if (!pop) return { open: false }
    const items = [...pop.querySelectorAll('.pr-skin-item')]
    const texts = [...pop.querySelectorAll('button')].map(b => b.textContent || '')
    return {
      open: true,
      labels: items.map(i => (i.querySelector('.pr-skin-name') || {}).textContent || ''),
      dels: pop.querySelectorAll('.pr-skin-del').length,
      hasExample: texts.some(t => t.includes('下载示例')),
      hasImport: texts.some(t => t.includes('导入皮肤')),
      hasExport: texts.some(t => t.includes('导出外观')),
    }
  })()`)
  check('价格外观抽屉占右半屏', await isHalfDrawer('.modal-mask .pr-skin-popup') === true)
  check('价格一览有外观包面板，内置原版 / 终末地固定保留',
    skinBtn && pricePanel.open && pricePanel.labels.includes('原版') && pricePanel.labels.includes('终末地风格') && pricePanel.dels === 0,
    pricePanel)
  check('价格一览的皮肤面板有导入 / 导出 / 下载示例', pricePanel.hasImport && pricePanel.hasExport && pricePanel.hasExample, pricePanel)
  check('价格一览打开皮肤面板即可点击批量指南', await batchGuideVisible() === true)

  await js(`(() => {
    const item = [...document.querySelectorAll('.pr-skin-popup .pr-skin-item')].find(i => (i.textContent || '').includes('终末地风格'))
    if (item) item.click()
    return !!item
  })()`)
  await sleep(500)
  const efSkeleton = await js(`!!document.querySelector('.pr-wrap.pr-ef')`)
  check('价格预览同步切换到卡片并保持只读', await js(`!!document.querySelector('.preview [inert] .pr-wrap.pr-ef')`))
  // 还原成原版，别给后面的断言留状态
  await js(`(() => {
    const item = [...document.querySelectorAll('.pr-skin-popup .pr-skin-item')].find(i => (i.querySelector('.pr-skin-name') || {}).textContent === '原版')
    if (item) item.click()
    const m = document.querySelector('.modal-mask')
    if (m) m.click()
    return true
  })()`)
  await sleep(400)
  check('价格一览切到终末地会挂上卡片骨架', efSkeleton)

  // 每日返图：预设 + 画布外工作区（本轮新能力）
  await clickByTitle('代肝日报')

  // 日报画布的游戏页签：导出时不能被隐藏（要显示完整的游戏按钮）
  check('日报的游戏页签不参与导出隐藏', await js(`(() => {
    const btns = [...document.querySelectorAll('.rp-wrap .rp-game-tabs button')]
    return btns.length > 0 && btns.every(b => !b.classList.contains('rp-no-export'))
  })()`))

  // ── 日报的托管项目下拉：面板必须盖在卡片之上（画布分区层与内容层叠顺序的回归点）──
  await js(`(() => { const t = document.querySelector('.rp-meta .sb-trigger'); if (t) t.click(); return !!t })()`)
  // Vue 的更新是异步的：轮询等面板真的挂上，固定 sleep 在慢机器上会抖
  for (let i = 0; i < 12; i++) {
    if (await js(`!!document.querySelector('.sb-panel')`)) break
    await sleep(80)
  }
  await sleep(120)
  const dropView = await js(`(() => {
    const panel = document.querySelector('.sb-panel')
    if (!panel) return { open: false }
    const r = panel.getBoundingClientRect()
    const x = r.left + Math.max(8, r.width / 2)
    const y = r.top + Math.min(18, Math.max(4, r.height / 2))
    const hit = document.elementFromPoint(x, y)
    return {
      open: true,
      inside: r.top >= -1 && r.bottom <= window.innerHeight + 1 && r.width > 40,
      onTop: !!hit && (panel === hit || panel.contains(hit)),
    }
  })()`)
  check('日报的托管项目下拉能正常弹出（不被卡片盖住）', !!(dropView.open && dropView.inside && dropView.onTop), dropView)
  await js(`(() => { document.body.click(); return true })()`)
  await sleep(200)

  // 切游戏页签：资源行不能被「内置预设为空」的那条链路覆盖掉（新游戏尤其）
  const resBefore = await js(`document.querySelectorAll('.rp-wrap .rp-res-row').length`)
  await js(`(() => { const t = [...document.querySelectorAll('.rp-wrap .rp-game-tabs button')].find(x => !x.classList.contains('active')); if (t) t.click(); return !!t })()`)
  await sleep(400)
  const resAfter = await js(`document.querySelectorAll('.rp-wrap .rp-res-row').length`)
  check('切游戏页签后，今日获取资源不会被清空', resAfter >= resBefore, { resBefore, resAfter })
  await js(`(() => { const t = [...document.querySelectorAll('.rp-wrap .rp-game-tabs button')].find(x => !x.classList.contains('active')); if (t) t.click(); return !!t })()`)
  await sleep(300)

  // ── 汇报外观：主题（内容皮肤）与背景（画布底层）彻底解耦 ──
  await js(`(() => { const b = document.querySelector('.rp-look-btn .rc-global-btn'); if (b) b.click(); return !!b })()`)
  await sleep(600)
  const picker = await js(`(() => ({
    popup: !!document.querySelector('.modal-mask .edit-popup.rp-look'),
    drawer: Math.round((document.querySelector('.modal-mask .edit-popup.rp-look') || { getBoundingClientRect: () => ({ width: 0, right: 0 }) }).getBoundingClientRect().width),
    themes: document.querySelectorAll('.modal-mask .rp-theme-card').length,
    bgs: document.querySelectorAll('.modal-mask .rp-bg-card').length,
    secs: [...document.querySelectorAll('.modal-mask .detail-section')].map(x => x.textContent.trim()),
  }))()`)
  console.log('    外观弹窗：', JSON.stringify(picker))
  check('日报外观抽屉占右半屏', await isHalfDrawer('.modal-mask .rp-look') === true)
  check('外观选择改为侧边弹窗（沿用详情窗口版式）', picker.popup)
  check('外观面板右侧设置、左侧预览', picker.drawer > 0 && await js(`!!document.querySelector('.preview [inert] .rp-wrap')`))
  await clickText('.look-filter button', '暗色')
  check('暗色筛选只展示暗色主题', await js(`(() => {
    const cards = [...document.querySelectorAll('.rp-theme-card')]
    return cards.length > 0 && cards.every(c => c.querySelector('.tone-dark'))
  })()`))
  await clickText('.look-filter button', '全部')

  // 主题 / 背景的数量与样本一律从数据源取 —— 以后增减预设不会让这条冒烟失效
  const { REPORT_THEMES } = await import('../src/data/report-themes.js')
  const { REPORT_BACKGROUNDS } = await import('../src/data/report-backgrounds.js')
  const THEME_COUNT = REPORT_THEMES.length
  const BG_COUNT = REPORT_BACKGROUNDS.length
  const DEFAULT_THEME = REPORT_THEMES[0]
  const DEFAULT_BG = REPORT_BACKGROUNDS[0]
  const sampleTheme = REPORT_THEMES.find(t => t.id !== DEFAULT_THEME.id)
  const sampleBg = REPORT_BACKGROUNDS.find(b => b.id !== DEFAULT_BG.id)
  const crossBg = REPORT_BACKGROUNDS.find(b => b.id !== DEFAULT_BG.id && b.id !== sampleBg.id)
  check(`汇报主题 ${THEME_COUNT} 套，且主题 / 背景分区呈现`, picker.themes === THEME_COUNT && picker.secs.some(x => x.startsWith('内容主题')) && picker.secs.some(x => x.startsWith('画布背景')))
  check(`背景选项 ${BG_COUNT} 套`, picker.bgs === BG_COUNT)
  check('外观面板可一键下载皮肤示例', await js(`!![...document.querySelectorAll('.modal-mask .rp-look-foot .rp-classic-btn')].find(b => b.textContent.includes('下载示例'))`))
  check('每日汇报打开外观面板即可点击批量指南', await batchGuideVisible() === true)

  // 内置主题 / 背景也能从列表移除，并且能一键恢复
  const delTheme = await js(`(() => {
    const cells = [...document.querySelectorAll('.modal-mask .rp-skin-cell')]
    const cell = cells.find(c => c.querySelector('.rp-theme-card'))
    const del = cell ? cell.querySelector('.rp-skin-del') : null
    const before = document.querySelectorAll('.modal-mask .rp-theme-card').length
    if (del) del.click()
    return { before, clicked: !!del }
  })()`)
  await sleep(450)
  const afterDelTheme = await js(`document.querySelectorAll('.modal-mask .rp-theme-card').length`)
  const restoreShown = await js(`!![...document.querySelectorAll('.modal-mask .rp-look-foot .rp-classic-btn')].find(b => b.textContent.includes('恢复列表'))`)
  await js(`(() => { const b = [...document.querySelectorAll('.modal-mask .rp-look-foot .rp-classic-btn')].find(x => x.textContent.includes('恢复列表')); if (b) b.click(); return !!b })()`)
  await sleep(450)
  const afterRestore = await js(`document.querySelectorAll('.modal-mask .rp-theme-card').length`)
  check('内置主题可从列表移除，并能一键恢复', delTheme.clicked && afterDelTheme === delTheme.before - 1 && restoreShown && afterRestore === delTheme.before,
    { ...delTheme, afterDelTheme, restoreShown, afterRestore })

  const delBg = await js(`(() => {
    const cells = [...document.querySelectorAll('.modal-mask .rp-skin-cell')]
    const cell = cells.find(c => c.querySelector('.rp-bg-card'))
    const del = cell ? cell.querySelector('.rp-skin-del') : null
    const before = document.querySelectorAll('.modal-mask .rp-bg-card').length
    if (del) del.click()
    return { before, clicked: !!del }
  })()`)
  await sleep(450)
  const afterDelBg = await js(`document.querySelectorAll('.modal-mask .rp-bg-card').length`)
  await js(`(() => { const b = [...document.querySelectorAll('.modal-mask .rp-look-foot .rp-classic-btn')].find(x => x.textContent.includes('恢复列表')); if (b) b.click(); return !!b })()`)
  await sleep(450)
  const afterRestoreBg = await js(`document.querySelectorAll('.modal-mask .rp-bg-card').length`)
  check('内置背景可从列表移除，并能一键恢复', delBg.clicked && afterDelBg === delBg.before - 1 && afterRestoreBg === delBg.before,
    { ...delBg, afterDelBg, afterRestoreBg })

  const lookBefore = await js(`(() => {
    const w = document.querySelector('.rp-wrap')
    const head = w && w.querySelector('.rp-card-head')
    return { cls: w.className, bg: w.style.background, headBg: head ? getComputedStyle(head).backgroundColor : null }
  })()`)
  await js(`(() => { const c = [...document.querySelectorAll('.modal-mask .rp-theme-card')].find(x => x.querySelector('.rp-opt-name').textContent.trim() === ${JSON.stringify(sampleTheme.label)}); if (c) c.click(); return !!c })()`)
  // 等主题真的落到计算样式上（切换本身是同步的，但颜色有 180ms 过渡）
  let lookTheme = null
  for (let i = 0; i < 12; i++) {
    await sleep(150)
    lookTheme = await js(`(() => {
      const w = document.querySelector('.rp-wrap')
      const head = w && w.querySelector('.rp-card-head')
      return { cls: w.className, bg: w.style.background, headBg: head ? getComputedStyle(head).backgroundColor : null, key: localStorage.getItem('tr-report-theme'), popupOpen: !!document.querySelector('.modal-mask .edit-popup.rp-look') }
    })()`)
    if (lookTheme && lookTheme.headBg !== lookBefore.headBg) break
  }
  console.log('    切主题：', JSON.stringify({ cls: lookTheme.cls, bg: lookTheme.bg, headBg: lookTheme.headBg, key: lookTheme.key }))
  // 主题 / 背景按游戏分开存（值形如 {"endfield":"p3r-lunar"}），断言取全部值再比
  const storedValues = raw => {
    try {
      const v = JSON.parse(raw)
      if (v && typeof v === 'object' && !Array.isArray(v)) return Object.values(v)
      return [v]
    } catch { return [] }
  }
  check(`切主题只换内容皮肤：画布类名换成所选主题（${sampleTheme.id}）`, lookTheme.cls.includes(`rp-theme-${sampleTheme.id}`))
  check('切主题只换内容皮肤：画布背景不变', lookTheme.bg === lookBefore.bg, { before: lookBefore.bg, after: lookTheme.bg })
  check('切主题只换内容皮肤：卡片标题底色跟着主题变', lookTheme.headBg !== lookBefore.headBg, { before: lookBefore.headBg, after: lookTheme.headBg })
  check('主题写入独立存储键 tr-report-theme', storedValues(lookTheme.key).includes(sampleTheme.id))
  check('选完主题弹窗保持打开（可继续选背景）', lookTheme.popupOpen)

  await js(`(() => { const c = [...document.querySelectorAll('.modal-mask .rp-bg-card')].find(x => x.querySelector('.rp-opt-name').textContent.trim() === ${JSON.stringify(sampleBg.label)}); if (c) c.click(); return !!c })()`)
  await sleep(400)
  const lookBg = await js(`(() => {
    const w = document.querySelector('.rp-wrap')
    return { cls: w.className, bg: w.style.background, key: localStorage.getItem('tr-report-bg') }
  })()`)
  check('切背景只换画布底层：背景变、主题不变', lookBg.bg !== lookBefore.bg && lookBg.cls.includes(`rp-theme-${sampleTheme.id}`))
  check('背景写入独立存储键 tr-report-bg', storedValues(lookBg.key).includes(sampleBg.id))
  await clickText('.look-tabs button', '画布背景')
  check('日报预览同步主题和背景', await js(`(() => {
    const preview = document.querySelector('.preview .rp-wrap')
    const source = document.querySelector('.rp-sheet .rp-body .rp-wrap')
    return preview && preview.className === source.className && preview.style.background === source.style.background
  })()`))
  await shot('19b-report-look-popup')

  // 任意组合都成立：孤星主题 + P3R 背景
  await js(`(() => { const c = [...document.querySelectorAll('.modal-mask .rp-bg-card')].find(x => x.querySelector('.rp-opt-name').textContent.trim() === ${JSON.stringify(crossBg.label)}); if (c) c.click(); return !!c })()`)
  await sleep(350)
  check(`跨系列组合可用（${sampleTheme.id} 主题 + ${crossBg.id} 背景）`, await js(`(() => {
    const w = document.querySelector('.rp-wrap')
    return w.className.includes('rp-theme-${sampleTheme.id}') && w.style.background.length > 20
  })()`))

  // 回到经典外观，避免影响后续排版预设与截图（经典简报 + 纯白底是外观区右下那颗独立按钮）
  await js(`(() => { const b = [...document.querySelectorAll('.modal-mask .rp-classic-btn')].find(x => x.textContent.trim() === '经典外观'); if (b) b.click(); return !!b })()`)
  await sleep(350)
  await js(`(() => { const m = document.querySelector('.modal-mask'); if (m) m.click(); return !!m })()`)
  await sleep(400)
  check('点遮罩可关闭外观弹窗', await js(`!document.querySelector('.modal-mask .edit-popup.rp-look')`))
  check('「经典外观」按钮一次恢复经典简报 + 纯白（与历史外观一致）', await js(`(() => {
    const w = document.querySelector('.rp-wrap')
    return w.className.includes('rp-theme-classic') && !w.style.background.includes('gradient')
  })()`))

  // ── 画布背景图：注入一套分区数据，验证渲染 / 互斥 / 分割线 ──
  // 图片素材没法在冒烟里选文件，这里直接写一份最小 dataURL 进图库。
  await js(`(() => {
    const img = { id: 'img1', name: 'smoke', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', w: 1, h: 1 }
    const zones = { endfield: { on: true, zones: [
      { id: 'z1', x: 0, y: 0, w: 50, h: 100, imageId: 'img1', crop: { x: 0, y: 0, w: 100, h: 50 }, dim: 20, divider: { side: 'right', width: 4, color: '#ff0000' } },
      { id: 'z2', x: 50, y: 0, w: 50, h: 100, imageId: 'img1', crop: { x: 0, y: 0, w: 100, h: 100 }, dim: 0, divider: { side: 'none', width: 3, color: '' } },
    ] } }
    localStorage.setItem('tr-report-zone-images', JSON.stringify([img]))
    localStorage.setItem('tr-report-zones', JSON.stringify(zones))
    return true
  })()`)
  // 分区数据按游戏读：切到另一个游戏再切回来，才会重新读取 localStorage
  const reloadZones = async () => {
    await js(`(() => { const t = [...document.querySelectorAll('.rp-game-tabs button')].find(x => !x.classList.contains('active')); if (t) t.click(); return !!t })()`)
    await sleep(500)
    await js(`(() => { const t = [...document.querySelectorAll('.rp-game-tabs button')].find(x => x.textContent.includes('终末地')); if (t) t.click(); return !!t })()`)
    await sleep(700)
  }
  await reloadZones()
  const zoneView = await js(`(() => {
    const wrap = document.querySelector('.rp-wrap')
    const nodes = [...document.querySelectorAll('.rp-wrap .rp-zone')]
    const first = nodes[0]
    return {
      count: nodes.length,
      bg: first ? first.style.backgroundImage.slice(0, 32) : '',
      size: first ? first.style.backgroundSize : '',
      line: document.querySelectorAll('.rp-wrap .rp-zone-line').length,
      canvasBg: wrap ? wrap.style.background : '',
    }
  })()`)
  console.log('    背景图：', JSON.stringify(zoneView))
  check('画布背景图：两个区域都渲染出来', zoneView.count === 2)
  check('画布背景图：底图用的是导入的图片', zoneView.bg.startsWith('url("data:image'))
  check('画布背景图：取景换算落成 background-size', zoneView.size.split(' ').length === 2 && zoneView.size !== '100% 100%')
  check('画布背景图：分割线按配置渲染（右缘一条）', zoneView.line === 1)
  check('画布背景图与画布背景互斥（开启时不套用背景）', zoneView.canvasBg === '')
  await shot('19c-report-zones')
  // 清理注入的数据，避免影响后面的排版预设截图
  await js(`(() => { localStorage.removeItem('tr-report-zones'); localStorage.removeItem('tr-report-zone-images'); return true })()`)
  await reloadZones()

  await js(`(() => { const b = [...document.querySelectorAll('.rc-global-btn')].find(x => x.textContent.includes('排版')); if (b) b.click(); return !!b })()`)
  await sleep(400)
  // 起点确定：显式回到原版预设（seed 已清掉保存的布局，这里再兜一层）
  await clickText('.rp-chip', '原版')
  await sleep(500)
  await shot('15-report-panel')
  await clickText('.rp-chip', '信息目录式'); await sleep(800); await shot('16-report-index')
  await clickText('.rp-chip', '宣传展示式'); await sleep(800); await shot('17-report-promo')

  await clickText('.rp-chip', '原版'); await sleep(800)

  // 坐标定位（12 列网格）：坐标面板 / 改 X / 移出到未编排区
  await shot('18-report-coords')
  await js(`(() => {
    const rows = [...document.querySelectorAll('.rp-unplaced-row')]
    const row = rows.find(r => r.textContent.includes('日常'))
    if (!row) return false
    const inp = row.querySelectorAll('.rp-num')[2]
    inp.value = '4'; inp.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(500)
  await js(`(() => {
    const row = [...document.querySelectorAll('.rp-unplaced-row')].find(r => r.textContent.includes('日常'))
    if (!row) return false
    const inp = row.querySelectorAll('.rp-num')[2]
    inp.value = '12'; inp.dispatchEvent(new Event('change', { bubbles: true }))
    return true
  })()`)
  await sleep(400)
  await shot('19-report-conflict')

  // ── 自定义 key 游戏的资源行：切走再切回不能丢 ──
  // 回归点：资源名只存在草稿里（没有配全局预设）时，切游戏会让「内置预设」那条链路
  // 把资源项覆盖成空，于是画布上整块消失，要等下一次无关更新才回来。
  await js(`(() => {
    const games = JSON.parse(localStorage.getItem('tr-games') || '[]')
    if (!games.some(g => g.id === 'probekey')) {
      games.push({ id:'probekey', name:'探针游戏', short:'PB', order:99, enabled:true, archived:false, services:[] })
      localStorage.setItem('tr-games', JSON.stringify(games))
    }
    const d = JSON.parse(localStorage.getItem('tr-report-draft') || '{}')
    d.probekey = { text: {}, daily: [], weekly: [], resources: ['探针树脂', '探针原石'], layout: [] }
    localStorage.setItem('tr-report-draft', JSON.stringify(d))
    return true
  })()`)
  await win.webContents.reload()
  await sleep(2200)
  await js(`(() => { const b = [...document.querySelectorAll('.rc-sub-func-btn')].find(x => (x.title||'') === '代肝日报'); if (b) b.click(); return !!b })()`)
  await sleep(1200)
  const resCountOf = name => js(`(() => {
    const tab = [...document.querySelectorAll('.rp-game-tabs button')].find(x => x.textContent.includes(${JSON.stringify(name)}))
    if (!tab) return -1
    tab.click()
    return document.querySelectorAll('.rp-wrap .rp-res-row').length
  })()`)
  await resCountOf('探针游戏')
  await sleep(500)
  const probeFirst = await js(`document.querySelectorAll('.rp-wrap .rp-res-row').length`)
  await resCountOf('终末地')
  await sleep(500)
  const probeAfterSwitch = await resCountOf('探针游戏')
  await sleep(500)
  const probeBack = await js(`document.querySelectorAll('.rp-wrap .rp-res-row').length`)
  check('自定义 key 游戏：切走再切回，资源行不被清空', probeFirst === 2 && probeBack === 2, { probeFirst, probeAfterSwitch, probeBack })

  check('渲染进程无错误日志', errors.length === 0, errors.slice(0, 5))
  if (failures.length) {
    console.log('\nUI SMOKE FAILED:')
    failures.forEach(f => console.log('  ✗ ' + f))
    console.log('  页面堆栈：', await js(`JSON.stringify((window.__errs || []).slice(0, 3), null, 1)`))
    console.log('shots -> ' + OUT)
    await sleep(200)
    app.exit(1)
    return
  }
  console.log('\nUI SMOKE PASSED (shots -> ' + OUT + ')')
  await sleep(200)
  app.exit(0)
}

app.whenReady()
  .then(main)
  .catch(e => {
    console.log('FATAL ' + (e && e.stack || e))
    app.exit(2)
  })
