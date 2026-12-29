<template>
  <div class="local-music settings-page" :class="{ entered: entered }">
    <div class="local-header">
      <div>
        <h2>设置</h2>
        <p class="desc">使用偏好、外观与数据管理</p>
      </div>
      <button type="button" class="tl-entry-btn guide-trigger" aria-haspopup="dialog" @click="openDrawer('guide')">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14" />
        </svg>
        使用说明
      </button>
    </div>

    <div class="settings-body">
      <div class="settings-columns">
        <!-- 左栏：使用偏好 + 危险操作 -->
        <section class="settings-col">
          <div class="settings-group-title">使用偏好</div>

          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">开机自启</span>
              <span class="setting-hint">系统启动时自动运行；点击 × 会最小化到托盘，从托盘菜单退出</span>
            </div>
            <button
              class="tl-entry-btn"
              :class="{ active: autoLaunch }"
              @click="toggleAutoLaunch"
            >
              {{ autoLaunch ? '已开启' : '已关闭' }}
            </button>
          </div>

          <!-- 日报「复制文字」按钮：默认隐藏，需要时打开 -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">日报「复制文字」按钮</span>
              <span class="setting-hint">在每日汇报工具栏显示「复制文字」，一键把当天日报拼成纯文本</span>
            </div>
            <button
              class="tl-entry-btn"
              :class="{ active: copyTextOn }"
              @click="toggleCopyText"
            >
              {{ copyTextOn ? '已开启' : '已关闭' }}
            </button>
          </div>

          <!-- 每日刷新时间：托管的「今天」跨过这个时间点才翻页（默认 00:00） -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">每日刷新时间</span>
              <span class="setting-hint">每天以这个时间翻页：日报天数 +1、托管任务重新出现、「今日已确认」失效</span>
            </div>
            <span class="setting-time">
              <input
                class="setting-time-input"
                type="time"
                step="60"
                aria-label="每日刷新时间"
                v-model="resetTimeValue"
                @change="saveResetTime"
              />
              <span class="setting-time-presets">
                <button
                  class="tl-entry-btn"
                  :class="{ active: resetTimeValue === '00:00' }"
                  @click="usePresetResetTime('00:00')"
                >零点</button>
                <button
                  class="tl-entry-btn"
                  :class="{ active: resetTimeValue === '04:00' }"
                  @click="usePresetResetTime('04:00')"
                >四点</button>
              </span>
            </span>
          </div>

          <!-- 界面音效总开关：点击 / 悬停 / 递增确认都受它控制 -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">界面音效</span>
              <span class="setting-hint">点击与鼠标悬停时的提示音；关闭后完全静音</span>
            </div>
            <button class="tl-entry-btn" :class="{ active: soundOn }" @click="toggleSound">{{ soundOn ? '已开启' : '已关闭' }}</button>
          </div>

          <!-- 关于：点按钮打开弹窗（版本号在按钮上就能看到，弹窗里是完整的应用与个人信息） -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">关于</span>
              <span class="setting-hint">应用版本与个人基础信息</span>
            </div>
            <button class="tl-entry-btn" @click="openAbout">
              关于本应用 · v{{ appVersion }}
            </button>
          </div>

          <!-- 危险操作：描边区块 + 两个按钮并排 -->
          <section class="settings-danger">
            <div class="settings-group-title">危险操作</div>
            <div class="settings-danger-actions">
              <button class="quit-btn" @click="handleClearData" :style="clearStyle">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M10 11v6M14 11v6M5 6h14v14a2 2 0 012 2H7a2 2 0 01-2-2V6z"/></svg>
                <span>{{ clearLabel }}</span>
              </button>
              <button class="quit-btn" @click="quitApp">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9"/>
                </svg>
                <span>退出程序</span>
              </button>
            </div>
          </section>
        </section>

        <!-- 右栏：外观 + 数据 -->
        <section class="settings-col">
          <div class="settings-group-title">外观</div>

          <div class="setting-row setting-row-themes">
            <div class="setting-info">
              <span class="setting-label">界面主题</span>
              <span class="setting-hint">{{ families.length }} 套方案 · 浅色 / 深色由侧栏的主题按钮切换</span>
            </div>
            <div class="theme-picker" role="group" aria-label="界面主题">
              <button
                v-for="f in families"
                :key="f.id"
                type="button"
                class="theme-preview-option"
                :class="{ active: familyId === f.id }"
                :aria-pressed="familyId === f.id"
                :title="f.hint"
                @click="setFamily(f.id)"
              >
                <span class="theme-preview" :class="`theme-${themeMode === 'dark' ? f.dark : f.light}`" aria-hidden="true">
                  <span class="theme-preview-rail"><i></i><i></i><i></i></span>
                  <span class="theme-preview-sheet">
                    <span class="theme-preview-top"><b>工作终端</b><i></i></span>
                    <span class="theme-preview-number">08<span> / 12</span></span>
                    <span class="theme-preview-line"></span>
                    <span class="theme-preview-line short"></span>
                  </span>
                </span>
                <span class="theme-preview-caption">
                  <span>{{ f.label }}</span>
                  <span class="theme-preview-check" aria-hidden="true">{{ familyId === f.id ? '✓' : '' }}</span>
                </span>
                <span class="theme-preview-hint">{{ f.hint }}</span>
              </button>
            </div>
          </div>

          <div class="settings-group-title settings-group-title-spaced">数据</div>

          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">备份数据</span>
              <span class="setting-hint">把全部本地数据导出成一个 JSON 文件（代办 / 记录 / 蓝图 / 价格 / 游戏目录）</span>
            </div>
            <button class="tl-entry-btn" @click="backupAll">备份全部数据</button>
          </div>

          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">加载备份</span>
              <span class="setting-hint">从备份 JSON 还原全部数据（会覆盖当前数据，需连点 4 次确认）</span>
            </div>
            <button class="tl-entry-btn" :style="restoreStyle" :title="restoreLabel" @click="pickRestore">{{ restoreLabel }}</button>
            <input ref="restoreInput" type="file" accept="application/json,.json" hidden @change="onRestoreFile" />
          </div>

          <!-- 个人标签：署名 / 水印统一用这个 -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">个人标签</span>
              <span class="setting-hint">价格表画布右下的署名用它，随导出图一起带出</span>
            </div>
            <span class="setting-sign">
              <span class="setting-sign-mark"></span>
              <span class="setting-sign-name">{{ SIGNATURE }}</span>
            </span>
          </div>

          <!-- 数据体检：历史数据里遗留的「进度 ≠ 执行记录」，由用户确认后再改 -->
          <div class="setting-row">
            <div class="setting-info">
              <span class="setting-label">数据体检</span>
              <span class="setting-hint">列出「已完成次数」和执行记录对不上的托管项目，确认后按记录校正</span>
            </div>
            <button class="tl-entry-btn" @click="openHealth">检查托管进度</button>
          </div>
        </section>
      </div>
    </div>

    <dialog v-if="drawer" ref="drawerRef" class="modal-mask settings-mask"
      aria-labelledby="settings-drawer-title" @cancel.prevent="closeDrawer" @click.self="closeDrawer">
      <section class="edit-popup settings-drawer" :class="drawer + '-popup'">
        <header class="drawer-head">
          <h3 id="settings-drawer-title">{{ drawerTitles[drawer] }}</h3>
          <button class="cancel-btn" autofocus @click="closeDrawer" title="关闭（Esc）">关闭</button>
        </header>

        <template v-if="drawer === 'guide'">
          <div class="drawer-body guide-body" tabindex="0" aria-label="使用说明正文">
            <h4>从接单到交付</h4>
            <ol class="guide-steps">
              <li>
                <strong>设置游戏和报价</strong>
                <p>在「数据管理 → 游戏与服务」中启用游戏。切到「价格数据」，填写服务项目和价格，点「保存修改」。</p>
              </li>
              <li>
                <strong>新增订单或续费</strong>
                <p>在「新增记录」填写账号、游戏和服务。单次订单选「未完成（单次）」，长期订单选「托管」并填写天数。老客户续费可从项目详情点「续费」。</p>
              </li>
              <li>
                <strong>完成当天任务</strong>
                <p>在「代肝代办」查看待办，完成后点「确认完成」。也可在「代肝日报」选择托管项目后确认。两处共用进度，执行记录在「代肝记录」中查看。</p>
              </li>
              <li>
                <strong>发送日报和报价</strong>
                <p>在「代肝日报」填写完成情况和资源，点「导出图片」。报价可在「价格一览」导出图片或打开「文案」，需要组合回复时用「话术速查」。</p>
              </li>
            </ol>
            <h4>常用操作</h4>
            <dl class="drawer-facts">
              <dt>确认操作</dt>
              <dd>带有连点提示的按钮需连续点击 {{ CONFIRM_TIMES }} 次，停顿 {{ CONFIRM_RESET_MS / 1000 }} 秒后重新计数。</dd>
              <dt>更换皮肤</dt>
              <dd>先选游戏，再打开「价格一览 → 皮肤」或「代肝日报 → 外观」，导入对应的 JSON 皮肤包。应用会记住每个游戏选用的皮肤。</dd>
              <dt>备份与恢复</dt>
              <dd>在「设置 → 数据」点「备份全部数据」。恢复会覆盖现有数据，请先另存一份当前备份。</dd>
            </dl>
          </div>
          <footer class="drawer-foot">
            <span>托管任务每天 {{ resetTimeValue }} 刷新，可在「使用偏好」中调整。</span>
            <span>v{{ appVersion }}</span>
          </footer>
        </template>

        <template v-else-if="drawer === 'about'">
          <div class="drawer-body">
            <div class="about-hero">
              <img class="about-avatar" :src="avatarUrl" :alt="SIGNATURE" />
              <div class="about-hero-text">
                <span class="about-name">{{ APP_NAME_CN }} <span class="about-version">v{{ appVersion }}</span></span>
                <span class="about-latin">{{ APP_NAME }}</span>
              </div>
            </div>
            <p class="about-intro">{{ APP_TAGLINE }}</p>
            <h4>应用与数据</h4>
            <dl class="drawer-facts">
              <template v-if="runtimeLabel"><dt>运行环境</dt><dd>{{ runtimeLabel }}</dd></template>
              <dt>数据存放</dt><dd>本机应用数据目录</dd>
              <dt>备份与恢复</dt><dd>在设置页的「数据」中导出 JSON 文件，需要时可从该文件恢复。</dd>
            </dl>
            <h4>作者与项目</h4>
            <dl class="drawer-facts">
              <dt>作者</dt><dd>{{ APP_AUTHOR }} · {{ SIGNATURE }}</dd>
              <dt>签名</dt><dd>{{ APP_BILI_SIGN }}</dd>
              <dt>B 站</dt>
              <dd class="about-repo">
                <span>{{ APP_BILI_URL }}</span>
                <button class="tl-entry-btn" @click="copyTo(APP_BILI_URL, 'bili')" aria-label="复制 B 站链接" aria-live="polite">{{ copiedKey === 'bili' ? '已复制' : '复制' }}</button>
              </dd>
              <dt>代码仓库</dt>
              <dd class="about-repo">
                <span>{{ APP_REPO_LABEL }}</span>
                <button class="tl-entry-btn" @click="copyTo(APP_REPO, 'repo')" aria-label="复制仓库链接" aria-live="polite">{{ copiedKey === 'repo' ? '已复制' : '复制' }}</button>
              </dd>
            </dl>
          </div>
          <footer class="drawer-foot">{{ APP_COPYRIGHT }}</footer>
        </template>

        <template v-else>
          <div class="drawer-body">
            <div class="health-summary">
              <strong role="status">{{ healthRows.length ? healthRows.length + ' 个项目的进度与记录不一致' : '托管进度与执行记录一致' }}</strong>
              <p>只检查托管项目，已归档和已取消的项目不参与。校正时按执行记录更新完成次数和剩余次数，保留原始记录。</p>
            </div>
            <p class="health-empty" v-if="!healthRows.length">本次检查没有需要校正的项目。</p>
            <div v-else class="health-list">
              <article v-for="r in healthRows" :key="r.id" class="health-item">
                <div class="health-head">
                  <strong>{{ r.name }}</strong>
                  <span class="health-diff" :class="r.kind">{{ r.kind === 'over' ? '多记 ' + r.diff + ' 次' : '少记 ' + Math.abs(r.diff) + ' 次' }}</span>
                </div>
                <p class="health-meta">{{ [r.game, r.service, r.leftLabel].filter(Boolean).join(' · ') }}</p>
                <div class="health-nums">
                  <span>计划 <b>{{ r.planned }}</b></span>
                  <span>已完成 <b>{{ r.completed }}</b></span>
                  <span>执行记录 <b>{{ r.records }}</b></span>
                  <button class="tl-entry-btn" :aria-label="'按记录校正 ' + r.name" @click="fixOne(r)">按记录校正</button>
                </div>
              </article>
            </div>
          </div>
          <footer class="drawer-foot" v-if="healthRows.length">
            <span>全部校正需连续点击 {{ CONFIRM_TIMES }} 次确认</span>
            <button class="tl-entry-btn" :style="healthFixAllStyle" @click="fixAll">{{ healthFixAllLabel }}</button>
          </footer>
        </template>
      </section>
    </dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useConfirmClick, CONFIRM_TIMES, CONFIRM_RESET_MS } from '@/composables/useConfirmClick.js'
