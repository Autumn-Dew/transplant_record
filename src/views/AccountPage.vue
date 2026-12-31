<template>
  <div class="local-music" :class="{ entered: entered }">
    <!-- Header -->
    <div class="local-header">
      <div><h2>代肝代办</h2><p class="desc">管理老板账号与托管服务</p></div>
      <div class="legend">
        <div class="legend-row">
          <span class="legend-label">类型</span>
          <span class="legend-item"><span class="legend-dot" style="background:#00B0FF"></span>单次</span>
          <span class="legend-item"><span class="legend-dot" style="background:#FF6D00"></span>托管</span>
          <span class="legend-item"><span class="legend-dot" style="background:#9E9E9E"></span>已确认</span>
        </div>
        <div class="legend-row">
          <span class="legend-label">金额</span>
          <span class="legend-item"><span class="legend-dot" style="background:#FF1744"></span>≥100</span>
          <span class="legend-item"><span class="legend-dot" style="background:#FFEA00"></span>50-99</span>
          <span class="legend-item"><span class="legend-dot" style="background:#00E676"></span>1-49</span>
          <span class="legend-item"><span class="legend-dot" style="background:#BDBDBD"></span>无</span>
        </div>
      </div>
    </div>

    <!-- 列表视图 -->
    <div>
      <!-- Toolbar -->
      <div class="local-toolbar list-toolbar">
        <button class="rc-global-btn" @click="handleAdd">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
          <span>新增</span>
        </button>
        <span class="view-tabs view-switch" role="group" aria-label="代办范围">
          <button class="tl-entry-btn" :aria-pressed="view === 'all'" :class="{ active: view === 'all' }" @click="view = 'all'">全部</button>
          <button class="tl-entry-btn" :aria-pressed="view === 'todo'" :class="{ active: view === 'todo' }" @click="view = 'todo'">代办</button>
          <!-- 已结束：已归档 / 已取消 / 已完成的记录在这里，便于查看并清理 -->
          <button class="tl-entry-btn" :aria-pressed="view === 'closed'" :class="{ active: view === 'closed' }" @click="view = 'closed'">已结束</button>
        </span>
        <span class="sort-caption">排序</span>
        <span class="view-tabs" role="group" aria-label="记录排序">
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'default'" :class="{ active: sortMode === 'default' }" @click="setSortMode('default')" title="保留列表顺序，新项目排在末尾">默认</button>
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'hosting'" :class="{ active: sortMode === 'hosting' }" @click="setSortMode('hosting')">托管</button>
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'time'" :class="{ active: sortMode === 'time' }" @click="setSortMode('time')">时间</button>
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'fee'" :class="{ active: sortMode === 'fee' }" @click="setSortMode('fee')">金额</button>
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'game'" :class="{ active: sortMode === 'game' }" @click="setSortMode('game')">游戏</button>
        </span>
        <label class="select-limit-box" title="最多可同时选中的记录数">
          <span>多选上限</span>
          <input type="number" min="1" v-model.number="selectLimit" />
        </label>
        <div class="toolbar-spacer"></div>
        <div class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><circle cx="11" cy="11" r="8" stroke-width="2"/><path d="M21 21l-4.35-4.35" stroke-width="2"/></svg>
          <input v-model="searchQuery" type="text" placeholder="搜索昵称、账号、游戏或服务" class="search-input" />
          <button v-if="searchQuery" class="search-clear" @click="searchQuery = ''">×</button>
        </div>
      </div>


      <!-- 统计概览 -->
      <div class="summary-strip" v-if="view === 'all' || view === 'todo'">
        <span class="summary-chip">总记录 <strong>{{ activeRecords.length }}</strong></span>
        <span class="summary-chip">未完成 <strong>{{ pendingCount }}</strong></span>
        <span class="summary-chip">托管中 <strong>{{ hostingCount }}</strong></span>
        <span class="summary-chip">总收费 <strong>¥{{ totalFeeSum }}</strong></span>
      </div>

      <!-- 游戏筛选 -->
      <div class="folder-strip" v-if="view === 'all' && gameChips.length > 1">
        <span class="folder-chip" :class="{ active: gameFilter === '' }" @click="gameFilter = ''">全部 <span class="folder-count">{{ activeRecords.length }}</span></span>
        <button v-for="chip in gameChips" :key="chip.id" class="folder-chip" :class="{ active: gameFilter === chip.id }" :aria-pressed="gameFilter === chip.id" @click="gameFilter = chip.id">{{ chip.name }} <span class="folder-count">{{ chip.count }}</span></button>
      </div>

      <!-- 数据列表 -->
      <div class="song-list record-list account-list" :class="{ 'with-fee': sortMode === 'fee' }" :key="listKey" v-if="view === 'all' || view === 'todo' || view === 'closed'">
        <div v-if="visibleRecords.length" class="record-columns">
          <span>昵称 / 账号</span><span>游戏</span><span>服务项目</span><span>状态 / 进度</span>
          <span>备注</span><span class="amount" v-if="sortMode === 'fee'">总收费</span>
          <span>创建时间</span><span>操作</span>
        </div>
        <div
          v-for="(item, idx) in visibleRecords"
          :key="item.id"
          class="song-item"
          :class="{ dimmed: isGrayed(item), hosting: item.status === 2, selected: isSelected(item.id), done: isRecordDone(item) }"
          :style="rowStyle(item, idx)"
          @click="toggleSelect(item.id)"
        >
          <div class="song-info">
            <div class="song-name" :title="getDisplayName(item)">{{ getDisplayName(item) || '未命名' }}</div>
            <div class="song-artist">{{ maskAccount(item.account) || '无账号' }}</div>
          </div>

          <div class="col-fixed" :title="gameLabel(item)">{{ gameLabel(item) }}</div>

          <div class="col-fixed">
            <span v-if="item.service" :title="item.service">{{ item.service }}</span>
            <span class="fee-dim" v-else>—</span>
          </div>

          <div class="col-fixed">
            <span v-if="isRecordDone(item)">已完成</span>
            <span v-else-if="isLocked(item)">待激活</span>
            <span v-else-if="isConfirmedToday(item)">今日已确认</span>
            <span v-else-if="item.state === 'paused'">暂停中</span>
            <span v-else-if="isHosting(item)" class="pr-cell" :class="dueClass(item)" :title="progressTitle(item) + dueTitleSuffix(item)">
              <span class="pr-text">{{ hostViewOf(item).completed }}/{{ hostViewOf(item).planned }}次
                <span class="pr-pct" :style="{ color: progressColor(item) }">{{ progressPercent(item) }}%</span>
              </span>
              <span class="pr-bar">
                <span
                  v-for="n in SEGMENT_TOTAL"
                  :key="n"
                  class="pr-seg"
                  :class="{ on: n <= progressSegments(item) }"
                  :style="n <= progressSegments(item) ? { background: progressColor(item), borderColor: progressColor(item) } : null"
                ></span>
              </span>
            </span>
            <span v-else>单次</span>
          </div>

          <div class="col-fixed col-note" :title="item.note">{{ item.note || '—' }}</div>

          <div class="col-fixed amount" v-if="sortMode === 'fee'">
            <span v-if="item.totalFee">¥{{ item.totalFee }}</span>
            <span class="fee-dim" v-else>—</span>
          </div>

          <div class="col-fixed col-time">{{ formatTime(item.createdAt) }}</div>

          <div class="song-actions">
            <button class="song-btn" @click.stop="openDetailDialog(item)" title="详细信息">
              <span style="font-size:14px;">📄</span>
            </button>
            <button
              class="song-btn"
              data-sfx-overcharge
              @click.stop="handleConfirm(item)"
              :style="getConfirmStyle(item.id)"
              :title="confirmButtonTitle(item)"
              :disabled="isLocked(item) || item.status === 0 || isConfirmedToday(item)"
            >
              <span style="font-size:14px;">✓</span>
            </button>
            <button
              class="song-btn"
              data-sfx-overcharge
              @click.stop="handleDelete(item)"
              :style="getDeleteStyle(item.id)"
              :title="deleteTitle(item)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M10 11v6M14 11v6M5 6h14v14a2 2 0 012 2H7a2 2 0 01-2-2V6z"/></svg>
            </button>
            <button class="song-btn" @click.stop="todaySkip(item)" data-sfx-overcharge :style="getActionStyle('skip', item)" :title="actionTitle('skip', item)">
              <!-- 跳过今天：图像图标（三角 + 竖线），不再用符号 -->
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 5l10 7-10 7V5z" /><path d="M19 5v14" /></svg>
            </button>
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState
          v-if="filteredRecords.length === 0 && records.length === 0"
          icon="doc"
          text='暂无代肝代办，点击"新增"开始'
        />
        <EmptyState
          v-if="filteredRecords.length === 0 && records.length > 0"
          icon="search"
          text="没有匹配的记录"
        />
      </div>

      <!-- 项目详情：与「代肝记录」同一套弹窗版式（实现见 components/ProjectDetail.vue） -->
      <ProjectDetail
        v-if="detail"
        :detail="detail"
        :game-options="gameOptions"
        @close="closeDetail"
        @save="onDetailSave"
        @archive="onDetailArchive"
        @restore="onDetailRestore"
        @add-period="onDetailAddPeriod"
        @remove="onDetailRemove"
        @force-remove="onDetailForceRemove"
      />
    </div>
  </div>
