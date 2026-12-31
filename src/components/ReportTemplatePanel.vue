<template>
  <div class="modal-mask" @click.self="emit('close')" @keydown.esc.stop="!$event.isComposing && emit('close')">
    <div class="edit-popup rp-tpl-popup" role="dialog" aria-modal="true" aria-label="日报模板">
      <header class="tpl-heading">
        <h4>日报模板</h4>
        <span class="tpl-game" :title="gameLabel">{{ gameLabel || '当前游戏' }}</span>
        <span class="tpl-caption">同一游戏共用，自动保存</span>
      </header>

      <nav class="tpl-nav" aria-label="模板设置">
        <button :aria-pressed="!editingText" @click="editingText = false">卡片与布局</button>
        <button :aria-pressed="editingText" @click="editingText = true">汇报人与文案</button>
      </nav>

      <div v-show="!editingText" class="tpl-actions">
        <span class="tpl-count">已显示 {{ shownCount }} / {{ layout.length }} 张</span>
        <button class="tpl-btn" :disabled="!expandable.length" @click="toggleAll">{{ allFolded ? '全部展开' : '全部收起' }}</button>
        <button class="tpl-btn primary" @click="addCard">＋ 添加卡片</button>
      </div>
      <p v-show="!editingText" class="tpl-help">拖动左侧点阵或点击 ↑ ↓ 排序。条目在卡片内移动，隐藏后保留内容。</p>
      <div v-show="!editingText" ref="layoutBody" class="rp-tpl-body">
        <ReportOrderList :items="layout" cards @move="(from, to) => draft.layout = moveReportItem(layout, from, to)">
          <template #default="{ item: card, index }">
            <input
              class="rp-tpl-inp rp-tpl-card-title" :aria-label="`第 ${index + 1} 张卡片标题`"
              :value="card.kind === 'custom' ? card.title : textOf(card.titleKey, builtinName(card))"
              placeholder="卡片标题"
              @input="card.kind === 'custom' ? card.title = $event.target.value : setText(card.titleKey, $event.target.value)"
            />
            <button
              v-if="hasRows(card)" class="tpl-btn fold" :aria-expanded="!folded.has(card.id)"
              :title="folded.has(card.id) ? '展开条目' : '收起条目'" @click="toggleCard(card.id)"
            >
              {{ rowsOf(card).length }} 项
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
            </button>
            <span v-else class="tpl-caption">画布填写</span>
            <button class="tpl-btn width-btn" :title="card.width === 'half' ? '相邻半宽卡片并排，点击改为整行' : '点击改为半宽'"
              @click="card.width = card.width === 'half' ? 'full' : 'half'">
              {{ card.width === 'half' ? '半宽' : '整行' }}
            </button>
            <button class="tpl-btn visibility" :aria-pressed="card.visible !== false" :title="card.visible === false ? '显示卡片' : '隐藏卡片'"
              @click="card.visible = card.visible === false">{{ card.visible === false ? '隐藏' : '显示' }}</button>
            <button v-if="card.kind === 'custom'" class="tpl-btn delete" title="删除自定义卡片" aria-label="删除自定义卡片"
              @click="draft.layout = removeCard(layout, card.id)">×</button>
            <span v-else class="delete-space"></span>
          </template>
          <template #body="{ item: card }">
            <div v-if="hasRows(card) && !folded.has(card.id)" class="rp-tpl-lines">
              <ReportOrderList :items="rowsOf(card)" @move="(from, to) => moveRow(card, from, to)" v-slot="{ item: line, index: li }">
                <input
                  class="rp-tpl-inp" :value="typeof line === 'string' ? line : line.label"
                  :aria-label="`第 ${li + 1} 项名称`" :placeholder="card.kind === 'resources' ? '资源名' : '条目名称'"
                  @input="setLine(card.id, li, 'label', $event.target.value)"
                />
                <template v-if="card.kind !== 'resources'">
                  <select class="tpl-btn row-type" :aria-label="`第 ${li + 1} 项类型`" :value="line.kind || 'check'"
                    @change="setLine(card.id, li, 'kind', $event.target.value)">
                    <option v-for="kind in ROW_KINDS" :key="kind" :value="kind">{{ ROW_KIND_LABEL[kind] }}</option>
                  </select>
                  <button class="tpl-btn visibility" :aria-pressed="line.visible !== false" :title="line.visible === false ? '显示条目' : '隐藏条目'"
                    @click="setLine(card.id, li, 'visible', line.visible === false)">{{ line.visible === false ? '隐藏' : '显示' }}</button>
                </template>
                <button class="tpl-btn delete" title="删除这一项" :aria-label="`删除第 ${li + 1} 项`" @click="rowsOf(card).splice(li, 1)">×</button>
              </ReportOrderList>
              <button class="rp-tpl-add" @click="addLine(card, $event)">＋ {{ addLabels[card.kind] }}</button>
            </div>
          </template>
        </ReportOrderList>
      </div>

      <div v-show="editingText" ref="copyBody" class="rp-tpl-body tpl-copy">
        <section class="rp-tpl-group">
          <label class="rp-tpl-field author">
            <span>汇报人</span>
            <input class="rp-tpl-inp" :value="draft.author ?? ''" placeholder="留空则用主署名" @input="draft.author = $event.target.value" />
          </label>
        </section>
        <section class="rp-tpl-group">
          <h5>可用变量</h5>
          <p class="tpl-help">先点击下方文案的插入位置，再选择变量。悬停可查看示例。</p>
          <div class="rp-var-chips">
            <button v-for="v in REPORT_VARIABLES" :key="v.key" class="tpl-btn" :title="`${v.label}　例：${v.sample}`"
              @mousedown.prevent @click="insertVar(v.key)">{{ '{' + v.key + '}' }}</button>
          </div>
        </section>
        <section class="rp-tpl-group" v-for="grp in visibleFields" :key="grp.group">
          <h5>{{ grp.group }}</h5>
          <div class="rp-tpl-grid2">
            <label class="rp-tpl-field" v-for="item in grp.items" :key="item.key" :class="{ wide: item.key === 'titleTpl' }">
              <span>{{ item.label }}</span>
              <input class="rp-tpl-inp" :value="textOf(item.key, item.def)"
                @input="setText(item.key, $event.target.value)" @focus="rememberInput" />
            </label>
          </div>
        </section>
      </div>

      <footer class="rp-tpl-actions">
        <button class="tpl-btn" @click="reset" title="恢复当前游戏的默认模板">恢复默认</button>
        <button class="tpl-btn primary" @click="emit('close')">关闭</button>
      </footer>
    </div>
  </div>
