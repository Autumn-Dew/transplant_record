import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { recoverDataFromOtherDirs } = require('../electron/recovery.cjs')

async function makeAppData(layout) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tr-recover-'))
  const appData = path.join(root, 'appData')
  await fs.mkdir(appData, { recursive: true })
  for (const [dirName, files] of Object.entries(layout)) {
    const dataDir = path.join(appData, dirName, 'data')
    await fs.mkdir(dataDir, { recursive: true })
    for (const [fileName, { body, mtime }] of Object.entries(files)) {
      const p = path.join(dataDir, fileName)
      await fs.writeFile(p, body, 'utf8')
      if (mtime) await fs.utimes(p, mtime, mtime)
    }
  }
  return { root, appData }
}

const older = new Date('2026-03-01T10:00:00Z')
const newer = new Date('2026-12-06T10:00:00Z')

test('乱码目录里更新的数据会补回正常目录，旧文件留 .bak', async () => {
  const { root, appData } = await makeAppData({
    '代肝记录': {
      'boosting-records.json': { body: '[{"id":"old"}]', mtime: older },
      'games.json': { body: '{"games":["old"]}', mtime: older },
    },
    '浠ｈ倽璁板綍': {
      'boosting-records.json': { body: '[{"id":"new"}]', mtime: newer },
    },
  })
  const targetDir = path.join(appData, '代肝记录')

  const res = await recoverDataFromOtherDirs({ appData, targetDir })

  const records = await fs.readFile(path.join(targetDir, 'data', 'boosting-records.json'), 'utf8')
  assert.equal(records, '[{"id":"new"}]', '取较新的那份')
  const bak = await fs.readFile(path.join(targetDir, 'data', 'boosting-records.json.bak'), 'utf8')
  assert.equal(bak, '[{"id":"old"}]', '被覆盖前留了 .bak')
  // 只有乱码目录里才有的文件补进来
  assert.deepEqual(res.recovered.map(r => r.file), ['boosting-records.json'])
  // games.json 乱码目录里没有 → 保持原样
  const games = await fs.readFile(path.join(targetDir, 'data', 'games.json'), 'utf8')
  assert.equal(games, '{"games":["old"]}')

  await fs.rm(root, { recursive: true, force: true })
})

test('现有文件更新时不被旧目录覆盖', async () => {
  const { root, appData } = await makeAppData({
    '代肝记录': {
      'workdiary.json': { body: '[{"day":"today"}]', mtime: newer },
    },
    '浠ｈ倽璁板綍': {
      'workdiary.json': { body: '[{"day":"yesterday"}]', mtime: older },
    },
  })
  const targetDir = path.join(appData, '代肝记录')

  const res = await recoverDataFromOtherDirs({ appData, targetDir })

  const body = await fs.readFile(path.join(targetDir, 'data', 'workdiary.json'), 'utf8')
  assert.equal(body, '[{"day":"today"}]', '不用旧数据覆盖新数据')
  assert.deepEqual(res.recovered, [])
  assert.deepEqual(res.sources.length, 1, '仍然认为它是候选（只是没更新）')

  await fs.rm(root, { recursive: true, force: true })
})

test('其它软件的同名 data 目录不会被当成我们的数据', async () => {
  const { root, appData } = await makeAppData({
    '代肝记录': {
      'boosting-records.json': { body: '[]', mtime: older },
    },
    '某个别的软件': {
      'settings.json': { body: '{}', mtime: newer },
      'cache.json': { body: '{}', mtime: newer },
    },
  })
  const targetDir = path.join(appData, '代肝记录')

  const res = await recoverDataFromOtherDirs({ appData, targetDir })

  assert.deepEqual(res.sources, [], '没有本项目标记文件的目录不读')
  assert.deepEqual(res.recovered, [])

  await fs.rm(root, { recursive: true, force: true })
})

test('没有任何其它目录时什么都不做', async () => {
  const { root, appData } = await makeAppData({
    '代肝记录': { 'games.json': { body: '{"games":[]}', mtime: older } },
  })
  const targetDir = path.join(appData, '代肝记录')

  const res = await recoverDataFromOtherDirs({ appData, targetDir })

  assert.deepEqual(res.sources, [])
  assert.deepEqual(res.recovered, [])

  await fs.rm(root, { recursive: true, force: true })
})