</template>

<script>
export default { name: 'AccountPage' }
</script>
<script setup>
import { ref, computed, onMounted, onUnmounted, inject } from 'vue'
import { useEditState } from '@/composables/useEditState'
import { useRowSelect } from '@/composables/useRowSelect'
import { useConfirmClick } from '@/composables/useConfirmClick.js'
import { maskAccount, getDisplayName, PLATFORM_OPTIONS } from '@/domain/mask.js'
import { RESULT } from '@/domain/completion.js'
import { confirmExecution, todayTaskItems } from '@/services/projectService.js'
import ProjectDetail from '@/components/ProjectDetail.vue'
import EmptyState from '@/components/EmptyState.vue'
import { projectsRepo, gamesRepo } from '@/data/repos.js'
import { completeTaskById, localToday } from '@/utils/taskComplete.js'
import {
  updateProject, archiveProject, hardDeleteProject, forceDeleteProject, canHardDelete,
  restoreProject, addHostingPeriod, reconcileMissedDays,
} from '@/services/projectService.js'
import { buildProjectDetail } from '@/services/projectDetail.js'
import { gameOptions as buildGameOptions } from '@/domain/games.js'
import { isHosting, hostView, hostAlert, isClosed, isCompleted, isArchived } from '@/domain/project.js'
import { percentOf, progressColorByPercent, segmentsByPercent, SEGMENT_TOTAL } from '@/utils/progress.js'
import { typeColor, feeColor } from '@/utils/fee.js'
import { usePageEnter } from '@/composables/usePageEnter.js'

