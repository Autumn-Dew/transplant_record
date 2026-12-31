<template>
  <div class="local-music" :class="{ entered: entered }">
    <!-- Header -->
    <div class="local-header">
      <div><h2>代肝记录</h2><p class="desc">代肝代办确认完成后的记录</p></div>
      <div class="legend">
        <div class="legend-row">
          <span class="legend-label">类型</span>
          <span class="legend-item"><span class="legend-dot" style="background:#00B0FF"></span>单次</span>
          <span class="legend-item"><span class="legend-dot" style="background:#FF6D00"></span>托管</span>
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

    <div>
      <!-- Toolbar -->
      <div class="local-toolbar list-toolbar">
        <span class="sort-caption">排序</span>
        <span class="view-tabs" role="group" aria-label="记录排序">
          <button class="tl-entry-btn" :aria-pressed="sortMode === 'default'" :class="{ active: sortMode === 'default' }" @click="setSortMode('default')" title="保留列表顺序，新项目排在末尾">默认</button>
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
          <input v-model="searchQuery" type="text" placeholder="搜索…" class="search-input" />
          <button v-if="searchQuery" class="search-clear" @click="searchQuery = ''">×</button>
        </div>
      </div>

      <!-- 统计：记录数与入账概览；逐月 / 按游戏 / 最近入账的明细在「收入统计」抽屉里 -->
      <div class="summary-strip wd-summary">
        <span class="summary-chip">总记录 <strong>{{ doneRecords.length }}</strong></span>
        <span class="summary-chip">已完成 <strong>{{ completedCount }}</strong></span>
        <span class="summary-chip">累计入账 <strong>¥{{ allIncome }}</strong></span>
        <span class="summary-chip">本月入账 <strong>¥{{ monthIncome }}</strong></span>
        <span class="summary-chip" :class="{ 'chip-warn': unpaidTotal > 0 }" title="仍在托管中、尚未收齐的金额">未收 <strong>¥{{ unpaidTotal }}</strong><template v-if="unpaidCount">（{{ unpaidCount }} 单）</template></span>
        <button class="summary-chip wd-income-open" :title="'逐月收入 / 按游戏 / 最近入账（共 ' + incomeCount + ' 笔）'" @click="incomeOpen = true">
          收入统计 <strong>{{ incomeMonths.length }} 个月</strong>
        </button>
      </div>

      <!-- 数据列表：按项目聚合，一个项目一行（托管 30 天也只有一条），明细在弹窗里 -->
      <div class="song-list record-list diary-list" :key="listKey">
        <div v-if="groupedRecords.length" class="record-columns">
          <span>昵称 / 账号与日期</span><span>游戏</span><span>执行情况</span>
          <span>服务项目</span><span class="amount">金额</span><span>操作</span>
        </div>
        <div
          v-for="(g, idx) in groupedRecords"
          :key="g.key"
          class="song-item"
          :class="{ selected: isSelected(g.key) }"
          :style="rowStyle(g, idx)"
          @click="toggleSelect(g.key)"
        >
          <div class="song-info">
            <div class="song-name" :title="g.displayName">{{ g.displayName }}</div>
            <div class="song-artist">
              {{ maskAccount(g.account) || '无账号' }} · {{ dateRangeText(g) }}<template v-if="g.count > 1"> · 共 {{ g.count }} 条</template>
            </div>
          </div>

          <div class="col-fixed" :title="g.game">{{ g.game }}</div>

          <div class="col-fixed">
            <span v-if="g.wasHosting">{{ g.doneCount }} / {{ g.count }} 次</span>
            <span v-else-if="g.doneCount">已完成</span>
            <span v-else class="fee-dim">{{ resultLabel(g.latest) }}</span>
          </div>

          <div class="col-fixed">
            <span v-if="g.service" :title="g.service">{{ g.service }}</span>
            <span class="fee-dim" v-else>—</span>
          </div>

          <div class="col-fixed amount">
            <span v-if="g.fee">¥{{ g.fee }}</span>
            <span class="fee-dim" v-else>—</span>
          </div>

          <div class="song-actions">
            <button class="song-btn" @click.stop="openDetailDialog(g)" title="详细信息（含执行明细）">
              <span style="font-size:14px;">📄</span>
            </button>
            <button
              class="song-btn"
              data-sfx-overcharge
              @click.stop="handleDelete(g)"
              :style="getDeleteStyle(g.key)"
              :title="deleteTitle(g)"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 6h18M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2M10 11v6M14 11v6M5 6h14v14a2 2 0 012 2H7a2 2 0 01-2-2V6z"/></svg>
            </button>
          </div>
        </div>

        <!-- 空状态 -->
        <EmptyState v-if="groupedRecords.length === 0 && records.length === 0" icon="doc" text="完成代肝代办后自动生成" />
        <EmptyState v-if="groupedRecords.length === 0 && records.length > 0" icon="search" text="没有匹配的记录" />
      </div>

      <!-- 详细信息弹窗：一个项目的汇总 + 逐日执行明细 -->
      <div class="modal-mask" v-if="showDetail && detailGroup" @click.self="showDetail = false">
        <div class="edit-popup">
          <h4>详细信息</h4>
          <DrawerContent>
            <div class="detail-grid">
              <p class="detail-section">基本信息</p>
              <div class="detail-field"><span class="dl">游戏</span><span class="dv">{{ detailGroup.game }}</span></div>
              <div class="detail-field"><span class="dl">服务项目</span><span class="dv">{{ detailGroup.service || '—' }}</span></div>
              <div class="detail-field"><span class="dl">类型</span><span class="dv">{{ detailGroup.wasHosting ? '托管' : '单次' }}</span></div>
              <div class="detail-field"><span class="dl">账号</span><CopyField :value="detailGroup.latest.account" label="账号" /></div>
              <div class="detail-field"><span class="dl">密码</span><CopyField :value="detailGroup.latest.password" :text="maskPassword(detailGroup.latest.password)" label="密码" mono masked /></div>
              <div class="detail-field"><span class="dl">记录条数</span><span class="dv mono">{{ detailGroup.count }} 条（已完成 {{ detailGroup.doneCount }}）</span></div>
              <div class="detail-field full-row"><span class="dl">日期区间</span><span class="dv mono">{{ dateRangeText(detailGroup) }}</span></div>
              <p class="detail-section">平台名称</p>
              <div class="detail-field"><span class="dl">首选</span><span class="dv">{{ detailGroup.latest.preferredPlatform || '—' }}</span></div>
              <div class="detail-field"><span class="dl">微信</span><CopyField :value="detailGroup.latest.wechatName" label="微信" /></div>
              <div class="detail-field"><span class="dl">QQ</span><CopyField :value="detailGroup.latest.qqName" label="QQ" /></div>
              <div class="detail-field"><span class="dl">B站</span><CopyField :value="detailGroup.latest.bilibiliName" label="B站" /></div>
              <div class="detail-field"><span class="dl">小红书</span><CopyField :value="detailGroup.latest.xiaohongshuName" label="小红书" /></div>
              <div class="detail-field"><span class="dl">抖音</span><CopyField :value="detailGroup.latest.douyinName" label="抖音" /></div>
              <p class="detail-section">费用</p>
              <div class="detail-field"><span class="dl">总收费</span><span class="dv">{{ detailGroup.latest.totalFee ? '¥' + detailGroup.latest.totalFee : '—' }}</span></div>
              <div class="detail-field"><span class="dl">实际收费</span><span class="dv">{{ detailGroup.latest.actualFee ? '¥' + detailGroup.latest.actualFee : '—' }}</span></div>
              <div class="detail-field"><span class="dl">延后收费</span><span class="dv">{{ detailGroup.latest.delayedFee ? '¥' + detailGroup.latest.delayedFee : '—' }}</span></div>
              <div class="detail-field full-row"><span class="dl">备注</span><CopyField :value="detailGroup.latest.note" label="备注" wrap /></div>
              <p class="detail-section">执行明细（{{ detailGroup.count }} 条）</p>
            </div>
            <div class="wd-detail-list">
              <div v-if="detailGroup.count > 5" class="wd-detail-tools">
                <DrawerSearch v-model="detailQuery" label="搜索日期、结果、执行内容或备注" />
                <span role="status">{{ detailRows.length }} / {{ detailGroup.count }}</span>
              </div>
              <p v-if="!detailRows.length">没有匹配的明细</p>
              <div v-for="r in detailRows" :key="r.id" class="wd-detail-row">
                <span class="wd-detail-date">{{ doneDate(r) }} {{ r.time || '' }}</span>
                <span class="wd-detail-result">{{ resultLabel(r) }}</span>
                <span class="wd-detail-note">{{ detailNote(r) || '—' }}</span>
              </div>
            </div>
          </DrawerContent>
          <div class="edit-actions">
            <button class="cancel-btn" @click="showDetail = false">关闭</button>
          </div>
        </div>
      </div>

      <!-- 收入统计 · 右侧抽屉：概览 + 逐月 + 按游戏 + 最近入账
           口径与列表里的「累计 / 本月入账」完全一致（services/projectService.js 的 revenueStats） -->
      <div class="modal-mask" v-if="incomeOpen" @click.self="incomeOpen = false">
        <div class="edit-popup wd-income-popup" role="dialog" aria-modal="true" aria-label="收入统计">
          <h4>收入统计</h4>
          <DrawerContent>
            <p class="wd-income-tip">按<b>每笔收费（订单）</b>归月统计：同一笔钱不会因为执行记录有多条而被重复计算。</p>

            <div class="wd-income-cards">
              <div class="wd-income-card">
                <span class="wd-income-k">累计入账</span>
                <strong class="wd-income-v">¥{{ allIncome }}</strong>
                <span class="wd-income-s">{{ incomeCount }} 笔</span>
              </div>
              <div class="wd-income-card">
                <span class="wd-income-k">本月入账</span>
                <strong class="wd-income-v">¥{{ monthIncome }}</strong>
                <span class="wd-income-s">{{ monthIncomeCount }} 笔</span>
              </div>
              <div class="wd-income-card" :class="{ warn: unpaidTotal > 0 }">
                <span class="wd-income-k">未收</span>
                <strong class="wd-income-v">¥{{ unpaidTotal }}</strong>
                <span class="wd-income-s">{{ unpaidCount }} 单</span>
              </div>
            </div>

            <p class="detail-section">逐月收入</p>
            <div class="wd-income-table" v-if="incomeMonths.length">
              <div class="wd-income-row head"><span>月份</span><span>笔数</span><span>金额</span><span>占总收入</span></div>
              <div class="wd-income-row" v-for="m in incomeMonths" :key="m.month">
                <span class="mono">{{ m.month }}</span>
                <span class="mono">{{ m.count }}</span>
                <span class="mono">¥{{ m.total }}</span>
                <span class="wd-income-ratio">
                  <i class="wd-income-bar"><b :style="{ width: m.bar + '%' }"></b></i>
                  <em>{{ m.share }}%</em>
                </span>
              </div>
              <div class="wd-income-row total">
                <span>合计</span>
                <span class="mono">{{ incomeCount }}</span>
                <span class="mono">¥{{ allIncome }}</span>
                <span></span>
              </div>
            </div>
            <p class="wd-income-empty" v-else>还没有收费记录。</p>

            <p class="detail-section">按游戏</p>
            <div class="wd-income-games" v-if="incomeByGame.length">
              <div class="wd-income-game" v-for="g in incomeByGame" :key="g.game">
                <span class="wd-income-game-name" :title="g.game">{{ g.game }}</span>
                <i class="wd-income-bar"><b :style="{ width: g.bar + '%' }"></b></i>
                <span class="mono">¥{{ g.total }}</span>
                <span class="wd-income-game-count">{{ g.count }} 笔</span>
              </div>
            </div>
            <p class="wd-income-empty" v-else>—</p>

            <p class="detail-section">最近入账</p>
            <div class="wd-income-recent" v-if="recentIncome.length">
              <div class="wd-income-recent-row" v-for="r in recentIncome" :key="r.paymentId">
                <span class="mono">{{ r.paidAt }}</span>
                <span class="wd-income-recent-name" :title="r.displayName">{{ r.displayName || r.account || '—' }}</span>
                <span class="wd-income-recent-svc" :title="r.game + ' · ' + r.service">{{ r.game }} · {{ r.service }}</span>
                <span class="mono">¥{{ r.fee }}</span>
              </div>
            </div>
            <p class="wd-income-empty" v-else>—</p>
          </DrawerContent>
          <div class="edit-actions">
            <button class="cancel-btn" @click="incomeOpen = false">关闭</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import DrawerContent from '@/components/DrawerContent.vue'