import { useGlobalTheme } from '@/composables/useGlobalTheme.js'
import { resetTime as readResetTime, writeResetTime } from '@/utils/date.js'
import { isSoundEnabled, setSoundEnabled } from '@/utils/sound.js'
import { downloadSnapshot, restoreSnapshot, clearAllData } from '@/services/backupService.js'
import { inspectHosts, applyRecordTruth } from '@/services/healthCheck.js'
import { usePageEnter } from '@/composables/usePageEnter.js'
import { readCopyTextEnabled, writeCopyTextEnabled } from '@/data/report-copy-btn.js'

// 日报「复制文字」按钮开关（默认关闭，打开后日报工具栏才显示该按钮）
const copyTextOn = ref(readCopyTextEnabled())
function toggleCopyText() {
  copyTextOn.value = writeCopyTextEnabled(!copyTextOn.value)
}
import { copyText } from '@/utils/clipboard.js'
import {
  APP_NAME_CN, APP_NAME, APP_AUTHOR, APP_TAGLINE, APP_REPO, APP_REPO_LABEL, APP_COPYRIGHT,
  APP_BILI_URL, APP_BILI_SIGN, APP_AVATAR, APP_SIGN,
} from '@/data/app-info.js'
import pkg from '../../package.json'

// 版本号只有一个来源：package.json（发版时改一处，界面与备份文件同步）
const appVersion = pkg.version

