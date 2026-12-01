// 老数据校正（迁移）+ 数据体检（面板）
//
// 迁移只敢修派生字段（天数 / 剩余次数 / 记录结构），改「已完成次数」必须由用户在
// 数据体检里确认 —— 这里把两条路径的行为都钉住。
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
  repairHostRecords, repairCompletionFields, dedupeHostingCompletions,
} = await import('../src/domain/migrate.js')
const { inspectHosts, applyRecordTruth } = await import('../src/services/healthCheck.js')
const { projectsRepo, completionsRepo, gamesRepo } = await import('../src/data/repos.js')
const { STATE } = await import('../src/domain/project.js')
const { todayLocal, addDays } = await import('../src/utils/date.js')
const svc = await import('../src/services/projectService.js')

/* ── 纯函数：迁移时的安全校正 ── */

test('repairHostRecords：plannedTimes / remainingDays 按已完成校正（日期一致性交给 normalize）', () => {
  const raw = {
    id: 'p1', kind: 'hosting', status: 2, state: 'active',
    createdAt: '2026-05-01T12:00:00.000Z',
    host: {
      startDate: '2026-05-01', endDate: '2026-05-30', cycleDays: 30,
      plannedTimes: 5, completedTimes: 8, // 已完成 > 计划（历史脏数据）
    },
    remainingDays: 12,
  }
  const { records, changed } = repairHostRecords([raw])
  const p = records[0]
  assert.equal(changed, 1)
  assert.equal(p.host.plannedTimes, 8, '计划次数不低于已完成')
  assert.equal(p.remainingDays, 0, '剩余次数不为负')
  // cycleDays 与结束日的一致性由 normalizeProject 维护（开始日 + 天数 − 1）
  assert.equal(p.host.cycleDays, 30)
  assert.equal(p.host.endDate, '2026-05-30')
})

test('repairHostRecords：已经一致的数据原样返回（引用不变）', () => {
  const raw = {
    id: 'p2', kind: 'hosting', status: 2, state: 'active',
    createdAt: '2026-05-01T12:00:00.000Z',
    host: { startDate: '2026-05-01', endDate: '2026-05-30', cycleDays: 30, plannedTimes: 30, completedTimes: 4 },
    remainingDays: 26,
  }
  const { records, changed } = repairHostRecords([raw])
  assert.equal(changed, 0)
  assert.equal(records[0], raw)
})

test('repairHostRecords：单次项目不碰', () => {
  const raw = { id: 'o1', kind: 'oneoff', status: 1, state: 'pending', remainingDays: 1 }
  const { records, changed } = repairHostRecords([raw])
  assert.equal(changed, 0)
  assert.equal(records[0], raw)
})

test('repairCompletionFields：只补关联字段（wasHosting 保持原样，不凭空添加）', () => {
  const untouched = { id: 'c2', projectId: 'none', taskId: 'none', result: 'done', wasHosting: false }
  const { records, changed } = repairCompletionFields([
    { id: 'c1', taskId: 'p1', date: '2026-05-02' },
    untouched,
  ])
  assert.equal(changed, 1)
  assert.equal(records[0].projectId, 'p1')
  assert.equal(records[0].completedDate, '2026-05-02')
  assert.equal(records[0].result, 'done')
  assert.equal('wasHosting' in records[0], false, '历史形态不补 wasHosting')
  assert.equal(records[1], untouched, '没变化的记录原样保留')
})

test('dedupeHostingCompletions：同项目同日多条已完成只留最新一条', () => {
  const projects = [{ id: 'p1', kind: 'hosting', host: { plan: { timesPerDay: 1 } } }]
  const list = [
    { id: 'c2', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: true, time: '20:00:00' },
    { id: 'c1', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: true, time: '09:00:00' },
    { id: 'c3', projectId: 'p1', completedDate: '2026-05-03', result: 'done', wasHosting: true, time: '09:00:00' },
  ]
  const { records, removed } = dedupeHostingCompletions(list, projects)
  assert.equal(removed, 1)
  assert.equal(records.length, 2)
  assert.equal(records[0].id, 'c2', '保留时间更晚的那条')
  assert.equal(records[1].id, 'c3', '不同日期保留')
})