const navigateToAdd = inject('navigateToAdd')
const { startAdd } = useEditState()

// 下拉选项：游戏来自「游戏管理」目录（新增游戏后自动出现）
const gameOptions = computed(() => buildGameOptions(gamesRepo.state.value))
const gameNames = computed(() => new Map(gameOptions.value.map(g => [g.value, g.label])))
const gameLabel = r => r.gameName || gameNames.value.get(r.game) || r.game || '—'
const platformOptions = PLATFORM_OPTIONS

// ══════ 入场动画（统一节奏见 composables/usePageEnter）══════
const { entered, replay, staggerStyle } = usePageEnter()

// ══════ 数据（统一经由 Repository，页面不再直接读写 localStorage）══════
// 数据补齐统一在 src/main.js 的 hydrateAll() 里做，页面不再各自 hydrate
const { isSelected, toggleSelect, selectLimit } = useRowSelect()
const records = projectsRepo.state

// ══════ 工具函数（maskAccount / getDisplayName 见 @/composables/useMask）══════
function formatTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

// ══════ 确认完成（多次点击保护：连点 4 次生效，机制见 composables/useConfirmClick） ══════
const confirmCfm = useConfirmClick()
function getConfirmStyle(id) { return confirmCfm.styleOf(id) }
function confirmButtonTitle(item) {
  if (isLocked(item)) return '上一托管未完成，暂不可确认'
  if (isConfirmedToday(item)) return '今日已确认，明日可再次确认'
  return confirmCfm.titleOf(item.id, '确认完成')
}

function handleConfirm(item) {
  if (!confirmCfm.trigger(item.id)) return
  executeConfirm(item)
}

