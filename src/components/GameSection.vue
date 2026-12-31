<template>
  <!-- 游戏与服务项目：已并入「数据管理」，不再有独立页面与导航入口。
       游戏不需要图标 —— 不提供图标选择、展示或占位。 -->
  <div class="gm-root">
    <div class="local-toolbar">
      <button class="rc-global-btn" @click="addNew">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
        <span>新增游戏</span>
      </button>
      <div class="gm-legend">
        <span class="legend-item"><span class="legend-dot" style="background:#00B0FF"></span>启用</span>
        <span class="legend-item"><span class="legend-dot" style="background:#9E9E9E"></span>停用 / 归档</span>
      </div>
      <div class="toolbar-spacer"></div>
      <span class="summary-chip">游戏 <strong>{{ stats.total }}</strong></span>
      <span class="summary-chip">启用 <strong>{{ stats.enabled }}</strong></span>
      <span class="summary-chip">服务项目 <strong>{{ stats.services }}</strong></span>
      <span class="summary-chip">归档 <strong>{{ stats.archived }}</strong></span>
    </div>

    <div class="gm-body">
      <!-- 游戏列表 -->
      <div class="gm-col-list">
        <div class="gm-col-head">游戏目录</div>
        <input class="gm-search" type="search" aria-label="查找游戏" placeholder="搜索游戏名称或简称" v-model="gameQuery"
          @keydown.enter="pickFirstGame" @keydown.esc="!$event.isComposing && (gameQuery = '')" />
        <TransitionGroup ref="gameList" name="mv-list" tag="div" class="gm-list-body">
          <div
            v-for="g in visibleGames"
            :key="g.id"
            class="gm-item"
            :class="{ active: g.id === currentId, off: !g.enabled || g.archived }"
            tabindex="0" @keydown.enter.self="currentId = g.id" @click="currentId = g.id"
          >
          <span class="gm-bar" :style="{ background: g.enabled && !g.archived ? '#00B0FF' : '#9E9E9E' }"></span>
          <div class="gm-item-main">
            <span class="gm-name">{{ g.name }}</span>
            <span class="gm-sub">{{ g.short || '—' }} · {{ (g.services || []).length }} 项服务</span>
          </div>
          <span class="gm-item-tags">
            <span v-if="g.archived" class="gm-tag">归档</span>
            <span v-else-if="!g.enabled" class="gm-tag">停用</span>
          </span>
          <span class="gm-item-actions">
            <button class="gm-btn" @click.stop="moveGame(g.id, -1)" :disabled="indexOf(g.id) === 0" title="上移">↑</button>
            <button class="gm-btn" @click.stop="moveGame(g.id, 1)" :disabled="indexOf(g.id) === games.length - 1" title="下移">↓</button>
          </span>
          </div>
          <div v-if="games.length && !visibleGames.length" class="gm-hint" key="gm-no-match">没有匹配的游戏</div>
          <div class="empty" v-if="!games.length" key="g-empty">
            <p>还没有游戏，点击「新增游戏」开始</p>
          </div>
        </TransitionGroup>
      </div>

      <!-- 游戏设置 + 服务项目 -->
      <div class="gm-col-detail" v-if="current">
        <div class="gm-detail-head">
          <span class="gm-detail-title">游戏设置</span>
          <span class="gm-detail-id">游戏 ID · {{ current.id }}</span>
        </div>

        <div class="gm-fields">
          <label class="gm-field">
            <span>游戏名称</span>
            <input ref="nameInput" v-model="current.name" @change="saveGame({ name: current.name })" />
          </label>
          <label class="gm-field">
            <span>价格表简称</span>
            <input v-model="current.short" placeholder="如 EF / AK" title="价格表与店铺信息以它为 key；改了以后旧数据会自动搬到新 key 上" @change="saveGame({ short: current.short })" />
          </label>
          <p class="gm-save-note">修改后移开焦点即保存。更改简称会同步迁移价格表和店铺信息。</p>
          <div class="gm-field gm-field-btns">
            <button class="gm-act" :class="{ active: current.enabled && !current.archived }" @click="toggleGame(current.id)">
              {{ current.enabled && !current.archived ? '已启用' : '已停用' }}
            </button>
            <button class="gm-act" v-if="!current.archived" @click="archiveCurrent">归档</button>
            <button class="gm-act" v-else @click="restoreGame(current.id)">取消归档</button>
            <button class="gm-act danger" @click="askRemoveGame(current)">{{ removeLabel }}</button>
          </div>
        </div>

        <div class="gm-detail-head"><span class="gm-detail-title">相关设置</span></div>
        <p class="gm-hint"><strong>服务项目</strong>在「每日汇报」中调整名称、默认价格、单位和备注。历史记录保留原名称。</p>
        <p class="gm-hint"><strong>日报模板</strong>在「每日汇报 → 模板」中选择游戏，编辑任务、资源、卡片布局和汇报人。</p>
      </div>

      <div class="gm-col-detail gm-col-empty" v-else>
        <p>从左侧选择一个游戏</p>
      </div>
    </div>

    <!-- 删除确认 -->
    <div class="modal-mask" v-if="removeTarget" @click.self="removeTarget = null" @keydown.esc="removeTarget = null">
      <div class="edit-popup">
        <h4>删除游戏「{{ removeTarget.name }}」</h4>
        <div class="drawer-content">
          <p class="detail-section" v-if="removeUsage.hasRotation">该游戏已有角色或排轴，归档可以保留这些数据。也可以先在技能排轴中移除相关内容。</p>
          <p class="detail-section" v-else-if="removeUsage.count">
            该游戏已被 {{ removeUsage.count }} 个项目引用，无法删除。可以改为「归档」，历史数据会完整保留。
          </p>
          <p class="detail-section" v-else>该游戏没有任何项目引用，可以安全删除。</p>
        </div>
        <div class="edit-actions">
          <button class="save-btn" v-if="removeUsage.count || removeUsage.hasRotation" @click="archiveTarget">改为归档</button>
          <button class="save-btn danger" v-else @click="confirmRemove">确认删除</button>
          <button ref="cancelRemove" class="cancel-btn" @click="removeTarget = null">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { gamesRepo } from '@/data/repos.js'