// 运行环境：不额外加 IPC 通道，直接从 UA 里取 Electron / Chromium 主版本
// （打包后形如 ... Electron/35.0.0 Chrome/134.0.6998.178 ...；dev 下没有 Electron 段，返回空串则不显示该行）
const runtimeLabel = computed(() => {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || ''
  const electron = (ua.match(/Electron\/([\d.]+)/) || [])[1]
  const chrome = (ua.match(/Chrome\/([\d.]+)/) || [])[1]
  const parts = []
  if (electron) parts.push(`Electron ${electron}`)
  if (chrome) parts.push(`Chromium ${chrome.split('.')[0]}`)
  return parts.join(' · ')
})

// 头像在 public/ 里，用 BASE_URL 拼接：dev=「/」，打包(file://)=「./」，两种都能取到
const avatarUrl = ((import.meta.env && import.meta.env.BASE_URL) || './') + APP_AVATAR

// 使用原生模态层管理焦点与 Esc，关闭后回到入口按钮。
const drawerTitles = { guide: '使用说明', about: '关于本应用', health: '数据体检 · 托管进度' }
const drawer = ref('')
const drawerRef = ref(null)
async function openDrawer(kind) {
  drawer.value = kind
  await nextTick()
  drawerRef.value?.showModal()
}
function openAbout() { openDrawer('about') }
function closeDrawer() {
  drawerRef.value?.close()
  drawer.value = ''
  copiedKey.value = ''
  healthFixCfm.reset('health-all')
}