// 确认完成：统一走 service / repository
//   * 每次实际执行都会生成一条独立的执行记录（不再只在最后一天记录）
//   * 托管次数用尽自动完成，并解锁续费项目
// 失败原因（未开始 / 暂停 / 今日已确认 / 已关闭 …）以前被静默吞掉，点了没反应；
// 现在把 service 的 reason 翻成人话提示出来。
const CONFIRM_FAIL_TEXT = {
  'not-found': '记录不存在，可能已被删除',
  'confirmed-today': '今天已经确认过了（托管每天只能确认一次）',
  'not-started': '托管还没开始，暂时不能确认',
  'paused': '项目已暂停，请先恢复',
  'closed': '项目已归档或已取消，不能再确认',
  'local-persist-failed': '保存失败，请重试',
}
function executeConfirm(item) {
  const r = completeTaskById(item.id)
  if (r && r.ok === false) alert(CONFIRM_FAIL_TEXT[r.reason] || '确认失败，请重试')
  return r
}

// ══════ 删除（多次点击保护） ══════
const deleteCfm = useConfirmClick()
function getDeleteStyle(id) { return deleteCfm.styleOf(id) }
// 有历史执行记录或被续费引用的项目一律「归档」，其余才物理删除
function deleteAction(item) {
  return canHardDelete(item.id).ok ? '删除' : '归档（保留历史记录）'
}
function deleteTitle(item) { return deleteCfm.titleOf(item.id, deleteAction(item)) }
function removeRecord(item) {
  if (canHardDelete(item.id).ok) hardDeleteProject(item.id)
  else archiveProject(item.id)
}
function handleDelete(item) {
  if (!deleteCfm.trigger(item.id)) return
  removeRecord(item)
}

// ══════ 锁定态（续费项目：上一托管未完成） ══════
function isLocked(item) {
  return !!item.locked
}

// ══════ 已完成（含归档 / 取消）：与「进行中」明确分层 ══════
// 列表里两者混排时，靠灰调 + 删除线 + 左缘灰条 + 「已完成」字样区分，
// 不再让一条结束的托管看起来和正在跑的一样。
function isRecordDone(item) {
  if (!item) return false
  return item.status === 0 || isCompleted(item) || isArchived(item) || isClosed(item)
}

// ══════ 托管「每日只能确认一次」═════
// 用本地日期（避免 toISOString 的 UTC 跨时区偏移），并跟随设置里的「每日刷新时间」：
// 跨过刷新点才算新的一天 —— 所以存成 ref，在设置变更 / 窗口重新聚焦时重算。
const todayStr = ref(localToday())
function refreshToday() {
  todayStr.value = localToday()
  // 跨天 / 回到窗口时补一次漏做：昨天该做却没做的，结束日往后补一天
  try { reconcileMissedDays({ today: todayStr.value }) } catch { /* 校正失败不影响浏览 */ }
}
onMounted(() => {
  window.addEventListener('tr-daily-reset-changed', refreshToday)
  window.addEventListener('focus', refreshToday)
})
onUnmounted(() => {
  window.removeEventListener('tr-daily-reset-changed', refreshToday)
  window.removeEventListener('focus', refreshToday)
})
function isConfirmedToday(item) {
  return item.status === 2 && item.lastConfirmDate === todayStr.value
}
// 灰显（待激活 / 今日已确认）：一律沉底显示
function isGrayed(item) {
  return isLocked(item) || isConfirmedToday(item)
}

// ══════ 竖线颜色：上段类型色 + 下段价格色 ══════
function getTypeColor(item) {
  // 灰显（待激活 / 今日已确认）→ 灰；托管 → 橙；单次 → 蓝
  return typeColor(isHosting(item), { muted: isGrayed(item) })
}
function getFeeColor(item) {
  return feeColor(item.totalFee)
}
function rowStyle(item, idx) {
  const base = staggerStyle(idx)
  const typeColor = getTypeColor(item)
  const feeColor = getFeeColor(item)
  return {
    ...base,
    '--bar-top': typeColor,
    '--bar-bottom': feeColor || typeColor,
  }
}
const searchQuery = ref('')
const gameFilter = ref('')
const view = ref('all')       // all | todo | closed（closed = 已结束：已归档 / 已取消 / 已完成）

// 「代办」视图：与「全部」共用同一份列表与样式，只筛出今日未确定的托管与未确定的单项
const todoIds = computed(() => new Set(todayTaskItems(todayStr.value).map(t => String(t.id))))
const visibleRecords = computed(() => (
  view.value === 'todo'
    ? filteredRecords.value.filter(r => todoIds.value.has(String(r.id)))
    : filteredRecords.value
))
const sortMode = ref('default')