import { renamePriceKey } from '@/composables/usePrices.js'
import { renameShopKey } from '@/data/shop-info.js'
import {
  addGame, updateGame, removeGame, archiveGame, restoreGame, toggleGame, moveGame,
  addService, updateService, removeService, moveService, gameStats, gameUsage,
} from '@/services/gameService.js'

const games = gamesRepo.state
const nameInput = ref(null)
const gameQuery = ref('')
const visibleGames = computed(() => {
  const match = gameQuery.value.trim().toLowerCase()
  return games.value.filter(g => [g.name, g.short, g.id].some(v => String(v || '').toLowerCase().includes(match)))
})
const stats = computed(() => gameStats())
const currentId = ref('')
const gameList = ref(null)
function pickFirstGame(event) {
  if (event.isComposing || !visibleGames.value.length) return
  event.preventDefault()
  currentId.value = visibleGames.value[0].id
  nextTick(() => nameInput.value?.focus())
}
watch([currentId, gameQuery], () => {
  if (!gameQuery.value.trim() || visibleGames.value[0]?.id === currentId.value) {
    gameList.value?.$el?.querySelector('.gm-item.active:not(.mv-list-leave-active)')?.scrollIntoView({ block: 'nearest' })
  }
}, { flush: 'post' })
const current = computed(() => games.value.find(g => g.id === currentId.value) || null)

// 数据补齐统一在 src/main.js 的 hydrateAll() 里做；这里只跟着数据变化选中第一项
watch(games, (list) => {
  if (!currentId.value || !list.some(g => g.id === currentId.value)) currentId.value = list[0]?.id || ''
}, { immediate: true })

function indexOf(id) { return games.value.findIndex(g => g.id === id) }
function addNew() {
  gameQuery.value = ''
  const g = addGame({ name: '新游戏' })
  currentId.value = g.id
  nextTick(() => { nameInput.value?.focus(); nameInput.value?.select() })
}
// 记住当前游戏上一次的 key 名：v-model 会先改掉 current.short，
// 所以「旧值」只能来自快照，不能从 current 里读（否则 before === after，永远不搬迁）。
const keySnapshot = ref('')
watch(() => (current.value ? current.value.id : ''), (id) => {
  keySnapshot.value = id ? (String(current.value.short || '').trim() || id) : ''
}, { immediate: true })