</template>

<script setup>
// 只改当前游戏的草稿，保存与各页签同步由 ReportPage 处理。
import { computed, nextTick, reactive, ref } from 'vue'
import ReportOrderList from './ReportOrderList.vue'
import {
  appendCustomCard, moveReportItem, newCardId, newCustomLine, removeCard,
  ROW_KINDS, ROW_KIND_LABEL,
} from '@/domain/report-layout.js'
import { DEFAULT_REPORT_TEXT, REPORT_VARIABLES } from '@/domain/report-template.js'

const props = defineProps({
  draft: { type: Object, required: true },
  fields: { type: Array, default: () => [] },
  gameLabel: { type: String, default: '' },
  gameId: { type: String, default: '' },
})
const emit = defineEmits(['close', 'reset'])

const editingText = ref(false)
const layoutBody = ref(null)
const copyBody = ref(null)
const layout = computed(() => props.draft.layout || [])
const shownCount = computed(() => layout.value.filter(c => c.visible !== false).length)
const folded = reactive(new Set())
const addLabels = { daily: '添加日常任务', weekly: '添加周常', resources: '添加资源', custom: '添加一行' }
const hasRows = card => Object.hasOwn(addLabels, card.kind)
const expandable = computed(() => layout.value.filter(hasRows))
const allFolded = computed(() => expandable.value.length > 0 && expandable.value.every(c => folded.has(c.id)))