import DrawerSearch from '@/components/DrawerSearch.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRowSelect } from '@/composables/useRowSelect'
import { useConfirmClick } from '@/composables/useConfirmClick.js'
import { maskAccount, getDisplayName, maskPassword } from '@/domain/mask.js'
import { RESULT_LABEL } from '@/domain/completion.js'
import { completionsRepo, projectsRepo } from '@/data/repos.js'
import { revenueStats, finishedProjectIds, releaseCompletionProgress } from '@/services/projectService.js'
import { isHosting } from '@/domain/project.js'
import { todayLocal } from '@/utils/date.js'
import { typeColor, feeColor } from '@/utils/fee.js'
import { usePageEnter } from '@/composables/usePageEnter.js'
import EmptyState from '@/components/EmptyState.vue'
import CopyField from '@/components/CopyField.vue'

const { isSelected, toggleSelect, selectLimit } = useRowSelect()

// ══════ 入场动画 ══════
// 入场动画（统一节奏见 composables/usePageEnter）
const { entered, replay, staggerStyle } = usePageEnter()

// ══════ 数据（统一经由 Repository）══════
// 数据补齐统一在 src/main.js 的 hydrateAll() 里做，页面不再各自 hydrate
const records = completionsRepo.state

// ── 未收款：仍在托管中的项目，总费用减去已收金额 ──
const unpaidStat = computed(() => {
  let due = 0
  let count = 0
  for (const r of projectsRepo.state.value) {
    if (!r || !isHosting(r)) continue
    const total = Number(r.totalFee) || 0
    if (total <= 0) continue
    const got = (r.payments || []).reduce((sum, p) => sum + (Number(p && p.amount) || 0), 0)
    if (total > got) { due += total - got; count++ }
  }
  return { due, count }
})
const unpaidTotal = computed(() => unpaidStat.value.due)
const unpaidCount = computed(() => unpaidStat.value.count)

