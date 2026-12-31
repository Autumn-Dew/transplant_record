# 代肝记录 · 项目概览

[首页](../README.md) · [使用说明](user-guide.md) · [技能排轴](rotation.md) · [皮肤制作](skins.md) · [历史架构记录](refactor/README.md)

## 本地开发

Windows x64 桌面应用，使用 Electron 35、Vue 3、Vite 6 和 electron-builder。建议在 Windows x64 和 Node.js 22 上安装锁定依赖。在不同系统间切换时重新安装依赖，避免沿用别的平台编译产物。

| 命令 | 作用 |
| --- | --- |
| `npm ci` | 按 `package-lock.json` 安装依赖，保留可选的 Windows 原生模块 |
| `npm start` | 启动 Vite，等待 5173 端口就绪后打开 Electron |
| `npm run build` | 构建主页面和排轴悬浮窗到 `dist/` |
| `npm test` | 运行 Node 测试，包括业务规则、迁移、皮肤和界面结构 |
| `npm run ui:smoke` | 加载现有 dist，验证页面和半屏侧栏，临时截图位于系统临时目录的 tr-shots 文件夹 |
| `npm run ipc:smoke` | 使用真实主进程，在独立数据目录核对文件写入和读取 |
| `npm run rotation:smoke` | 重新构建并测试编辑器、快捷键、悬浮窗、跨游戏保存和离线说明 |
| `.\node_modules\.bin\electron.cmd tools/rotation-smoke.cjs --background --packaged` | 在 Windows 隐藏窗口验证后台输入注册、模拟事件推进、暂停释放和轮询回退 |
| `npm run pack -- --win nsis --x64 --publish never` | 构建 Windows x64 安装包，输出到 `dist_electron/`，跳过自动发布 |
| `.\node_modules\.bin\electron.cmd tools/rotation-smoke.cjs --packaged` | 用 Electron 测试进程加载刚生成的 `app.asar` 和旁边的原生模块 |

## 从功能定位代码

| 入口 | 实现 |
| --- | --- |
| 主窗口、托盘和数据文件 | [electron/main.js](../electron/main.js) 和 [preload.js](../electron/preload.js) |
| 页面注册和侧栏 | [src/App.vue](../src/App.vue)，排轴页按需加载 |
| 订单、托管与执行 | [domain](../src/domain/) 负责纯计算，[services](../src/services/) 处理写入与跨表规则，[repos.js](../src/data/repos.js) 管理业务记录 |
| 价格与日报外观 | [price-skins.js](../src/data/price-skins.js)、[report-skins.js](../src/data/report-skins.js) 和 [canvas-appearance.js](../src/domain/canvas-appearance.js) |
| 技能编排 | [TimelinePage.vue](../src/views/TimelinePage.vue)、[rotation.js](../src/domain/rotation.js) 和 [useRotation.js](../src/composables/useRotation.js) |
| 悬浮窗与检测 | [rotation-overlay.cjs](../electron/rotation-overlay.cjs) 管理窗口、快捷键和检测生命周期，[rotation-input.mjs](../electron/rotation-input.mjs) 判断按键，[rotation-raw-input.cjs](../electron/rotation-raw-input.cjs) 处理 Windows 后台事件，[rotation-win32.cjs](../electron/rotation-win32.cjs) 补充按键状态 |
| 设置与离线说明 | [SettingsPage.vue](../src/views/SettingsPage.vue) 引入 [UserGuide.vue](../src/components/UserGuide.vue)。说明正文直接来自 [user-guide.md](user-guide.md) |

维护离线说明时用二级标题分章、三级标题分步骤，步骤正文用空行分段和纯文本。首页链接放在第一章之前。应用将正文渲染为文本，仓库和安装包共用同一份内容。修改章节或步骤后检查离线侧栏和两个冒烟脚本。

## 数据与升级

- 保留 UTF-8 编码，特别是 `package.json` 中的 `productName`（代肝记录）和 `appId`（com.autumndew.boosting-record）。产品名影响 Electron 用户目录。升级时保留既有存储键，使用迁移补齐缺失字段。
- 渲染进程以 `tr-` 前缀保存本地数据。项目、执行记录、蓝图、价格、游戏目录和旧版日志还有 Electron 文件通道，常见位置是 `%APPDATA%\代肝记录\data`。仅复制该目录无法恢复所有设置和排轴。
- 排轴、角色和快捷键在 `tr-rotations` 中按游戏管理。悬浮窗的屏幕位置另外写入 `rotation-position.json`，换机后可能需要重新定位。整机备份由 [backupService.js](../src/services/backupService.js) 生成，包含本地 `tr-` 键，排除 `tr-backup-` 迁移快照。恢复只覆盖备份包含的项。
- 旧版曾因应用名乱码使用不同的目录。[recovery.cjs](../electron/recovery.cjs) 会在正式版启动时查找带本项目标记的数据目录，遇到较新的文件会先保存原文件副本再补回。排查数据问题请先留存旧目录和备份。
- 续费在原项目增加天数并记录收费。完成次数与执行明细有出入时，由用户在数据体检中确认校正。带有连点提示的操作使用 [useConfirmClick](../src/composables/useConfirmClick.js)，连续 4 次确认，停顿 3 秒复位。
- 测试请使用模拟数据和独立用户目录。不要提交真实账号、订单、聊天内容、备份或带有客户信息的截图。

## 发版检查

1. 同步修改 `package.json` 和锁文件的根版本。核对文件名、安装包属性、设置页和备份版本。不要改写产品名或用户数据路径。
2. 运行自动化测试。部分历史测试仍使用旧的游戏键名或页面结构，应按失败项名称与发布前基线比较，单独定位新增问题。
3. 构建前端，运行 UI、IPC 和排轴双窗口冒烟。排轴脚本模拟快捷键注册及技能按下，不向游戏发送输入。它也会在 Windows 上实际加载一次按键依赖。
4. 构建 NSIS 安装包，确认 `resources/app.asar.unpacked` 包含 Windows x64 的 `koffi.node`。再用 `--packaged` 从归档加载主进程和渲染页面，检查多排轴、按键、穿透、吸附和离线指南。
5. 检查更新说明、文档链接、截图和安装包校验值。源码与版本标签推至 Git，安装包作为 GitHub Release 附件上传。