function toggleCard(id) {
  if (folded.has(id)) folded.delete(id)
  else folded.add(id)
}
function toggleAll() {
  if (allFolded.value) folded.clear()
  else expandable.value.forEach(card => folded.add(card.id))
}
function reset() {
  folded.clear()
  emit('reset')
}
function builtinName(card) {
  return DEFAULT_REPORT_TEXT[card.titleKey] || card.kind
}
function focusNew(input) {
  if (!input) return
  input.focus({ preventScroll: true })
  input.select()
  input.scrollIntoView({ block: 'nearest' })
}
async function addCard() {
  props.draft.layout = appendCustomCard(layout.value)
  await nextTick()
  focusNew(layoutBody.value?.querySelector('.rp-tpl-card:last-child .rp-tpl-card-title'))
}

// 模板里保留空白条目，编辑、删除和拖放使用同一份数组下标。
function rowsOf(card) {
  return card.kind === 'custom' ? card.lines : props.draft[card.kind]
}
function moveRow(card, from, to) {
  const next = moveReportItem(rowsOf(card), from, to)
  if (card.kind === 'custom') card.lines = next
  else props.draft[card.kind] = next
}
async function addLine(card, event) {
  const container = event.currentTarget.parentElement
  const rows = rowsOf(card)
  if (card.kind === 'resources') rows.push('新资源')
  else if (card.kind === 'custom') rows.push(newCustomLine())
  else rows.push({ label: card.kind === 'daily' ? '新任务' : '新周常', kind: 'check' })
  await nextTick()
  focusNew(container.querySelector('.rp-tpl-row:last-child .rp-tpl-inp'))
}
function setLine(id, index, field, value) {
  const card = layout.value.find(c => c.id === id)
  if (!card) return
  const rows = rowsOf(card)
  if (card.kind === 'resources') {
    rows[index] = value
    return
  }
  if (typeof rows[index] === 'string') rows[index] = { label: rows[index], kind: 'check' }
  const line = rows[index]
  if (field === 'kind') {
    line.kind = ROW_KINDS.includes(value) ? value : 'check'
    if (line.kind === 'oneshot') line.lineId ??= newCardId()
    if (line.kind === 'countdown') {
      if (!Number.isFinite(Number(line.base))) line.base = null
      if (!line.baseDate) line.baseDate = new Date().toISOString().slice(0, 10)
    }
  } else line[field] = value
}

const visibleFields = computed(() => props.fields
  .filter(group => group.placement !== 'card')
  .map(group => ({
    ...group, items: group.items.filter(item => !item.games || !props.gameId || item.games.includes(props.gameId)),
  }))
  .filter(group => group.items.length > 0))
function textOf(key, fallback) {
  return props.draft.text?.[key] ?? fallback
}
function setText(key, value) {
  props.draft.text ??= {}
  props.draft.text[key] = value
}
let lastInput = null
function rememberInput(event) { lastInput = event.target }
function insertVar(key) {
  const input = lastInput || copyBody.value.querySelector('.rp-tpl-grid2 input')
  if (!input) return
  input.setRangeText('{' + key + '}', input.selectionStart, input.selectionEnd, 'end')
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.focus()
}
</script>

