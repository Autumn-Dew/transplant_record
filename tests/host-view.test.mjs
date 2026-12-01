// 托管口径统一（hostView）+ 删记录回退进度
//
// 目的：所有页面显示「托管日期 / 天数 / 第几天 / 剩余天数 / 剩余次数」都来自
// domain/project.js 的 hostView，这里把口径钉死，避免以后又各算一套。
import test from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => { store.set(k, String(v)) },
  removeItem: k => { store.delete(k) },
  clear: () => store.clear(),
  key: i => [...store.keys()][i],
  get length() { return store.size },
}
globalThis.window = { dispatchEvent: () => {}, addEventListener: () => {}, removeEventListener: () => {} }

const {
  hostView, hostProgress, hostDueText, hostLeftLabel, hostDayText, hostAlert,
  normalizeProject, KIND, STATE,
} = await import('../src/domain/project.js')
const svc = await import('../src/services/projectService.js')
const { projectsRepo, completionsRepo, gamesRepo } = await import('../src/data/repos.js')
const { RESULT } = await import('../src/domain/completion.js')
const { todayLocal, addDays } = await import('../src/utils/date.js')

function hostingProject(host, extra = {}) {
  return normalizeProject({
    id: 'p1', kind: KIND.HOSTING, status: 2, state: STATE.ACTIVE,
    account: '13800138000', game: '终末地', service: '普托',
    createdAt: '2026-05-01T12:00:00.000Z',
    host: { cycleDays: 30, plannedTimes: 30, completedTimes: 0, ...host },
    ...extra,
  })
}

const BASE_HOST = { startDate: '2026-05-01', endDate: '2026-05-30' }

test('hostView：天数含首尾，第几天从 1 起', () => {
  const v = hostView(hostingProject(BASE_HOST), { today: '2026-05-10' })
  assert.equal(v.totalDays, 30)
  assert.equal(v.dayIndex, 10)
  assert.equal(v.startDate, '2026-05-01')
  assert.equal(v.endDate, '2026-05-30')
})

test('hostView：剩余天数不含今天 —— 今天到期 = 0，过期 = 负数', () => {
  assert.equal(hostView(hostingProject(BASE_HOST), { today: '2026-05-10' }).daysLeft, 20)
  assert.equal(hostView(hostingProject(BASE_HOST), { today: '2026-05-30' }).daysLeft, 0)
  assert.equal(hostView(hostingProject(BASE_HOST), { today: '2026-06-02' }).daysLeft, -3)
})

test('hostView：未开始 → 第 0 天、剩余 = 整段天数', () => {
  const v = hostView(hostingProject(BASE_HOST), { today: '2026-04-20' })
  assert.equal(v.started, false)
  assert.equal(v.dayIndex, 0)
  assert.equal(v.daysLeft, 30)
})

test('hostView：过了结束日，第几天锁在总天数', () => {
  const v = hostView(hostingProject(BASE_HOST), { today: '2026-06-10' })
  assert.equal(v.dayIndex, 30)
  assert.equal(v.expired, true)
})

test('hostView：次数与百分比', () => {
  const v = hostView(hostingProject({ ...BASE_HOST, plannedTimes: 30, completedTimes: 9 }), { today: '2026-05-10' })
  assert.equal(v.planned, 30)
  assert.equal(v.completed, 9)
  assert.equal(v.remaining, 21)
  assert.equal(v.percent, 30)
})

test('hostProgress 兼容字段仍然齐全（旧调用点不必改）', () => {
  const p = hostProgress(hostingProject({ ...BASE_HOST, plannedTimes: 30, completedTimes: 8 }), { today: '2026-05-10' })
  assert.equal(p.planned, 30)
  assert.equal(p.completed, 8)
  assert.equal(p.remaining, 22)
  assert.equal(p.totalDays, 30)
})

test('统一文案：到期提示 / 短标签 / 第几天', () => {
  const mid = hostView(hostingProject(BASE_HOST), { today: '2026-05-10' })
  const due = hostView(hostingProject(BASE_HOST), { today: '2026-05-30' })
  const late = hostView(hostingProject(BASE_HOST), { today: '2026-06-02' })
  const notYet = hostView(hostingProject(BASE_HOST), { today: '2026-04-20' })
  // 全部按「含今天」：今天到期 = 还剩 1 天 / 剩余 1 天
  assert.equal(hostDueText(mid), '还剩 21 天')
  assert.equal(hostDueText(due), '还剩 1 天')
  assert.equal(hostDueText(late), '已过期 3 天')
  assert.equal(hostLeftLabel(mid), '剩余 21 天')
  assert.equal(hostLeftLabel(due), '剩余 1 天')
  assert.equal(hostLeftLabel(late), '已过期 3 天')
  assert.equal(hostDayText(mid), '第 10 天')
  assert.equal(hostDayText(notYet), '未开始')
})