// 保存游戏；如果改的是 key 名（简称），把价格表与店铺信息一起搬到新 key，
// 否则这里改完 key 名，价格页会变成一张空表。
function saveGame(patch) {
  if (!current.value) return
  const id = current.value.id
  const before = keySnapshot.value
  const after = String(current.value.short || '').trim() || id
  updateGame(id, patch)
  if (before && after && before !== after) {
    try { renamePriceKey(before, after) } catch { /* ignore */ }
    try { renameShopKey(before, after) } catch { /* ignore */ }
  }
  keySnapshot.value = after
}
function archiveCurrent() { if (current.value) archiveGame(current.value.id) }

// 删除：有引用则只能归档（二次确认在弹窗内完成）
const removeTarget = ref(null)
const cancelRemove = ref(null)
watch(removeTarget, game => { if (game) cancelRemove.value?.focus() }, { flush: 'post' })
const removeUsage = ref({ count: 0 })
const removeLabel = '删除'
function askRemoveGame(game) {
  removeTarget.value = game
  removeUsage.value = gameUsage(game.id, game.name)
}
function confirmRemove() {
  if (!removeTarget.value) return
  const r = removeGame(removeTarget.value.id)
  if (r.ok) {
    removeTarget.value = null
    if (!games.value.some(g => g.id === currentId.value)) currentId.value = games.value[0]?.id || ''
  }
}
function archiveTarget() {
  if (!removeTarget.value) return
  archiveGame(removeTarget.value.id)
  removeTarget.value = null
}

function saveService(svc, patch) { if (current.value) updateService(current.value.id, svc.id, patch) }

// ══════════ 日报模板（任务项 / 资源项 / 卡片布局 / 汇报人）══════════
// 全部挪到「每日汇报 → 模板」面板，按游戏各存一份草稿（tr-report-draft）；
// 本页不再提供入口，避免两处编辑同一份数据。
</script>

<style scoped>
.gm-root { flex: 1; display: flex; flex-direction: column; min-height: 0; }
.gm-root .local-toolbar { flex-wrap: wrap; }
.gm-root .local-toolbar .summary-chip { border-color: var(--border-color); color: var(--text-primary); }
.gm-root .local-toolbar .summary-chip strong { color: inherit; }
.gm-legend { display: flex; align-items: center; gap: 12px; font-size: 11px; font-family: var(--font-mono); opacity: 0.7; }
.gm-body { display: flex; min-height: 0; flex: 1; gap: 16px; padding: 16px var(--page-gutter); overflow: auto; align-items: flex-start; }
.gm-col-list {
  width: clamp(220px,25%,330px); flex-shrink: 0; max-height: 100%; display: flex; flex-direction: column;
  border: 2px solid var(--border-color); background: var(--bg-primary);
}
.gm-col-head {
  padding: 8px 12px; font-size: 11px; font-family: var(--font-mono); letter-spacing: 2px;
  background: var(--bg-secondary); border-bottom: 2px solid var(--border-color); opacity: 0.75;
}
.gm-item {
  position: relative; display: flex; align-items: center; gap: 8px;
  padding: 8px 8px 8px 16px; cursor: pointer;
  border-bottom: 1px solid var(--border-color);
  transition: background var(--motion-duration-normal) var(--motion-easing-ease);
}
.gm-item:hover { background: var(--bg-secondary); }
.gm-item.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.gm-item.off { opacity: 0.55; }
.gm-bar { position: absolute; left: 0; top: 0; bottom: 0; width: 6px; }
.gm-item-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.gm-name { font-size: 13px; font-weight: 700; overflow-wrap: anywhere; }
.gm-sub { font-size: 11px; font-family: var(--font-mono); opacity: .75; overflow-wrap: anywhere; }
.gm-tag {
  font-size: 10px; font-family: var(--font-mono); padding: 1px 5px;
  border: 1px solid currentColor; opacity: 0.7;
}
.gm-item-actions { display: flex; flex-direction: column; gap: 1px; }

.gm-btn {
  font-size: 12px; line-height: 1.3; min-width: 24px; min-height: 22px; padding: 0 5px;
  border: 1px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); cursor: pointer; font-family: var(--font-mono);
}
.gm-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.gm-btn:disabled { opacity: 0.15; cursor: default; }
.gm-btn:disabled:hover { background: var(--bg-secondary); color: var(--text-primary); }