<style scoped>
.modal-mask .rp-tpl-popup {
  --tpl-edge: color-mix(in srgb, var(--text-primary) 22%, transparent);
  --tpl-subtle: color-mix(in srgb, var(--text-primary) 74%, transparent);
  --tpl-paper: var(--surface-raised, var(--bg-secondary));
  --tpl-tint: color-mix(in srgb, var(--accent) 8%, var(--tpl-paper));
  display: flex; flex-direction: column; overflow: hidden;
  padding: 18px 20px 14px; container-type: inline-size;
}
.tpl-heading, .tpl-nav, .tpl-actions, .rp-tpl-actions, .rp-var-chips {
  display: flex; align-items: center; gap: 8px;
}
.tpl-heading { padding-bottom: 16px; }
.tpl-heading h4 { margin: 0; font-size: 18px; white-space: nowrap; }
.tpl-game {
  font-size: 12px; font-weight: 650; color: var(--text-primary);
  border-left: 1px solid var(--tpl-edge); padding-left: 10px;
  min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
}
.tpl-caption, .tpl-help, .tpl-count { color: var(--tpl-subtle); font-size: 12px; }
.tpl-caption { white-space: nowrap; }
.tpl-heading .tpl-caption { margin-left: auto; }
.tpl-nav { border-bottom: 1px solid var(--tpl-edge); gap: 22px; }
.tpl-nav button {
  padding: 4px 2px 9px; color: var(--tpl-subtle); font: inherit; font-size: 13px;
  background: transparent; border: 0; border-bottom: 3px solid transparent; cursor: pointer;
}
.tpl-nav button[aria-pressed=true] { color: var(--text-primary); border-color: var(--accent); font-weight: 750; }
.tpl-actions { padding: 12px 0 6px; }
.tpl-count { margin-right: auto; font-variant-numeric: tabular-nums; }
.tpl-help { margin: 0 0 10px; line-height: 1.5; }
.rp-tpl-body {
  flex: 1; min-height: 0; overflow: auto; padding-right: 8px; margin-right: -6px;
  scrollbar-width: thin; scroll-padding-block: 8px;
}
.tpl-btn, .rp-tpl-add {
  font: inherit; font-size: 12px; font-weight: 600; height: 30px;
  padding: 0 10px; border: 1px solid var(--tpl-edge); background: var(--tpl-paper);
  cursor: pointer; color: var(--text-primary); white-space: nowrap;
}
.tpl-btn.primary, .visibility[aria-pressed=true] {
  background: var(--accent); border-color: var(--accent); color: var(--accent-ink, #fff);
}
.tpl-btn:enabled:hover, .rp-tpl-add:hover {
  background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg);
}
.rp-tpl-inp {
  flex: 1; min-width: 0; width: 100%; height: 30px; padding: 0 8px;
  border: 1px solid var(--tpl-edge); color: var(--text-primary); background: var(--tpl-paper);
  font: inherit; font-size: 13px;
}
.rp-tpl-inp:focus, button:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.rp-tpl-card-title { font-size: 14px; font-weight: 700; }
.fold { display: flex; align-items: center; gap: 3px; border-color: transparent; background: none; padding: 0 4px; }
.fold[aria-expanded=true] svg { transform: rotate(180deg); }
.rp-tpl-lines { padding: 4px 8px 6px 20px; border-top: 1px solid var(--tpl-edge); }
.width-btn, .row-type, .visibility { flex: 0 0 52px; padding: 0 4px; }
.row-type { flex-basis: 62px; background: var(--tpl-tint); }
.row-type option { color: var(--text-primary); background: var(--tpl-paper); }
.delete, .delete-space { flex: 0 0 26px; }
.delete { border: none; padding: 0; font: 18px/1 var(--font-mono); color: var(--tpl-subtle); background: transparent; }
.delete:enabled:hover { color: white; background: #b52c35; }
.rp-tpl-add { margin-top: 4px; border-style: dashed; background: transparent; height: 27px; }
.rp-tpl-actions { justify-content: space-between; padding-top: 12px; margin-top: 8px; border-top: 1px solid var(--tpl-edge); }
.rp-tpl-actions .primary { min-width: 82px; }
.rp-tpl-group { margin-top: 18px; }
.rp-tpl-group h5 { font-size: 14px; margin: 0 0 9px; }
.rp-var-chips { gap: 5px; flex-wrap: wrap; }
.rp-var-chips button { font-family: var(--font-mono); padding: 0 8px; height: 26px; }
.rp-tpl-grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 16px; }
.rp-tpl-field { display: grid; grid-template-columns: 90px minmax(0, 1fr); align-items: center; gap: 6px; font-size: 12px; }
.rp-tpl-field.wide { grid-column: 1 / -1; }
@container (max-width: 510px) {
  .rp-tpl-grid2 { grid-template-columns: minmax(0, 1fr); }
  .rp-tpl-lines { padding-left: 8px; }
  .width-btn, .visibility { flex-basis: 44px; }
}
</style>