// 实际完成日期（v2）；兼容 v1 的 date 字段
function doneDate(item) { return item.completedDate || item.date || '' }
function resultLabel(item) { return RESULT_LABEL[item.result || 'done'] || '已完成' }

// ══════ 搜索 ══════
const searchQuery = ref('')
const sortMode = ref('default')
const listKey = ref(0)
function setSortMode(mode) {
  if (sortMode.value === mode) return
  sortMode.value = mode
  listKey.value++
  replay()  // 重新触发列表入场动画
}

// ══════ 竖线颜色：上段类型色 + 下段价格色 ══════
function getTypeColor(item) {
  return typeColor(!!item.wasHosting)  // 托管亮橙 / 单次亮蓝
}
function getFeeColor(item) {
  return feeColor(item.fee || item.totalFee)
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

// 只统计「整个托管周期已经结束」的项目：进行中的托管项目不计入代肝记录。
// 托管 → 完成后（已完成 / 已归档 / 已到期 / 已取消）才算；单次 → 完成即算。
// 「整个周期已结束」的项目 id 由 service 判定（已完成 / 已归档 / 已取消 / 已到期），
// 组件不再自己拼业务口径。
const finishedIds = computed(() => finishedProjectIds())

const filteredRecords = computed(() => {
  const finished = finishedIds.value
  let list = records.value.filter(r => finished.has(String(r.projectId)))
  const q = searchQuery.value.trim().toLowerCase()
  if (q) {
    list = list.filter(r => (
      (r.displayName || getDisplayName(r) || '').toLowerCase().includes(q) ||
      (r.account || '').toLowerCase().includes(q) ||
      (r.game || '').toLowerCase().includes(q) ||
      String(r.service ?? '').includes(q) ||
      String(r.fee ?? '').includes(q) ||
      doneDate(r).includes(q) ||
      (r.note || '').toLowerCase().includes(q)
    ))
  }
  if (sortMode.value === 'default') return list
  // 可选排序：时间 / 金额 / 游戏。
  // 以前无论选哪种排序，都会先把「托管记录」整体推到最前（wasHosting 分组），
  // 导致时间顺序被打乱 —— 现在按所选维度纯粹排序，不再按类型分组。
  return [...list].sort((a, b) => {
    if (sortMode.value === 'fee') {
      const diff = (Number(b.fee) || 0) - (Number(a.fee) || 0)
      if (diff !== 0) return diff
    } else if (sortMode.value === 'game') {
      const diff = String(a.game || '').localeCompare(String(b.game || ''))
      if (diff !== 0) return diff
    }
    // 时间：完成日期 + 时间倒序；完全相同时用 id 兜底保证顺序稳定
    const da = `${doneDate(a)} ${a.time || ''}`
    const db = `${doneDate(b)} ${b.time || ''}`
    const diff = db.localeCompare(da)
    return diff !== 0 ? diff : String(b.id).localeCompare(String(a.id))
  })
})

// ══════ 统计 ══════
// 只统计「整个托管周期已完成」的项目（与列表口径一致）
const doneRecords = computed(() => {
  const finished = finishedIds.value
  return records.value.filter(r => finished.has(String(r.projectId)))
})
const completedCount = computed(() => doneRecords.value.filter(r => r.status === 0).length)

// ══════ 收入统计（收入在这里统计）══════
// 口径：每一笔收费（订单 payments）独立，按「收费归属日期」归月。
// ⚠ 绝不能用「执行记录的 fee 累加」：每条执行记录都带着所属项目的收费快照，
//   同一笔钱会被重复计算 N 次（真实数据：118 条记录累加 = 9158，而实际订单总额只有 1085）。
// 一次算出「全量 + 本月」两份快照，模板里多处引用都读同一份，避免反复遍历项目。
const revenueSnapshot = computed(() => ({
  all: revenueStats(),
  month: revenueStats({ month: todayLocal().slice(0, 7) }),
}))
const allIncome = computed(() => revenueSnapshot.value.all.total)
const monthIncome = computed(() => revenueSnapshot.value.month.total)
const monthIncomeCount = computed(() => revenueSnapshot.value.month.count)
const incomeItems = computed(() => revenueSnapshot.value.all.items || [])
const incomeCount = computed(() => incomeItems.value.length)
// 逐月（新的在上）：条宽相对「最大月」，右侧显示占总收入的百分比
const incomeMonths = computed(() => {
  const rows = revenueSnapshot.value.all.byMonth || []
  const max = rows.reduce((m, r) => Math.max(m, Number(r.total) || 0), 0) || 1
  const total = allIncome.value || 1
  return [...rows].reverse().map(r => ({
    ...r,
    bar: Math.max(2, Math.round(((Number(r.total) || 0) / max) * 100)),
    share: Math.round(((Number(r.total) || 0) / total) * 100),
  }))
})
// 按游戏聚合（同一笔钱只属于一个游戏，直接汇总订单即可）
const incomeByGame = computed(() => {
  const map = new Map()
  for (const it of incomeItems.value) {
    const key = it.game || '未分类'
    const row = map.get(key) || { game: key, total: 0, count: 0 }
    row.total += Number(it.fee) || 0
    row.count += 1
    map.set(key, row)
  }
  const rows = [...map.values()].sort((a, b) => b.total - a.total)
  const max = rows.reduce((m, r) => Math.max(m, Number(r.total) || 0), 0) || 1
  return rows.map(r => ({ ...r, bar: Math.max(2, Math.round((r.total / max) * 100)) }))
})
// 最近入账（收入统计抽屉里显示前 12 笔）
const recentIncome = computed(() => incomeItems.value.slice(0, 12))

// ══════ 按项目聚合 ══════
// 代肝记录是「每次执行一条」，所以一个 30 天的托管会有 30 条真实记录。
// 列表里按项目聚成一行（日期区间 + 条数），明细放进详情弹窗 —— 归档后不会一次刷出几十条。
function groupKeyOf(r) { return r.projectId ? `p:${r.projectId}` : `r:${r.id}` }

function latestOf(items) {
  return [...items].sort((a, b) => {
    const da = `${doneDate(a)} ${a.time || ''}`
    const db = `${doneDate(b)} ${b.time || ''}`
    return db.localeCompare(da)
  })[0]
}

const groupedRecords = computed(() => {
  const map = new Map()
  for (const r of filteredRecords.value) {
    const key = groupKeyOf(r)
    let g = map.get(key)
    if (!g) {
      g = { key, id: key, items: [] }
      map.set(key, g)
    }
    g.items.push(r)
  }
  for (const g of map.values()) {
    g.latest = latestOf(g.items)
    g.count = g.items.length
    g.doneCount = g.items.filter(r => (r.result || 'done') === 'done').length
    const dates = g.items.map(doneDate).filter(Boolean).sort()
    g.firstDate = dates[0] || ''
    g.lastDate = dates[dates.length - 1] || ''
    g.wasHosting = g.items.some(r => r.wasHosting)
    g.displayName = g.latest.displayName || getDisplayName(g.latest) || '未命名'
    g.account = g.latest.account
    g.game = g.latest.gameName || g.latest.game || '—'
    g.service = g.latest.service || ''
    // 收费是「项目的」金额，每条记录都带着同一份快照 —— 只能取一条，绝不能累加
    g.fee = Number(g.latest.totalFee) || Number(g.latest.fee) || 0
  }
  // 按项目首次出现的顺序，继续执行同一项目不会把整组移走。
  return [...map.values()]
})

function dateRangeText(g) {
  if (!g.firstDate && !g.lastDate) return '—'
  if (!g.firstDate || g.firstDate === g.lastDate) return g.firstDate || g.lastDate
  return `${g.firstDate} → ${g.lastDate}`
}

// ══════ 删除（多次点击保护，机制见 composables/useConfirmClick） ══════
const deleteCfm = useConfirmClick()
function getDeleteStyle(key) { return deleteCfm.styleOf(key) }
function deleteTitle(g) {
  const base = deleteCfm.titleOf(g.key, '删除')
  return g.count > 1 ? `${base}（整个项目 ${g.count} 条记录）` : base
}
function handleDelete(g) {
  if (!deleteCfm.trigger(g.key)) return
  // 聚合成一行，删除也按项目整段删；一次替换只落盘一次，避免 N 条记录触发 N 次持久化。
  const ids = new Set(g.items.map(r => String(r.id)))
  const removed = g.items.slice()
  completionsRepo.replaceAll(completionsRepo.plain().filter(r => !ids.has(String(r.id))))
  // 进度以项目的完成次数为准：删掉的到底是哪些记录，就从项目里扣回多少次
  releaseCompletionProgress(removed)
}

// ══════ 详细信息弹窗（项目汇总 + 逐日明细） ══════
const showDetail = ref(false)
const detailGroup = ref(null)
const detailQuery = ref('')
function detailNote(row) {
  return [row.content, row.note !== row.content && row.note].filter(Boolean).join(' · ')
}
const detailRows = computed(() => {
  const rows = detailGroup.value?.items || []
  const term = detailQuery.value.trim().toLowerCase()
  return term ? rows.filter(r => [doneDate(r), r.time, resultLabel(r), detailNote(r)]
    .join(' ').toLowerCase().includes(term)) : rows
})
function openDetailDialog(g) {
  detailQuery.value = ''
  detailGroup.value = g
  showDetail.value = true
}
// 收入统计抽屉（明细从统计条右端的「收入统计」进入）
const incomeOpen = ref(false)

// ══════ 键盘 ══════
function onKeydown(e) {
  if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
  // 两个抽屉都可能开着：先关信息量更小的那个
  if (incomeOpen.value) { incomeOpen.value = false; return }
  showDetail.value = false
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<style scoped>
/* 有未收款时用暖色提醒 */
.summary-chip.chip-warn { color: #d9534f; font-weight: 700; }
.fee-dim { opacity: 0.35; }
/* ── 统计条：与「代肝代办」一致，一行不换行；「收入统计」入口贴右侧 ── */
.wd-summary { flex-wrap: nowrap; overflow-x: auto; align-items: center; }
.wd-income-open {
  margin-left: auto;
  font-family: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.wd-income-open:hover { color: var(--btn-hover-text, #fff); background: var(--btn-hover-bg, var(--accent)); }

/* ── 收入统计抽屉 ── */
.wd-income-tip { margin: 0 0 10px; font-size: 12px; line-height: 1.7; opacity: 0.65; }
.wd-income-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.wd-income-card { border: 1px solid var(--drawer-rule); padding: 12px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.wd-income-card.warn { border-color: #d9534f; }
.wd-income-k { font-size: 11px; font-family: var(--font-mono); letter-spacing: 1px; opacity: 0.6; }
.wd-income-v { font-size: clamp(16px, 3.6cqw, 22px); font-weight: 800; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.wd-income-s { font-size: 12px; font-family: var(--font-mono); opacity: .75; }
.wd-income-table { display: flex; flex-direction: column; gap: 2px; }
.wd-income-row {
  display: grid; grid-template-columns: 76px 46px 92px minmax(0, 1fr);
  align-items: center; gap: 8px; font-size: 13px; padding: 6px 0;
}
.wd-income-row.head { font-size: 12px; font-family: var(--font-mono); letter-spacing: 1px; opacity: .78; }
.wd-income-row.total { border-top: 1px solid var(--border-color); margin-top: 4px; padding-top: 6px; font-weight: 700; }
.wd-income-ratio { display: flex; align-items: center; gap: 6px; min-width: 0; }
.wd-income-ratio em { font-style: normal; font-family: var(--font-mono); font-size: 10px; opacity: 0.5; min-width: 30px; text-align: right; }
.wd-income-bar { display: block; flex: 1; min-width: 0; height: 6px; background: var(--bg-secondary); border: 1px solid var(--rule-soft, var(--border-color)); }
.wd-income-bar b { display: block; height: 100%; background: var(--accent); }
.wd-income-games { display: flex; flex-direction: column; gap: 4px; }
.wd-income-game { display: grid; grid-template-columns: 108px minmax(0, 1fr) 88px 48px; align-items: center; gap: 8px; font-size: 12px; }
.wd-income-game-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wd-income-game-count { font-family: var(--font-mono); font-size: 10px; opacity: 0.5; text-align: right; }
.wd-income-recent { display: flex; flex-direction: column; gap: 2px; }
.wd-income-recent-row {
  display: grid; grid-template-columns: 92px minmax(0, 1fr) minmax(0, 1fr) minmax(80px, auto);
  gap: 8px; font-size: 13px; padding: 7px 0;
  border-bottom: 1px dashed var(--rule-soft, var(--border-color));
}
.wd-income-recent-name, .wd-income-recent-svc { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wd-income-recent-svc { opacity: 0.55; }
.wd-income-recent-row > .mono:last-child { text-align: right; font-variant-numeric: tabular-nums; }
.wd-income-empty { margin: 0; font-size: 12px; opacity: 0.5; }
.diary-list { --record-columns: minmax(270px, 2.2fr) 1fr 1fr 1.45fr minmax(90px,.7fr) 84px; }
.diary-list .song-artist { white-space: normal; line-height: 1.25; }
/* 详情弹窗里的「逐日执行明细」：一行一天，等宽数字，超高就内部滚动 */
.wd-detail-list { margin-top: 6px; }
.wd-detail-tools {
  display: flex; align-items: center; gap: 12px; font-size: 12px; font-variant-numeric: tabular-nums;
  position: sticky; top: -16px; z-index: 1; padding: 10px 0; background: var(--surface-raised);
}
.wd-detail-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 8px 2px;
  border-bottom: 1px solid var(--rule-soft, var(--border-color));
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.6;
}
.wd-detail-row:last-child { border-bottom: 0; }
.wd-detail-date { flex: 0 0 140px; font-variant-numeric: tabular-nums; opacity: .85; }
.wd-detail-result { flex: 0 0 52px; font-weight: 800; }
.wd-detail-note { flex: 1; min-width: 0; overflow-wrap: anywhere; opacity: .75; }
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
</style>