const listKey = ref(0)
function setSortMode(mode) {
  if (sortMode.value === mode) return
  sortMode.value = mode
  listKey.value++
  replay()  // 重新触发列表入场动画
}
const filteredRecords = computed(() => {
  // 「已结束」视图列出全部结束（status 0 / 已归档 / 已取消）的记录 ——
  // 这些记录在「全部 / 代办」里是看不到的，但数据仍然存在，需要能在这里找到并清理。
  const closedView = view.value === 'closed'
  let list = records.value.filter(r => (
    closedView ? (r.status === 0 || isClosed(r)) : (r.status !== 0 && !isClosed(r))
  ))
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(r => (
      (getDisplayName(r) || '').toLowerCase().includes(q) ||
      (r.account || '').toLowerCase().includes(q) ||
      (r.game || '').toLowerCase().includes(q) ||
      gameLabel(r).toLowerCase().includes(q) ||
      String(r.service ?? '').includes(q) ||
      (r.note || '').toLowerCase().includes(q) ||
      (r.wechatName || '').toLowerCase().includes(q) ||
      (r.qqName || '').toLowerCase().includes(q)
    ))
  }
  if (view.value === 'all' && gameFilter.value && gameChips.value.length > 1 && gameChips.value.some(c => c.id === gameFilter.value)) {
    list = list.filter(r => r.game === gameFilter.value)
  }
  if (sortMode.value === 'default') return list
  // 选择其他排序时，仍将待激活和今日已确认的项目排在后面。
  list = [...list].sort((a, b) => {
    const da = isGrayed(a) ? 1 : 0
    const db = isGrayed(b) ? 1 : 0
    if (da !== db) return da - db
    if (sortMode.value === 'fee') return (Number(b.totalFee) || 0) - (Number(a.totalFee) || 0)
    if (sortMode.value === 'hosting') return (b.status === 2 ? 1 : 0) - (a.status === 2 ? 1 : 0)
    if (sortMode.value === 'game') return (a.game || '').localeCompare(b.game || '')
    return (b.createdAt || '').localeCompare(a.createdAt || '')
  })
  return list
})

const gameChips = computed(() => {
  const map = new Map()
  for (const r of activeRecords.value) {
    if (!r.game) continue
    if (!map.has(r.game)) map.set(r.game, { id: r.game, name: gameLabel(r), count: 0 })
    map.get(r.game).count++
  }
  return [...map.values()]
})

// ══════ 统计 ══════
const activeRecords = computed(() => records.value.filter(r => r.status !== 0))
const pendingCount = computed(() => records.value.filter(r => r.status === 1).length)
const hostingCount = computed(() => records.value.filter(r => r.status === 2).length)
// ── 托管进度：百分比 / 色阶 / 刻度都走 utils/progress，与日报共用 ──
// 日期 / 天数 / 剩余都走 domain 的 hostView（全站唯一口径），today 用响应式的「今天」。
// 列表里同一项会被模板调用好几次，这里按「记录 + 今天」缓存一份，避免重复算日期。
const hostViewCache = computed(() => {
  const map = new Map()
  for (const r of records.value) {
    if (r && r.id != null) map.set(String(r.id), hostView(r, { today: todayStr.value }))
  }
  return map
})
function hostViewOf(item) {
  if (!item) return hostView(null, { today: todayStr.value })
  return hostViewCache.value.get(String(item.id)) || hostView(item, { today: todayStr.value })
}
function progressPercent(item) {
  const p = hostViewOf(item)
  return percentOf(p && p.completed, p && p.planned)
}
function progressColor(item) { return progressColorByPercent(progressPercent(item)) }
function progressSegments(item) { return segmentsByPercent(progressPercent(item)) }
// 临期 / 做不完：统一走 domain 的 hostAlert
//   视觉档位与剩余天数一一对应（产品指定）：
//     两侧加粗 → 过期 / 今天到期 / 剩 3 天 / 做不完
//     中间加粗 → 剩 2 天
//     只有细框 → 剩 1 天 / 已完成 ≥90%
const ALERT_CLASS = { bars: 'is-due due-1', mid: 'is-due due-3', plain: 'is-due due-2' }
function alertOf(item) { return hostAlert(hostViewOf(item)) }
function dueClass(item) {
  const a = alertOf(item)
  return a ? (ALERT_CLASS[a.tone] || '') : ''
}
function dueSoon(item) { return !!alertOf(item) }
function dueBadgeText(item) {
  const a = alertOf(item)
  return a ? a.short : ''
}
// 悬停才显示的说明（版面上不写字）
function dueTitleSuffix(item) {
  const a = alertOf(item)
  return a ? '｜' + a.full : ''
}