// 复制地址（B 站空间 / 仓库）：Electron 没有 openExternal 通道，做成复制更实际。
// 复制实现（含 file:// 下的 execCommand 回退）统一在 utils/clipboard.js。
const copiedKey = ref('')
let copyTimer = null
onUnmounted(() => clearTimeout(copyTimer))
async function copyTo(text, key) {
  if (!(await copyText(text))) return
  copiedKey.value = key
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copiedKey.value = '' }, 1600)
}

// 主题选择：六套主题平级，一个入口切换（与侧栏按钮同一份状态）
// 设置页只选「配色方案」（族）；浅色 / 深色由侧栏的主题按钮切换，
// 所以这里不再暴露浅暗、也不在卡片上标浅 / 暗 —— 预览色板跟随当前明暗。
const { families, familyId, themeMode, setFamily } = useGlobalTheme()

// 每日刷新时间：托管 / 日报的「今天」跨过这个点才翻页（默认 00:00）
const resetTimeValue = ref(readResetTime())
// 直接取事件里的值：某些输入方式只会派发 change（v-model 尚未同步），这样不会存到旧值
function saveResetTime(e) {
  const next = (e && e.target && e.target.value) || resetTimeValue.value
  resetTimeValue.value = writeResetTime(next)
}
function usePresetResetTime(v) {
  resetTimeValue.value = writeResetTime(v)
}