test('天数以真实起止为准：cycleDays 与日期不一致时取日期', () => {
  // 不经 normalizeProject 的原始对象（旧数据 / 手工构造）也按日期算，避免两套口径
  const raw = {
    id: 'legacy', kind: 'hosting', status: 2, state: 'active',
    host: { startDate: '2026-05-01', endDate: '2026-05-31', cycleDays: 30, plannedTimes: 30 },
  }
  assert.equal(hostView(raw, { today: '2026-05-10' }).totalDays, 31)
  // 经过规范化后日期会被 `开始日 + 天数 − 1` 校正，两者一致
  const normalized = hostingProject({ startDate: '2026-05-01', endDate: '2026-05-31', cycleDays: 30 })
  assert.equal(hostView(normalized, { today: '2026-05-10' }).totalDays, 30)
  assert.equal(normalized.host.endDate, '2026-05-30')
})

/* ══════════════════════════════════════════════════════════════════
   临期 / 做不完的警示（hostAlert）：不只看天数，也看次数
   ══════════════════════════════════════════════════════════════════ */

const viewAt = (today, host = {}) => hostView(hostingProject({ ...BASE_HOST, ...host }), { today })

test('hostAlert：过期 → level 3，并带上剩余次数', () => {
  const a = hostAlert(viewAt('2026-06-02', { plannedTimes: 30, completedTimes: 28 }))
  assert.equal(a.level, 3)
  assert.equal(a.kind, 'expired')
  assert.equal(a.short, '已过期')
  assert.equal(a.full, '已过期 3 天，还剩 2 次')
})

test('hostAlert：只剩今天（可做 1 天）→ 两侧加粗', () => {
  const a = hostAlert(viewAt('2026-05-30', { plannedTimes: 30, completedTimes: 29 }))
  assert.equal(a.tone, 'bars')
  assert.equal(a.short, '剩 1 天')
  assert.equal(a.full, '只剩今天最后 1 天到期，还剩 1 次')
})

test('hostAlert：天数还宽裕但次数做不完 → level 2', () => {
  // 5/20 时还能做 11 天，却还有 20 次要补
  const a = hostAlert(viewAt('2026-05-20', { plannedTimes: 30, completedTimes: 10 }))
  assert.equal(a.level, 2)
  assert.equal(a.kind, 'short')
  assert.equal(a.tone, 'bars')
  assert.match(a.full, /还差 9 次做不完/)
})

test('hostAlert：一天能做多次的项目不会误报做不完', () => {
  const plan = { mode: 'daily', weekdays: [], timesPerDay: 2 }
  const a = hostAlert(viewAt('2026-05-20', { plannedTimes: 60, completedTimes: 40, plan }))
  assert.equal(a, null, '11 天 × 2 次 = 22 容量，剩 20 次做得完')
})

test('hostAlert：按「还能做几天」（含今天）分三档 —— 1 天两侧、2 天中间、3 天只有细框', () => {
  // 可做 1 天：只有今天（5/30 就是结束日）
  const d1 = hostAlert(viewAt('2026-05-30', { plannedTimes: 30, completedTimes: 29 }))
  assert.equal(d1.tone, 'bars', '可做 1 天：顶部两侧加粗')
  assert.equal(d1.short, '剩 1 天')

  // 可做 2 天：今天 + 明天
  const d2 = hostAlert(viewAt('2026-05-29', { plannedTimes: 30, completedTimes: 29 }))
  assert.equal(d2.tone, 'mid', '可做 2 天：顶部中间加粗')
  assert.equal(d2.short, '剩 2 天')

  // 可做 3 天
  const d3 = hostAlert(viewAt('2026-05-28', { plannedTimes: 30, completedTimes: 27 }))
  assert.equal(d3.tone, 'plain', '可做 3 天：只有细红框')
  assert.equal(d3.short, '剩 3 天')

  // 三档必须互不相同，否则界面上会看不出差别
  assert.equal(new Set([d1.tone, d2.tone, d3.tone]).size, 3)

  // 可做 4 天以上不提示（这条用进度不高、次数也做得完的组合）
  assert.equal(hostAlert(viewAt('2026-05-27', { plannedTimes: 30, completedTimes: 26 })), null)
})