.gm-col-detail {
  flex: 1; min-width: 0;
  border: 2px solid var(--border-color); background: var(--bg-primary);
  padding: 12px;
}
.gm-col-empty { padding: 40px 12px; text-align: center; opacity: 0.5; font-size: 13px; }
.gm-detail-head {
  display: flex; align-items: center; justify-content: space-between;
  gap: 8px; padding: 4px 0; margin-bottom: 8px;
  border-bottom: 1px solid var(--border-color);
}
.gm-detail-title { font-size: 14px; font-weight: 800; letter-spacing: 1px; overflow-wrap: anywhere; }
.gm-detail-id { font-size: 10px; font-family: var(--font-mono); opacity: 0.5; }
.gm-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; margin-bottom: 14px; }
.gm-field { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.gm-field > span { width: 76px; opacity: .9; font-size: 13px; flex-shrink: 0; }
.gm-field input {
  flex: 1; min-width: 0; height: 28px; padding: 0 8px;
  border: 2px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-family: inherit; font-size: 12px;
}
.gm-field input:focus { outline: none; border-color: var(--btn-hover-bg); }
.gm-field-btns { grid-column: 1 / -1; gap: 6px; }
.gm-act {
  height: 28px; padding: 0 12px; border: 2px solid var(--border-color);
  background: var(--bg-secondary); color: var(--text-primary);
  font-family: inherit; font-size: 12px; cursor: pointer;
  transition: background var(--motion-duration-normal) var(--motion-easing-ease);
}
.gm-act:hover, .gm-act.active { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.gm-act.danger:hover { background: #d00; border-color: #d00; color: #fff; }
.gm-add {
  height: 24px; padding: 0 10px; border: 1px dashed var(--border-color);
  background: var(--bg-secondary); color: var(--text-primary);
  font-family: var(--font-mono); font-size: 11px; cursor: pointer;
}
.gm-add:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }

.gm-svc-head, .gm-svc { display: flex; align-items: center; gap: 6px; padding: 3px 0; }
.gm-list-body, .gm-svc-list { position: relative; }
.gm-svc-head { border-bottom: 1px solid var(--border-color); padding-bottom: 4px; margin-bottom: 4px; }
.gm-svc-head span { font-size: 10px; font-family: var(--font-mono); opacity: 0.45; }
.gm-svc-sort { width: 44px; display: flex; gap: 1px; flex-shrink: 0; }
.w-name { width: 170px; flex-shrink: 0; }
.w-price { width: 76px; flex-shrink: 0; }
.w-unit { width: 56px; flex-shrink: 0; }
.w-note { flex: 1; min-width: 60px; }
.w-en { width: 34px; flex-shrink: 0; display: flex; justify-content: center; }
.gm-inp {
  height: 26px; padding: 0 6px; border: 2px solid var(--border-color);
  background: var(--bg-primary); color: var(--text-primary);
  font-family: inherit; font-size: 12px;
}
.gm-inp:focus { outline: none; border-color: var(--btn-hover-bg); }
.gm-en { width: 34px; display: flex; justify-content: center; }
.gm-del {
  width: 30px; height: 26px; border: 2px solid var(--border-color);
  background: var(--bg-secondary); color: var(--text-primary);
  font-family: var(--font-mono); font-size: 13px; cursor: pointer; flex-shrink: 0;
}
.gm-del:hover { background: #d00; border-color: #d00; color: #fff; }
.gm-hint { font-size: 13px; line-height: 1.7; margin: 12px; }
.gm-hint strong { margin-right: 14px; }
.gm-list-body { overflow: auto; scrollbar-width: thin; }
.gm-search { margin: 10px; padding: 6px 8px; min-width: 0; border: 1px solid var(--border-color); background: var(--bg-secondary); color: inherit; }
.gm-field input { height: 34px; font-size: 13px; }
.gm-field-btns { margin: 8px 0 10px; gap: 10px; }
.gm-field-btns .danger { margin-left: auto; }
.gm-save-note { grid-column: 1 / -1; font-size: 12px; opacity: .8; margin: 0; }
.gm-detail-head { margin-bottom: 16px; padding: 6px 0 10px; }
.gm-detail-id { font-size: 12px; opacity: .75; }
@media (max-width: 1020px) { .gm-fields { grid-template-columns: minmax(0,1fr); } }

/* 日报预设 */
/* （日报模板区块已移到日报页「模板」面板，相关样式随之移除） */
</style>
