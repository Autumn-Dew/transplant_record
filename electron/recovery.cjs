const path = require('path')
const fs = require('fs/promises')

/**
 * 本项目自己落盘的 JSON 文件（electron/main.js 里同名常量保持一致）。
 * 只有这些文件会被找回，其它一概不碰。
 */
const DATA_FILES = [
  'games.json',
  'prices.json',
  'boosting-records.json',
  'completions.json',
  'blueprints.json',
  'workdiary.json',
]

/**
 * 判定「这是本项目的 userData 目录」的标记文件。
 * 用自己独有的文件名，避免把其它软件的同名 data 目录误判成我们的。
 */
const RECOVER_MARKERS = ['boosting-records.json', 'workdiary.json']

/**
 * 从 appData 下其它目录里把本项目的旧数据补回来。
 *
 * 背景：v1.0.69 的 productName 被写坏成乱码，Electron 的 userData 目录名跟着变，
 * 旧数据留在原目录，用户看到的是「数据全没了」。这里按修改时间取较新的一份，
 * 覆盖前把现有文件留成 .bak。
 *
 * @param {object} opts
 * @param {string} opts.appData    Electron app.getPath('appData')
 * @param {string} opts.targetDir  Electron app.getPath('userData')
 * @param {() => Promise<void>} [opts.ensureDir] 确保 <targetDir>/data 存在
 * @param {(msg: string) => void} [opts.log]
 * @returns {Promise<{ recovered: Array<{ file: string, from: string }>, sources: string[] }>}
 */
async function recoverDataFromOtherDirs({ appData, targetDir, ensureDir, log } = {}) {
  const say = typeof log === 'function' ? log : () => {}
  const result = { recovered: [], sources: [] }
  if (!appData || !targetDir) return result

  const targetData = path.join(targetDir, 'data')
  const entries = await fs.readdir(appData, { withFileTypes: true }).catch(() => [])

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const dir = path.join(appData, entry.name)
    if (path.resolve(dir) === path.resolve(targetDir)) continue

    const dataDir = path.join(dir, 'data')
    const names = await fs.readdir(dataDir).catch(() => null)
    if (!names || !RECOVER_MARKERS.some(m => names.includes(m))) continue
    result.sources.push(dataDir)
  }
  if (!result.sources.length) return result

  if (typeof ensureDir === 'function') await ensureDir()
  else await fs.mkdir(targetData, { recursive: true })

  for (const src of result.sources) {
    for (const name of DATA_FILES) {
      const from = path.join(src, name)
      const to = path.join(targetData, name)
      const srcStat = await fs.stat(from).catch(() => null)
      if (!srcStat) continue
      const dstStat = await fs.stat(to).catch(() => null)
      // 现有文件更新（或一样新）就不动它
      if (dstStat && dstStat.mtimeMs >= srcStat.mtimeMs) continue
      if (dstStat) await fs.copyFile(to, `${to}.bak`).catch(() => {})
      await fs.copyFile(from, to).catch(() => {})
      result.recovered.push({ file: name, from })
      say(`[recover] ${name} ← ${src}`)
    }
  }
  return result
}

module.exports = { recoverDataFromOtherDirs, DATA_FILES, RECOVER_MARKERS }