// 界面音效总开关（点击 / 悬停 / 递增确认共用）
const soundOn = ref(isSoundEnabled())
function toggleSound() {
  soundOn.value = setSoundEnabled(!soundOn.value)
}

// 个人标签：署名 / 水印统一用 data/app-info.js 的 APP_SIGN（价格表与日报都引用它）
const SIGNATURE = APP_SIGN

// 入场动画（统一节奏见 composables/usePageEnter）
const { entered } = usePageEnter()

const autoLaunch = ref(false)

onMounted(async () => {
  try {
    autoLaunch.value = await window.electron?.getAutoLaunch?.() || false
  } catch {}
})

async function toggleAutoLaunch() {
  autoLaunch.value = !autoLaunch.value
  try {
    await window.electron?.setAutoLaunch?.(autoLaunch.value)
  } catch {
    autoLaunch.value = !autoLaunch.value
  }
}

// 备份全部数据：把本地所有 tr- 键（不含迁移备份）导出成一个 JSON 文件。
// 键的整体遍历与「写回」规则都在 services/backupService.js，页面只负责触发。
function backupAll() {
  downloadSnapshot({ appName: APP_NAME_CN, version: appVersion })
}

// 从备份恢复：选一个备份 JSON，把 keys 逐条写回（含 Electron 文件与内存单例同步）。
// 属于危险操作 —— 走 4 次点击确认，并且会覆盖当前数据。
const restoreCfm = useConfirmClick()
const restoreInput = ref(null)
const restoreStyle = computed(() => restoreCfm.styleOf('restore'))
const restoreLabel = computed(() => {
  const n = restoreCfm.countOf('restore') || 0
  return n === 0 ? '从备份恢复' : `再点 ${CONFIRM_TIMES - n} 次确认`
})
function pickRestore() {
  if (!restoreCfm.trigger('restore')) return
  restoreInput.value?.click()
}
async function onRestoreFile(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    const result = restoreSnapshot(await file.text())
    if (!result.ok) {
      const reason = result.reason === 'invalid-json' ? '文件不是合法 JSON'
        : result.reason === 'empty-backup' ? '备份文件里没有可恢复的数据'
          : '这不是有效的备份文件（缺少 keys）'
      alert(`恢复失败：${reason}`)
      return
    }
    alert(`已恢复 ${result.restored} 项数据`)
  } catch (err) {
    alert(`恢复失败：${err && err.message ? err.message : err}`)
  }
}