function dueBadgeTitle(item) {
  const a = alertOf(item)
  return a ? a.full : ''
}

function progressTitle(item) {
  const p = hostViewOf(item)
  const pct = progressPercent(item)
  const a = alertOf(item)
  return `已完成 ${p.completed}/${p.planned} 次（${pct}%）` + (a ? '｜' + a.full : '')
}
const totalFeeSum = computed(() => activeRecords.value.reduce((s, r) => s + (Number(r.totalFee) || 0), 0))

// ══════ 项目详情抽屉（数据组装见 services/projectDetail.js）══════
// 编辑只 patch 当前项目：历史周期、逐期收入与执行记录都不受影响。
const detail = ref(null)
function refreshDetail() {
  if (!detail.value) return
  const next = buildProjectDetail(String(detail.value.project.id))
  if (!next) { detail.value = null; return }   // 项目已不存在（物理删除后）
  detail.value = next
}
// ══════ 今日代办：直接从列表操作（原「今日」选项卡已移除）══════
// 与「确认 / 删除」走同一套多次点击机制（composables/useConfirmClick）
const actionCfm = useConfirmClick()
// 今日代办只保留「跳过今天」（不再提供「记录异常」与「延后到明天」）
const ACTION_LABEL = { skip: '跳过今天' }
function actionKey(kind, item) { return kind + ':' + String(item.id) }
function getActionStyle(kind, item) { return actionCfm.styleOf(actionKey(kind, item)) }
function actionTitle(kind, item) { return actionCfm.titleOf(actionKey(kind, item), ACTION_LABEL[kind]) }
function runAction(kind, item) {
  const key = actionKey(kind, item)
  if (!actionCfm.trigger(key)) return
  if (kind === 'skip') confirmExecution(String(item.id), { result: RESULT.SKIPPED, plannedDate: todayStr.value })
}
function todaySkip(item) { runAction('skip', item) }
function openDetailDialog(item) {
  detail.value = buildProjectDetail(String(item.id))
}
function closeDetail() { detail.value = null }
function onDetailSave(patch) {
  if (!detail.value) return
  updateProject(String(detail.value.project.id), patch || {})
  refreshDetail()
}
function onDetailArchive() { if (detail.value) { archiveProject(detail.value.project.id); refreshDetail() } }
function onDetailRestore() { if (detail.value) { restoreProject(detail.value.project.id); refreshDetail() } }
// ── 续费 = 在原项目上加天数 + 记一笔收费（不新建项目）──
function onDetailAddPeriod(payload) {
  if (!detail.value) return
  const id = detail.value.project.id
  addHostingPeriod(id, payload || {})
  refreshDetail()
}
function onDetailRemove() {
  if (!detail.value) return
  const r = hardDeleteProject(detail.value.project.id)
  if (r && r.ok) closeDetail()
  else refreshDetail()
}
// 强制删除：连执行记录一起删，并清理其它项目对它的引用（早期/后期数据冲突时用）
function onDetailForceRemove() {
  if (!detail.value) return
  const r = forceDeleteProject(detail.value.project.id)
  if (r && r.ok) closeDetail()
  else refreshDetail()
}

// ══════ 新增 ══════
function handleAdd() { startAdd('accounts'); navigateToAdd('accounts') }

