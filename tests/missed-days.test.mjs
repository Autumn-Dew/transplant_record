// 漏做补偿：跳过不补（客户那天不用托管），漏做补（真的忘了）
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

const svc = await import('../src/services/projectService.js')
const { projectsRepo, completionsRepo, gamesRepo } = await import('../src/data/repos.js')
const { PLAN_MODE, STATE } = await import('../src/domain/project.js')
const { RESULT } = await import('../src/domain/completion.js')
const { todayLocal, addDays } = await import('../src/utils/date.js')

function reset() {
  store.clear()
  projectsRepo.replaceAll([])
  completionsRepo.replaceAll([])
  gamesRepo.reload()
}

function makeHosting(extra = {}) {
  return svc.createProject({
    account: '13800138000', game: 'endfield', service: '普托', status: 2,
    plannedTimes: 30, hostStart: '2026-05-01', hostEnd: '2026-05-30',
    totalFee: 30, wechatName: '老板A', preferredPlatform: 'wechat',
    ...extra,
  })
}

function record(projectId, day, result = RESULT.DONE) {
  return {
    id: 'c-' + day + '-' + Math.random().toString(36).slice(2, 6),
    projectId, taskId: projectId, result, wasHosting: true, completedDate: day, date: day,
  }
}

test('首次核对只落游标，不追历史（老数据不会被一次性拉长结束日）', () => {
  reset()
  const p = makeHosting()
  completionsRepo.replaceAll([record(p.id, '2026-05-01')])   // 只做过一天

  assert.equal(svc.reconcileMissedDays({ today: '2026-05-20' }), 1, '只写游标')
  const after = projectsRepo.find(p.id)
  assert.equal(after.host.endDate, '2026-05-30', '结束日不变')
  assert.equal(after.host.missedCheckedTo, '2026-05-20')
})

test('漏做的天把结束日补回来：周期天数同步，计划次数不涨', () => {
  reset()
  const p = makeHosting()
  // 游标先落在 5/08
  svc.reconcileMissedDays({ today: '2026-05-08' })
  // 5/08、5/09 都没做（也没跳过）→ 下次核对时补 2 天
  completionsRepo.replaceAll([record(p.id, '2026-05-07')])
  assert.equal(svc.reconcileMissedDays({ today: '2026-05-10' }), 1)

  const after = projectsRepo.find(p.id)
  assert.equal(after.host.endDate, '2026-06-01', '5/30 + 2 天')
  assert.equal(after.host.cycleDays, 32, '周期天数跟着结束日同步')
  assert.equal(after.host.plannedTimes, 30, '计划次数不跟着涨（是补回来，不是多做）')
  assert.equal(after.host.missedCheckedTo, '2026-05-10')
})

test('跳过 = 那天客户不用做：结束日当场顺延一天，计划次数不消耗', () => {
  reset()
  const T = todayLocal()
  const p = svc.createProject({
    account: '1', game: 'endfield', service: '普托', status: 2,
    plannedTimes: 30, hostStart: T, hostEnd: addDays(T, 29), totalFee: 30,
  })
  const before = projectsRepo.find(p.id).host
  assert.equal(before.cycleDays, 30)

  assert.equal(svc.confirmExecution(p.id, { result: RESULT.SKIPPED }).ok, true)
  const after = projectsRepo.find(p.id).host
  assert.equal(after.endDate, addDays(before.endDate, 1), '结束日顺延一天')
  assert.equal(after.cycleDays, 31, '周期天数跟着同步')
  assert.equal(after.plannedTimes, 30, '计划次数不消耗（补出来的那天用来做这一趟）')
  assert.equal(after.completedTimes, 0)
  assert.equal(after.skippedTimes, 1)
})

test('跳过日已经顺延过，漏做补偿不会再补一次', () => {
  reset()
  const T = todayLocal()
  const yesterday = addDays(T, -1)
  const p = svc.createProject({
    account: '1', game: 'endfield', service: '普托', status: 2,
    plannedTimes: 30, hostStart: addDays(T, -5), hostEnd: addDays(T, 25), totalFee: 30,
  })
  svc.reconcileMissedDays({ today: yesterday })          // 游标落在昨天
  completionsRepo.replaceAll([record(p.id, yesterday, RESULT.SKIPPED)])
  const endBefore = projectsRepo.find(p.id).host.endDate

  svc.reconcileMissedDays({ today: T })                   // 只扫昨天：有跳过记录 → 不补
  assert.equal(projectsRepo.find(p.id).host.endDate, endBefore, '不会对跳过日重复顺延')
})

test('漏做与跳过混在一起：只补漏掉的那天', () => {
  reset()
  const p = makeHosting()
  svc.reconcileMissedDays({ today: '2026-05-08' })
  completionsRepo.replaceAll([
    record(p.id, '2026-05-08', RESULT.SKIPPED),
    // 5/09 什么都没记 → 算漏
  ])
  svc.reconcileMissedDays({ today: '2026-05-10' })
  const after = projectsRepo.find(p.id)
  assert.equal(after.host.endDate, '2026-05-31', '5/30 + 1 天')
})

test('幂等：同一天反复核对不会重复顺延', () => {
  reset()
  const p = makeHosting()
  svc.reconcileMissedDays({ today: '2026-05-08' })
  svc.reconcileMissedDays({ today: '2026-05-10' })
  const once = projectsRepo.find(p.id).host.endDate
  assert.equal(svc.reconcileMissedDays({ today: '2026-05-10' }), 0)
  assert.equal(projectsRepo.find(p.id).host.endDate, once)
})

test('过期一天以内仍补（结束日当天的遗漏），超过就不追', () => {
  reset()
  const p = makeHosting()
  svc.reconcileMissedDays({ today: '2026-05-30' })
  // 5/30 是结束日、当天没做；次日打开时补回来
  svc.reconcileMissedDays({ today: '2026-05-31' })
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-05-31')

  // 再过一天（已过期一天以上）就不再追
  svc.reconcileMissedDays({ today: '2026-07-10' })
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-05-31', '过期一天以上不再自动补')
})

test('暂停中的项目不补（暂停期间本来就不消耗天数）', () => {
  reset()
  const p = makeHosting()
  svc.reconcileMissedDays({ today: '2026-05-08' })
  projectsRepo.update(p.id, { state: STATE.PAUSED })
  assert.equal(svc.reconcileMissedDays({ today: '2026-05-10' }), 0)
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-05-30')
})

test('每周计划：非计划日不算漏', () => {
  reset()
  // 2026-05-04 起，只排周一（weekday 1）
  const p = makeHosting({
    plannedTimes: 5,
    hostStart: '2026-05-04', hostEnd: '2026-05-31',
    planMode: PLAN_MODE.WEEKLY, planWeekdays: [1],
  })
  svc.reconcileMissedDays({ today: '2026-05-18' })
  // 5/18 是周一、该做但没记录 → 补 1 天
  svc.reconcileMissedDays({ today: '2026-05-19' })
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-06-01', '只补计划日那 1 天')

  // 5/19 ~ 5/25 里只有 5/25（周一）该做；做了就不该再动结束日
  completionsRepo.replaceAll([record(p.id, '2026-05-25')])
  svc.reconcileMissedDays({ today: '2026-05-26' })
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-06-01', '计划日做了就不再补')

  // 5/26 ~ 6/01 里 6/01 是周一、没做 → 再补 1 天
  svc.reconcileMissedDays({ today: '2026-06-02' })
  assert.equal(projectsRepo.find(p.id).host.endDate, '2026-06-02', '漏掉的下一个计划日继续补')
})