test('hostAlert：可做 3 天以内即使做不完，也按天数档位显示', () => {
  // 可做 3 天却还有 5 次要补 → 边框仍按「剩 3 天」的细红框
  const a = hostAlert(viewAt('2026-05-28', { plannedTimes: 30, completedTimes: 25 }))
  assert.equal(a.kind, 'short')
  assert.equal(a.tone, 'plain')
})

test('hostAlert：接近完成（≥90%）也提醒续费', () => {
  const a = hostAlert(viewAt('2026-05-10', { plannedTimes: 30, completedTimes: 28 }))
  assert.equal(a.level, 1)
  assert.equal(a.kind, 'almost')
  assert.match(a.full, /快结束了/)
})

test('hostAlert：一切正常时不打扰', () => {
  assert.equal(hostAlert(viewAt('2026-05-10', { plannedTimes: 30, completedTimes: 20 })), null)
  assert.equal(hostAlert(null), null)
})

/* ══════════════════════════════════════════════════════════════════
   删执行记录 → 回退项目进度（以项目记录的完成次数为准）
   ══════════════════════════════════════════════════════════════════ */

function resetRepos() {
  store.clear()
  projectsRepo.replaceAll([])
  completionsRepo.replaceAll([])
  gamesRepo.reload()
}

const TODAY = todayLocal()

function makeHosting(overrides = {}) {
  return svc.createProject({
    account: '13800138000', game: 'endfield', service: '普托', status: 2,
    plannedTimes: 3, hostStart: TODAY, hostEnd: addDays(TODAY, 20),
    totalFee: 30, wechatName: '老板A', preferredPlatform: 'wechat',
    ...overrides,
  })
}

function doneRecord(projectId, extra = {}) {
  return {
    id: 'c-' + Math.random().toString(36).slice(2, 8),
    projectId,
    result: RESULT.DONE,
    wasHosting: true,
    completedDate: TODAY,
    ...extra,
  }
}

test('删掉一条已完成记录 → 项目完成次数回退、剩余次数增加、今日确认可重做', () => {
  resetRepos()
  const p = makeHosting()
  projectsRepo.update(p.id, {
    host: { ...p.host, completedTimes: 2 },
    lastConfirmDate: TODAY,
  })
  const rec = doneRecord(p.id)
  completionsRepo.replaceAll([rec])

  svc.releaseCompletionProgress([rec])

  const after = projectsRepo.find(p.id)
  assert.equal(after.host.completedTimes, 1)
  assert.equal(after.remainingDays, 2)
  assert.equal(after.lastConfirmDate, '', '今天那条被删掉后应允许重新确认')
})

test('删记录不会把「次数用尽而完成」的项目卡在已完成状态', () => {
  resetRepos()
  const p = makeHosting({ plannedTimes: 3 })
  projectsRepo.update(p.id, {
    host: { ...p.host, completedTimes: 3 },
    state: STATE.COMPLETED,
    status: 0,
    completedAt: new Date().toISOString(),
  })
  const rec = doneRecord(p.id, { completedDate: addDays(TODAY, -1) })
  completionsRepo.replaceAll([rec])

  svc.releaseCompletionProgress([rec])

  const after = projectsRepo.find(p.id)
  assert.equal(after.host.completedTimes, 2)
  assert.equal(after.state, STATE.ACTIVE)
  assert.equal(after.status, 2)
  assert.equal(after.completedAt, '')
})

test('只扣「托管 + 已完成」的记录；归档项目不动', () => {
  resetRepos()
  const hosting = makeHosting()
  projectsRepo.update(hosting.id, { host: { ...hosting.host, completedTimes: 2 } })
  const archived = makeHosting({ account: '13900139000' })
  svc.archiveProject(archived.id)
  const archivedBefore = projectsRepo.find(archived.id).host.completedTimes

  svc.releaseCompletionProgress([
    doneRecord(hosting.id),
    doneRecord(hosting.id, { result: RESULT.SKIPPED }),      // 跳过不计进度
    doneRecord(hosting.id, { wasHosting: false }),           // 单次项目不属于托管进度
    doneRecord(archived.id),                                 // 已归档：跳过
  ])

  assert.equal(projectsRepo.find(hosting.id).host.completedTimes, 1)
  assert.equal(projectsRepo.find(archived.id).host.completedTimes, archivedBefore)
})

test('没有可回退的记录时什么都不写', () => {
  resetRepos()
  const p = makeHosting()
  projectsRepo.update(p.id, { host: { ...p.host, completedTimes: 1 } })
  svc.releaseCompletionProgress([])
  svc.releaseCompletionProgress([doneRecord('不存在的项目')])
  assert.equal(projectsRepo.find(p.id).host.completedTimes, 1)
})