// ══════ 键盘 ══════
function onKeydown(e) {
  if (e.key === 'Escape') { closeDetail() }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
/* 临期提醒：进度条加红边框（剩余 ≤3 天 / 已过期） */
/* 临期：细红边框包裹内容；顶部用「分段加粗」表达紧急度 */
/*   剩 3 天 → 普通边框
     剩 2 天 → 顶部中间一段加粗
     剩 1 天 → 顶部左右两段加粗、中间保持细线 */
.pr-cell.is-due {
  position: relative;
  border: 1px solid #d9534f;
  padding: 3px 6px;
  width: fit-content;
}
.pr-cell.is-due::before {
  content: '';
  position: absolute;
  top: -1px; height: 3px;
  display: none;
  background: #d9534f;
}
/* 临期：细边框包裹内容；顶部一条「分段加粗」表达紧急度，并用颜色分档
   可做 3 天 → 琥珀 + 顶部中间一小段（占比 16%）
   可做 2 天 → 橙色 + 顶部中间大半段（占比 50%）
   可做 1 天 / 已过期 → 红色 + 顶部两侧整段（中间留 1px 细线） */
.pr-cell.is-due {
  position: relative;
  border: 1px solid var(--due-color, #d9534f);
  padding: 3px 6px;
  width: fit-content;
}
.pr-cell.is-due::before {
  content: '';
  position: absolute;
  top: -1px; height: 4px;
  display: none;
  background: var(--due-color, #d9534f);
}
.pr-cell.due-2 { --due-color: #c99a2e; }   /* 可做 3 天：琥珀 */
.pr-cell.due-3 { --due-color: #e07a2e; }   /* 可做 2 天：橙 */
.pr-cell.due-1 { --due-color: #d9534f; }   /* 可做 1 天 / 过期：红 */
/* 顶部标记长度随档位递增：一小段 → 大半段 → 两侧整段 */
.pr-cell.due-2::before { display: block; left: 42%; right: 42%; }
.pr-cell.due-3::before { display: block; left: 25%; right: 25%; }
.pr-cell.due-1::before {
  display: block; left: 0; right: 0;
  background: linear-gradient(90deg, var(--due-color) 0 40%, transparent 40% 60%, var(--due-color) 60% 100%);
}
/* ── 托管进度：次数 + 10 格刻度条 ── */
.pr-cell { display: flex; flex-direction: column; gap: 3px; align-items: flex-start; }
.pr-text { font-family: var(--font-mono); font-size: 11px; display: flex; align-items: baseline; gap: 4px; }
.pr-pct { font-size: 10px; font-weight: 700; }
.pr-bar { display: flex; gap: 1px; width: 82px; }
.pr-seg {
  flex: 1 1 0; height: 7px;
  border: 1px solid var(--border-color); background: transparent; opacity: 0.35;
}
.pr-seg.on { opacity: 1; }
.today-wrap { padding: 0 12px 16px; }
.view-switch { margin-right: 4px; }

.account-list {
  --account-start: minmax(112px, 1.1fr) minmax(78px, .9fr) minmax(92px, 1.15fr) minmax(124px, 1fr) minmax(80px, 1.5fr);
  --record-columns: var(--account-start) 138px 136px;
}
.account-list.with-fee { --record-columns: var(--account-start) minmax(74px, .7fr) 138px 136px; }
.col-time, .col-note { opacity: .8; }
.fee-main { font-size: 13px; font-weight: 700; }
.fee-sub { opacity: 0.7; font-size: 11px; }
.fee-dim { opacity: 0.35; }
.song-item { box-shadow: inset 18px 0 14px -14px var(--bar-top, rgba(128,128,128,0.35)); }
.song-item::after {
  content: '';
  position: absolute;
  left: 0; top: 0; bottom: 0;
  width: 8px;
  z-index: 1;
  background: linear-gradient(to bottom,
    var(--bar-top, var(--border-color)) 0%,
    var(--bar-top, var(--border-color)) 50%,
    var(--bar-bottom, var(--border-color)) 50%,
    var(--bar-bottom, var(--border-color)) 100%);
}
.song-item.dimmed { opacity: 0.3; pointer-events: none; }
.song-item.dimmed .song-actions { pointer-events: auto; }
/* dimmed 项目也参与入场动画（淡入 + 左滑） */
.local-music .song-item.dimmed {
  opacity: 0;
  transform: translateX(-20px);
  transition: opacity var(--motion-duration-fast) var(--motion-easing-standard),
              transform var(--motion-duration-fast) var(--motion-easing-standard);
}
.local-music.entered .song-item.dimmed {
  opacity: 0.3;
  transform: translateX(0);
}
.local-music.entered .song-item.hosting.dimmed {
  opacity: 0.5;
}
</style>
