<template>
  <div class="rp-order-list" @dragend="clearDrag">
    <div
      v-for="(item, i) in items" :key="item.id ?? item.lineId ?? i"
      :class="[cards ? 'rp-tpl-card' : 'rp-tpl-row', {
        'drop-above': target === i && source > i,
        'drop-below': target === i && source < i,
      }]"
      @dragover="hover($event, i)"
      @dragleave="leave($event, i)"
      @drop="drop($event, i)"
    >
      <div :class="cards ? 'rp-tpl-card-head' : 'rp-tpl-line'">
        <div class="order-tools">
          <span
            class="grip" :draggable="items.length > 1" aria-hidden="true"
            :title="cards ? '拖动卡片排序' : '在卡片内拖动排序'"
            @dragstart="start($event, i)"
          ></span>
          <button
            v-for="step in [-1, 1]" :key="step" type="button"
            :disabled="i + step < 0 || i + step >= items.length"
            :title="(step < 0 ? '上移' : '下移') + (cards ? '卡片' : '此行')"
            :aria-label="(step < 0 ? '上移' : '下移') + '第 ' + (i + 1) + (cards ? ' 张卡片' : ' 行')"
            @click="move($event, i, i + step)"
          >{{ step < 0 ? '↑' : '↓' }}</button>
        </div>
        <slot :item="item" :index="i" />
      </div>
      <slot name="body" :item="item" />
    </div>
  </div>
</template>

<script setup>
import { nextTick, ref } from 'vue'

defineProps({ items: { type: Array, required: true }, cards: Boolean })
const emit = defineEmits(['move'])
// 每个列表只接受自身手柄发起的拖动。移动整卡时，卡内行上的事件继续冒泡。
const source = ref(null)
const target = ref(null)
function start(event, index) {
  source.value = index
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('application/x-report-order', String(index))
  event.dataTransfer.setDragImage(event.currentTarget.parentElement.parentElement, 10, 15)
}
function hover(event, index) {
  if (source.value === null) return
  event.preventDefault()
  event.stopPropagation()
  event.dataTransfer.dropEffect = 'move'
  target.value = index
}
function leave(event, index) {
  if (target.value === index && !event.currentTarget.contains(event.relatedTarget)) target.value = null
}
function clearDrag() {
  source.value = target.value = null
}
function drop(event, index) {
  if (source.value === null) return
  event.preventDefault()
  event.stopPropagation()
  const from = source.value
  clearDrag()
  if (from !== index) emit('move', from, index)
}
async function move(event, from, to) {
  const list = event.currentTarget.closest('.rp-order-list')
  emit('move', from, to)
  await nextTick()
  const bar = list.children[to]?.firstElementChild
  if (!bar) return
  const buttons = bar.querySelectorAll('.order-tools button')
  const next = buttons[from > to ? 0 : 1]
  const button = next.disabled ? buttons[from > to ? 1 : 0] : next
  button.focus({ preventScroll: true })
  bar.scrollIntoView({ block: 'nearest' })
}
</script>

<style scoped>
.rp-tpl-card, .rp-tpl-row { position: relative; }
.rp-tpl-card {
  border: 1px solid var(--tpl-edge);
  background: var(--tpl-paper);
  margin-bottom: 8px;
}
.rp-tpl-card-head, .rp-tpl-line { display: flex; align-items: center; gap: 6px; }
.rp-tpl-card-head { padding: 7px 8px; background: var(--tpl-tint); }
.rp-tpl-line { padding: 2px 0; }
.order-tools { display: flex; align-items: center; gap: 2px; flex-shrink: 0; }
.grip {
  width: 18px; height: 26px; cursor: grab; color: var(--tpl-subtle);
  background: radial-gradient(circle, currentColor 1.2px, transparent 1.4px) center / 6px 6px;
  background-clip: content-box; padding: 4px 3px; box-sizing: border-box; user-select: none;
}
.grip:active { cursor: grabbing; }
.grip[draggable="false"] { opacity: .25; cursor: default; }
.order-tools button {
  width: 25px; height: 26px; padding: 0; cursor: pointer;
  border: 1px solid var(--tpl-edge); background: var(--tpl-paper);
  color: var(--text-primary); font: bold 14px/1 var(--font-mono);
}
.order-tools button:disabled { opacity: .28; cursor: default; }
.order-tools button:enabled:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.order-tools button:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.drop-above::before, .drop-below::after {
  content: ''; position: absolute; left: 0; right: 0; height: 3px;
  background: var(--accent); pointer-events: none; z-index: 1;
}
.drop-above::before { top: -2px; }
.drop-below::after { bottom: -2px; }
</style>