// 清除数据（多次点击保护，机制见 composables/useConfirmClick）
const clearCfm = useConfirmClick()
const clearStyle = computed(() => clearCfm.styleOf('clear-data'))
const clearLabel = computed(() => clearCfm.titleOf('clear-data', '清除'))
function handleClearData() {
  if (!clearCfm.trigger('clear-data')) return
  // 清除 localStorage 的 tr- 键 + Electron 六个数据文件，并把内存单例刷新回默认值
  clearAllData()
  alert('已清除本机全部数据')
}

function quitApp() {
  window.electron?.appQuit?.()
}

// ── 数据体检：进度 ≠ 执行记录的项目，确认后按记录校正 ──
// 只看不改：打开时现算一遍；校正后才重新体检一遍，没改动的不会出现在列表里。
const healthRows = ref([])
function openHealth() {
  healthRows.value = inspectHosts()
  openDrawer('health')
}
function refreshHealth() { healthRows.value = inspectHosts() }
function fixOne(row) {
  healthFixCfm.reset('health-all')
  applyRecordTruth([row.id])
  refreshHealth()
}
const healthFixCfm = useConfirmClick()
const healthFixAllLabel = computed(() => {
  const n = healthFixCfm.countOf('health-all') || 0
  return n === 0 ? '全部按记录校正' : `再点 ${CONFIRM_TIMES - n} 次确认`
})
const healthFixAllStyle = computed(() => healthFixCfm.styleOf('health-all'))
function fixAll() {
  if (!healthFixCfm.trigger('health-all')) return
  applyRecordTruth([])
  refreshHealth()
}
</script>

