# 代肝记录（transplant_record）

一站式**游戏代肝（代练）管理工具**：托管周期、每日日报、价目表、执行记录全在一处。
Electron + Vue 3 + Vite，**纯本地运行**（localStorage + `userData/data/*.json` 双通道），不联网、不上传。

当前版本以 `package.json` 为准，安装包见 [Releases](https://github.com/Autumn-Dew/transplant_record/releases/latest)。

---

## 它能做什么

| 页面 | 能力 |
|---|---|
| **代肝代办** | 按「可做天数」分档的临期警示（红 / 橙 / 琥珀三档）、选中项目后一键确认执行、敏感字段（账号 / 密码 / 平台名 / 备注）点击即复制 |
| **代肝记录** | 执行记录流水（完成 / 跳过 / 异常 / 取消）、按项目与游戏筛选、删除记录会自动回退进度 |
| **新增记录** | 新建托管项目、续费下一周期（默认取新周期所在自然月的实际天数） |
| **每日汇报** | 可编辑画布：任务卡片、今日资源、明日计划、截图；游戏页签；导出图片 / 复制到剪贴板；模板面板按游戏各存一份 |
| **价格一览** | 按游戏生成价目表，两种骨架（原版表格 / 终末地卡片），支持 **JSON 皮肤包**换外观；导出 PNG / 复制 / 价目文案 |
| **话术速查** | 模板框 + 实时预览：左边**项目按钮**写 `项目名+价格`，**快捷按钮**（按钮管理里新建 / 编辑 / 删除）插自定义文本，`{price_list}` 插价目段，点项目即时刷新，一键复制 |
| **蓝图记录 / 资源账簿** | 素材与规划类资料的本地归档 |
| **数据管理** | 游戏与服务目录、价格表、日报预设、备份与清除 |
| **设置** | 应用主题、界面音效、每日刷新时间、**数据体检**、关于 |

---

## 产品口径（容易搞错的地方）

这些规则是刻意的，改代码前请先确认：

- **托管天数含首尾**：`12/1 → 12/5` 是 5 天。
- **剩余天数含今天**：今天到期 = 剩余 **1** 天。
- **跳过 = 客户这天不用托管**，次数不消耗 → **结束日当场 +1 天**。
- **漏做 = 真忘了** → 事后自动 **+N 天**（跳过与漏做本质是一件事：那天没做，从结束日补回来）。
- **临期警示按「可做天数（含今天）」分三档**：1 天红 / 2 天橙 / 3 天琥珀，代肝代办列表与日报工具栏两处一致。
- **续费默认天数** = 新周期所在自然月的实际天数（28 / 30 / 31 自适应），断档时从付款日起算。
- **进度以执行记录为事实**：`completedTimes` 是派生值，删记录会回退；对不上的项目用「设置 → 数据 → 数据体检」逐项校正。

---

## 外观与皮肤包

### 每日汇报

三种东西互相独立，可以任意组合：

1. **内容主题**（`tr-report-theme`，按游戏）—— 决定标题行 / 卡片 / 信息栏的样式；
2. **画布背景**（`tr-report-bg`，按游戏）—— 只决定画布底层；
3. **画布背景图**（`tr-report-zones`，按游戏）—— 导入图片、切栏取景、每栏各自框选，**永远等比缩放**，与第 2 项互斥。

标题栏与游戏页签**永远压在背景之上**；导入的背景皮肤伪元素会被压到 `z-index: 0`，盖不住它们。

### 价格一览

两套内置骨架（**固定、不可删**）：

| 骨架 `theme.base` | 说明 |
|---|---|
| `classic` | 原版表格，分类一块一表 |
| `endfield` | 终末地卡片：编号 / 名称 / 说明 / 价格四列，名称列宽由 JS 量出来后写进 `--pr-ef-nm-w` |

### JSON 皮肤包

两种皮肤包，格式一致、作用对象不同：

| 文件类型字段 | 作用对象 | 导入位置 |
|---|---|---|
| `transplant-report-skin` | 每日汇报 | 每日汇报 → 外观 → 导入皮肤 |
| `transplant-price-skin` | 价格一览 | 价格一览 → 皮肤 → 导入皮肤 |

```jsonc
{
  "type": "transplant-price-skin",
  "version": 1,
  "name": "我的皮肤",
  "theme": {
    "label": "主题名",
    "base": "endfield",          // 只对价格一览有效：classic 表格 / endfield 卡片
    "tone": "light",
    "css": ":scope { --pr-canvas: #FFF9E8; ... }"
  },
  "background": { "label": "背景名", "tone": "light", "css": ":scope { ... }" }
}
```

- 每个面板都有 **下载示例**：一份带完整注释的模板（含画布结构树、全部变量逐条说明、软限制清单），改完直接导入。
- 「导出外观」会把当前外观反推成等价 CSS，所以**内置的那几套也能导出 → 改 → 再导入**。
- 皮肤 CSS 的作用域由系统扫描后自动加前缀（重复类名提高特异性，**不需要写 `!important`**）。

**几条硬/软限制**（导入时不会报错，但会失效或变丑）：

| 限制 | 原因 |
|---|---|
| 圆角一律无效 | 全站契约：`html body #app * { border-radius: 0 !important }` |
| 不要改宽高 / padding / margin / font-size | 画布按固定尺寸导出 PNG，改尺寸会撑破排版 |
| 不要用 `position: fixed` / `sticky` / `display: grid` / `clip-path` | 导出走 html2canvas，这些不可靠 |
| 正文默认不会被背景盖住 | `.pr-content` 层级更高；这是**软**保护，写 `z-index` 仍可覆盖，但不建议 |
| 面板选中项的文字色 | 用 `--btn-hover-text`（**不是** `--btn-hover-fg`），否则黑底黑字 |

仓库里附了一套成品供参考：`docs/report-skins/silver-palace.json`（日报、《白银之城》配色）。

---

## 开发

```bash
npm install
npm start          # 开发：vite dev server + Electron 窗口
npm run build      # 只构建前端到 dist/
npm run pack       # 打包 Windows 安装程序（electron-builder → dist_electron/）
npm test           # node --test：domain 纯函数 / services / 数据迁移 / UI 结构约束
npm run ui:smoke   # Electron 冒烟：真实交互 + DOM 断言 + 截图（失败退出码非 0）
npm run ipc:smoke  # IPC 端到端：真实 main.js，断言「渲染层保存 → userData/data/*.json」真的写出
```

> `npm test` 里有若干**早期用例**随视觉改版已过期（断言仍指向旧实现），跑之前先看失败项是不是这批；
> 新增功能请补新用例，不要靠放宽旧断言过关。

---

## 目录结构

```
electron/          主进程（窗口、单实例、数据文件的 IPC 读写）
src/
  main.js          入口：启动迁移 → 挂载 App
  App.vue          外壳：侧栏导航 + 页面转场 + 全局点击/悬停音效
  views/           页面：代肝代办 / 代肝记录 / 新增记录 / 每日汇报 / 价格一览 / 话术速查 /
                   蓝图记录 / 资源账簿 / 数据管理 / 设置
  components/      复用组件：项目详情弹窗、日报画布（ReportSheet）、模板面板、CopyField…
  domain/          纯逻辑（不依赖 Vue / localStorage）：project / completion / hosting-chain /
                   migrate / report-layout / report-presets / games / mask
  services/        业务规则唯一落点：projectService / projectDetail / gameService / migration / healthCheck
  data/            Repository 层：业务数据唯一入口（localStorage + 文件双通道）＋
                   皮肤（report-skins / price-skins）、画布分区（report-zones）、
                   话术（scripts，仅存自定义那部分）等
  composables/     useConfirmClick（多次点击确认）、useGlobalTheme、useRowSelect…
  assets/css/      设计令牌 / 通用页面样式 / 动效系统
tests/             node --test 用例（纯逻辑 + 数据路径，不依赖浏览器）
tools/             ui-smoke.cjs / ipc-smoke.cjs
docs/              架构与记录（docs/refactor/）、皮肤包示例（docs/report-skins/）
```

---

## 关键约定（改代码前请先看）

1. **数据只经 Repository**：页面不直接读写 `localStorage`，一律走 `src/data/repos.js`。
2. **业务规则只在 services**：组件只渲染与派发事件，不拼装业务规则。
3. **domain 是纯函数**：不依赖 Vue / localStorage，因此能被 `node --test` 直接测。
4. **写操作统一「多次点击确认」**：`composables/useConfirmClick` —— 连点 4 次生效、停手 3 秒复位、
   颜色递进 + 逐层音效。新增写操作请复用它。
5. **老数据只增不改**：迁移只补新字段、不删旧字段；迁移前自动备份，可回滚。
   改业务值（如 `completedTimes`）必须由用户在「数据体检」里确认。
6. **托管续期 = 在原项目上加天数 + 追加一条收费记录**，不再新建项目。
7. **外观数据与业务数据分离**：皮肤 / 主题 / 背景各自独立存储键，绝不写进业务表。

---

## 数据与隐私

> ⚠ **仓库里不得出现任何真实用户数据**（账号 / 备注 / 执行记录）。
> 真实数据只存在于 Electron 的用户数据目录；需要备份请用「设置 → 备份全部数据」导出到仓库之外。
> `.gitignore` 已屏蔽 `testdata/`，请勿把备份 JSON 放进仓库。

- 存储键名沿用 v1.0.42，未改名；升级只**新增字段**。
- `appId`（`com.autumndew.boosting-record`）与 `userData/data` 路径未变，localStorage 与既有 JSON 直接沿用。
- **数据目录名来自 `package.json` 的 `productName`**：它一旦被写坏，Electron 会换一个 userData 目录，看上去就像"数据全没了"。
  v1.0.69 就踩了这个坑（`productName` 被写成乱码）。v1.0.70 起，启动时会扫一遍 `appData` 下其它目录，
  把带本项目标记文件（`boosting-records.json` / `workdiary.json`）的 `data/` 里较新的 JSON 补回正常目录，
  覆盖前留 `*.bak`（`electron/recovery.cjs`，含 4 条单测）。**改 `package.json` 请用编辑器，别用会改编码的 shell 命令。**
- 从 1.0.42 升级的无损继承有专门的自动化验证：`tests/upgrade-1042.test.mjs`。