test('dedupeHostingCompletions：一天多次是合法配置的项目不去重', () => {
  const projects = [{ id: 'p1', kind: 'hosting', host: { plan: { timesPerDay: 2 } } }]
  const list = [
    { id: 'c1', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: true },
    { id: 'c2', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: true },
  ]
  const { records, removed } = dedupeHostingCompletions(list, projects)
  assert.equal(removed, 0)
  assert.equal(records.length, 2)
})

test('dedupeHostingCompletions：单次项目的记录、跳过/异常记录都不参与去重', () => {
  const projects = [{ id: 'p1', kind: 'hosting', host: { plan: { timesPerDay: 1 } } }]
  const list = [
    { id: 'c1', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: false },
    { id: 'c2', projectId: 'p1', completedDate: '2026-05-02', result: 'done', wasHosting: false },
    { id: 'c3', projectId: 'p1', completedDate: '2026-05-02', result: 'skipped', wasHosting: true },
    { id: 'c4', projectId: 'p1', completedDate: '2026-05-02', result: 'skipped', wasHosting: true },
  ]
  const { removed } = dedupeHostingCompletions(list, projects)
  assert.equal(removed, 0)
})

/* ── 体检 + 校正（走真实 repo） ── */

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
    plannedTimes: 6, hostStart: addDays(TODAY, -5), hostEnd: addDays(TODAY, 20),
    totalFee: 30, wechatName: '老板A', preferredPlatform: 'wechat',
    ...overrides,
  })
}

function doneRecord(projectId, day = TODAY) {
  return { id: 'c-' + Math.random().toString(36).slice(2, 8), projectId, result: 'done', wasHosting: true, completedDate: day }
}

test('inspectHosts：只列出「已完成次数 ≠ 记录条数」的托管，排除归档', () => {
  resetRepos()
  const bad = makeHosting({ account: '1' })
  projectsRepo.update(bad.id, { host: { ...bad.host, completedTimes: 4 } })
  completionsRepo.replaceAll([doneRecord(bad.id), doneRecord(bad.id, addDays(TODAY, -1))])

  const clean = makeHosting({ account: '2' })
  projectsRepo.update(clean.id, { host: { ...clean.host, completedTimes: 1 } })
  completionsRepo.replaceAll([...completionsRepo.plain(), doneRecord(clean.id)])

  const archived = makeHosting({ account: '3' })
  svc.archiveProject(archived.id)

  const rows = inspectHosts()
  assert.equal(rows.length, 1)
  assert.equal(rows[0].id, String(bad.id))
  assert.equal(rows[0].completed, 4)
  assert.equal(rows[0].records, 2)
  assert.equal(rows[0].diff, 2)
  assert.equal(rows[0].kind, 'over')
})

test('applyRecordTruth：按记录校正完成次数、剩余次数，并把「次数用尽」的项目退回托管中', () => {
  resetRepos()
  const p = makeHosting()
  projectsRepo.update(p.id, {
    host: { ...p.host, plannedTimes: 2, completedTimes: 2 },
    state: STATE.COMPLETED,
    status: 0,
    completedAt: new Date().toISOString(),
  })
  completionsRepo.replaceAll([doneRecord(p.id)])

  assert.equal(applyRecordTruth([p.id]), 1)
  const after = projectsRepo.find(p.id)
  assert.equal(after.host.completedTimes, 1)
  assert.equal(after.remainingDays, 1)
  assert.equal(after.state, STATE.ACTIVE)
  assert.equal(after.status, 2)
  assert.equal(inspectHosts().length, 0, '校正后不再出现在体检里')
})

test('applyRecordTruth：不动已归档项目', () => {
  resetRepos()
  const p = makeHosting()
  svc.archiveProject(p.id)
  const before = projectsRepo.find(p.id).host.completedTimes
  completionsRepo.replaceAll([])
  assert.equal(applyRecordTruth([]), 0)
  assert.equal(projectsRepo.find(p.id).host.completedTimes, before)
})
