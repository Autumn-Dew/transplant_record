import { createApp } from "vue"
import { runStartupMigration } from "./services/migration.js"
import { hydrateAll } from "./data/repos.js"
import { reconcileMissedDays } from "./services/projectService.js"

// 数据迁移必须先于任何页面读取数据执行（迁移完成后才加载 App）
runStartupMigration()
// 漏做补偿：上次用完之后漏掉的天，把结束日补回来（首次核对只落游标，不追历史）
try { reconcileMissedDays() } catch { /* 校正失败不阻断启动 */ }

import("./App.vue").then(({ default: App }) => {
  createApp(App).mount("#app")
  // 挂载之后再把 Electron 文件里的数据补齐：不阻塞首屏；读到数据会通过响应式状态即时刷新。
  // 「谁负责补数据」只有这一处，页面不再各自 hydrate。
  hydrateAll().then(() => {
    // localStorage 为空、数据在 Electron 文件里时，上面那次校正跑在空数组上，这里补一次
    try { reconcileMissedDays() } catch { /* ignore */ }
  })
})