<style scoped>
.settings-page .settings-body { max-width: 1280px; margin: 0 auto; padding: 18px var(--page-gutter); }
.settings-page .setting-row { gap: 16px; padding: clamp(12px, 1.55vh, 18px) 0; border-bottom-color: var(--rule-soft); }
.settings-page .setting-info { gap: 6px; min-width: 0; flex: 1 1 auto; }
.settings-page .setting-label { font-size: 14px; }
html[data-theme] .settings-page .setting-hint,
html[data-theme] .settings-page .setting-static { font-size: 12px; line-height: 1.6; color: var(--text-primary); opacity: .8; }
.settings-page .setting-row-themes { align-items: stretch; flex-direction: column; gap: 12px; }
.settings-page .theme-picker { display: grid; width: 100%; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.theme-preview-option {
  min-width: 0; padding: 8px; text-align: left; cursor: pointer;
  background: var(--surface-raised); color: var(--text-primary);
  border: 1px solid var(--rule-strong); font: inherit;
}
.theme-preview-option.active { border-color: var(--text-primary); box-shadow: inset 0 -3px var(--text-primary); }
.theme-preview-option:hover { background: var(--surface-sunken); }
.theme-preview { display: flex; height: 102px; background: var(--bg-primary); color: var(--text-primary); border: 1px solid var(--rule-soft); }
.theme-preview-rail { width: 23px; flex-shrink: 0; background: var(--bg-sidebar); display: flex; flex-direction: column; align-items: center; gap: 9px; padding-top: 12px; }
.theme-preview-rail i { width: 8px; height: 8px; border: 1px solid var(--sb-fg); }
.theme-preview-rail i:first-child { background: var(--accent); border-color: var(--accent); }
.theme-preview-sheet { flex: 1; padding: 10px; min-width: 0; }
.theme-preview-top { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.theme-preview-top b { font-size: 10px; white-space: nowrap; }
.theme-preview-top i { width: 14px; height: 5px; background: var(--accent); }
.theme-preview-number { display: block; font: 800 25px/1.4 var(--font-mono); font-variant-numeric: tabular-nums; }
.theme-preview-number span { font-size: 10px; }
.theme-preview-line { display: block; height: 3px; margin-top: 5px; background: var(--text-primary); opacity: .3; }
.theme-preview-line.short { width: 65%; }
.theme-preview-caption { display: flex; align-items: center; justify-content: space-between; gap: 4px; margin-top: 10px; font-size: 12px; font-weight: 800; }
.theme-preview-check { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; flex-shrink: 0; }
.active .theme-preview-check { background: var(--text-primary); color: var(--bg-primary); }
.theme-preview-hint { display: block; margin: 5px 0 7px; font-size: 12px; line-height: 1.5; opacity: .8; }
/* ── 两栏布局：左「使用偏好」、右「外观 / 数据」，窄窗口回落单栏 ── */
.settings-page .settings-columns {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: 28px;
  align-items: start;
}
.settings-page .settings-col {
  min-width: 0; padding: 16px 18px; background: var(--surface-raised);
  border: 1px solid var(--border-color);
}
.settings-page .settings-group-title {
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 2px;
  padding-bottom: 9px;
  border-bottom: 2px solid var(--border-color);
}
.settings-page .settings-group-title-spaced { margin-top: 12px; }
/* 每组最后一行不画底边，交给分组标题的粗线分隔 */
.settings-page .settings-col > .setting-row:last-child { border-bottom: none; }

/* ── 危险操作：描边区块 + 两个按钮并排 ── */
.settings-page .settings-danger {
  margin-top: 16px;
  padding: 10px 12px 12px;
  border: 2px solid var(--border-color);
  background: var(--surface-sunken, transparent);
}
.settings-page .settings-danger .settings-group-title {
  color: #a84238;
  border-bottom-color: #a84238;
  opacity: .9;
}
.settings-page .settings-danger-actions { display: flex; gap: 10px; margin-top: 10px; }
.settings-page .settings-danger-actions .quit-btn { flex: 1 1 0; width: auto; min-width: 0; padding-inline: 6px; white-space: nowrap; font-size: 12px; }

@media (max-width: 1000px) {
  .settings-page .settings-columns { grid-template-columns: minmax(0, 1fr); gap: 20px; }
}

/* 每日刷新时间：等宽数字的时间输入 + 两个常用预置（深色主题的控件配色由 html 的 color-scheme 接管） */
/* 时间输入 + 两个预设：输入在上、预设在下一行；输入框宽度跟随两个按钮的总宽（含间距） */
.settings-page .setting-time {
  display: inline-flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  flex: 0 0 auto;
}
.settings-page .setting-time-presets { display: inline-flex; align-items: center; gap: 8px; }
.settings-page .setting-time .setting-time-input { width: 100%; min-width: 0; }
/* 设置页的行内按钮：三个主题给同一套盒模型（终末地右侧 padding 20px、瑞士 1px 边框，
   于是同样的「零点」宽出 10px）。尺寸统一后短标签还有一个共同的最小宽度。 */
.settings-page .setting-row .tl-entry-btn {
  min-width: 64px;
  height: 32px;
  padding: 0 12px;
  letter-spacing: 0.24px;
  border-width: 2px;
}
.settings-page .setting-time-input {
  width: 108px; padding: 6px 10px;
  font: 800 14px/1.2 var(--font-mono); font-variant-numeric: tabular-nums;
  color: var(--text-primary); background: var(--surface-raised);
  border: 1px solid var(--rule-strong);
}
.settings-page .setting-time-input::-webkit-calendar-picker-indicator { opacity: .7; cursor: pointer; }

/* 设置抽屉共用页头、独立滚动区和底栏。留出桌面窗口标题栏。 */
.settings-mask {
  inset: 0; margin: 0; max-width: none; max-height: none;
  border: 0; overflow: hidden;
}
.settings-mask::backdrop { background: transparent; }
.settings-mask .edit-popup.settings-drawer {
  padding: 0; height: 100%; max-height: 100%; overflow: hidden;
  display: flex; flex-direction: column; background: var(--surface-raised);
}
.settings-mask .edit-popup.settings-drawer::before { content: none; }
.drawer-head, .drawer-foot {
  display: flex; flex: none; align-items: center; justify-content: space-between;
  gap: 12px; padding: 14px 22px; background: var(--bg-secondary);
}
.drawer-head { border-bottom: 1px solid var(--border-color); }
.drawer-head h3 { margin: 0; font-size: 17px; }
.drawer-head .cancel-btn { flex: none; min-width: 76px; }
.drawer-foot { font-size: 12px; line-height: 1.6; border-top: 1px solid var(--border-color); }
.drawer-body { flex: 1; min-height: 0; overflow: auto; scrollbar-width: thin; padding: 20px 22px; }
.drawer-body h4 { margin: 22px 0 0; padding-bottom: 9px; border-bottom: 2px solid var(--border-color); }
.guide-body { user-select: text; }
.guide-body h4:first-child { margin-top: 0; }
.guide-steps { list-style: none; margin: 0; padding: 0; counter-reset: guide; }
.guide-steps li { position: relative; padding: 13px 0 0 40px; counter-increment: guide; }
.guide-steps li::before {
  content: counter(guide, decimal-leading-zero); position: absolute; left: 0; top: 13px;
  padding: 3px 6px; font: 700 12px/1.4 var(--font-mono);
  background: var(--text-primary); color: var(--surface-raised);
}
.guide-steps strong { font-size: 14px; line-height: 1.6; }
.guide-steps p { margin: 3px 0 0; font-size: 13px; line-height: 1.7; }
.guide-body .drawer-facts dd { display: block; }
.drawer-facts {
  display: grid; grid-template-columns: 88px minmax(0,1fr); margin: 0;
  font-size: 13px; line-height: 1.65;
}
.drawer-facts dt, .drawer-facts dd {
  display: flex; align-items: center; margin: 0; padding: 10px 0;
  border-bottom: 1px solid var(--rule-soft); overflow-wrap: anywhere;
}
.drawer-facts dt { font-weight: 700; font-size: 12px; }
.about-repo { gap: 12px; justify-content: space-between; font: 12px/1.6 var(--font-mono); }
.about-repo span { min-width: 0; user-select: text; }
.about-repo button { min-width: 72px; justify-content: center; }
.health-summary { background: var(--bg-secondary); padding: 14px 16px; border-left: 4px solid var(--text-primary); }
.health-summary strong { font-size: 15px; }
.health-summary p, .health-empty, .about-intro { margin: 8px 0 0; font-size: 13px; line-height: 1.7; }
.health-empty { padding: 24px 0; text-align: center; }
.health-item { padding: 18px 0; border-bottom: 1px solid var(--border-color); }
.health-head { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
.health-head strong { font-size: 15px; overflow-wrap: anywhere; }
.health-diff { flex: none; font-weight: 800; font-size: 13px; }
.health-diff.over { border-bottom: 3px solid #d9534f; }
.health-diff.under { border-bottom: 3px solid #b8860b; }
.health-meta { font-size: 12px; opacity: .8; margin: 5px 0 12px; overflow-wrap: anywhere; }
.health-nums { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)) auto; align-items: center; gap: 12px; font-size: 12px; }
.health-nums b { display: block; font-size: 16px; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.about-hero { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; }
.about-avatar {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
  object-fit: cover;
  border: 2px solid var(--border-color);
  background: var(--surface-raised);
}
.about-hero-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
/* 应用名 + 版本徽标：名字大而重，徽标等宽反底 —— 与作者行的 LV 徽标同一套语言 */
.about-name {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 900;
  letter-spacing: .5px;
}
.about-version {
  padding: 1px 6px;
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--bg-primary);
  background: var(--text-primary);
}
/* 拉丁名与简介都是辅助信息：等宽 + 一点正字距，和中文分开，不与标题抢层级 */
.about-latin {
  font-family: var(--font-mono);
  font-size: 11px;
  letter-spacing: .14em;
  text-transform: uppercase;
  opacity: .62;
}
@media (max-width: 1000px) {
  .settings-page .theme-picker { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-rows: none; grid-auto-flow: row; }
}
@media (max-width: 540px) {
  .settings-page .settings-body { padding: 16px; }
  .settings-page .setting-row { align-items: flex-start; flex-direction: column; gap: 12px; }
}
@media (forced-colors: active) {
  .theme-preview-option.active { outline: 2px solid Highlight; }
}
</style>
