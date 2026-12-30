<template>
  <div ref="scroller" class="board" aria-label="技能时间轴" :style="{ '--step': unit + 'px' }" @wheel="scrollBoard">
    <div v-if="drag" class="drag-layer" :style="{ '--x': drag.x+'px', '--y': drag.y+'px' }">
      <output>开始 {{ drag.at }}s · 时长 {{ drag.duration }}s</output>
    </div>
    <div class="sheet" :style="{ width: label + seconds * unit + 'px' }">
      <div class="ruler line">
        <div class="lane-title">角色轨道 <span>秒</span></div>
        <div class="scale" @pointerdown="scrub" @pointermove="moveHead" @lostpointercapture="scrubbing=false">
          <span v-for="n in ticks" :key="n" :style="{ left: n*unit+'px' }">{{ n }}s</span>
        </div>
      </div>
      <div v-for="{actor, items} in lanes" :key="actor.id" class="line" :style="{ '--role': actor.color }">
        <button class="lane-title" :title="'编辑角色 · '+actor.name" @click="emit('actor',actor)">
          <i></i><b>{{ actor.name }}</b><span>{{ items.length }}</span>
        </button>
        <div class="lane" :class="{ target: over === actor.id }"
          @click.self="position($event)" @dragover="dragOver($event,actor)"
          @dragleave.self="over=''" @drop.prevent="drop($event,actor)">
          <button v-for="row in items" :key="row.id" class="block"
            :class="{ selected: selectedId === row.id, current: playing && (byKey ? time===row.at : time >= row.at && time < row.end) }"
            :style="geometry(row)" :title="hint(row)" :aria-label="hint(row)"
            @click="emit('select',row.id)" @focus="emit('select',row.id)"
            @pointerdown="begin($event,row)">
            <div class="block-face">
              <div class="who" :class="{ repeated:row.presses>1 }">
                <b v-if="!row.key || row.duration*unit>=(row.presses>1?85:55)">{{ row.actor }}</b>
                <kbd v-if="row.key">{{ keyLabel(row.key,row.presses) }}</kbd>
              </div>
              <span>{{ row.skill }}</span>
            </div>
            <i class="resize" title="拖动调整时长"></i>
          </button>
        </div>
      </div>
      <div class="playhead" :style="{ left: label + time * unit + 'px' }"></div>
    </div>
  </div>
</template>

<script setup>
import { computed, onUnmounted, ref, watch } from 'vue'
import { tick } from '@/domain/rotation.js'
import { keyLabel } from '../../../electron/rotation-input.mjs'
const props = defineProps({
  actors: Array, rows: Array, time: Number, total: Number, playing: Boolean, byKey:Boolean,
  unit: Number, selectedId: String, draggingSkill: Object,
})
const emit = defineEmits(['select','change','seek','drop','actor','pause'])
const scroller = ref(null)
const label = 122
const seconds = computed(() => Math.max(20, Math.ceil(props.total) + 5))
const ticks = computed(() => {
  const gap = props.unit < 32 ? 5 : props.unit < 55 ? 2 : 1
  return Array.from({ length: Math.ceil(seconds.value / gap) }, (_, i) => i * gap)
})
const lanes = computed(() => {
  const groups = new Map(props.actors.map(a => [a.id, []]))
  for (const row of props.rows) groups.get(row.actorId)?.push(row)
  return props.actors.map(actor => ({ actor, items: groups.get(actor.id) }))
})
const drag = ref(null)
const scrubbing = ref(false)
const over = ref('')
function scrollBoard(event) {
  if (event.ctrlKey || event.metaKey) return
  const el = event.currentTarget
  const dx = event.deltaX || (event.shiftKey ? event.deltaY : 0)
  if (!dx || el.scrollWidth <= el.clientWidth) return
  event.preventDefault()
  const unit = event.deltaMode === 1 ? 16 : 1
  const byPage = event.deltaMode === 2
  el.scrollLeft -= dx * (byPage ? el.clientWidth : unit)
  // 触控板斜向滚动时只反转水平分量。
  if (event.deltaX && event.deltaY && !event.shiftKey) {
    el.scrollTop += event.deltaY * (byPage ? el.clientHeight : unit)
  }
}
function hint(row) {
  return [row.actor, row.skill, keyLabel(row.key,row.presses), row.at+'–'+row.end+' 秒', row.note].filter(Boolean).join(' · ')
}
function geometry(row) {
  const step = drag.value?.id === row.id ? drag.value : row
  return { left: step.at*props.unit + 'px', width: Math.max(2,step.duration*props.unit - 1) + 'px' }
}
function positionHint(event, box, card) {
  drag.value.x = event.clientX - box.left
  drag.value.y = Math.min(scroller.value.clientHeight, card.getBoundingClientRect().top - box.top)
}
let listeners
function cancelDrag() {
  listeners?.abort()
  drag.value = null
}
onUnmounted(cancelDrag)
function begin(event, row) {
  if (event.button !== 0 || drag.value) return
  emit('pause')
  emit('select', row.id)
  const card = event.currentTarget
  const id = event.pointerId
  card.setPointerCapture(id)
  drag.value = { id:row.id, at:row.at, duration:row.duration, resize:event.target.classList.contains('resize'),
    start:event.clientX, scroll:scroller.value.scrollLeft }
  positionHint(event, scroller.value.getBoundingClientRect(), card)
  // 指针离开窄拖柄后，事件也可能落到轨道空白处。只跟踪本次拖动，松手或失焦即清理。
  listeners = new AbortController()
  const options = { signal:listeners.signal, capture:true }
  window.addEventListener('pointermove', e => { if (e.pointerId===id) move(e,row,card) }, options)
  window.addEventListener('pointerup', e => { if (e.pointerId===id) end(row) }, options)
  window.addEventListener('pointercancel', e => { if (e.pointerId===id) cancelDrag() }, options)
  window.addEventListener('blur', cancelDrag, {signal:listeners.signal})
}
function move(event, row, card) {
  const state = drag.value
  if (state?.id !== row.id) return
  const box = scroller.value.getBoundingClientRect()
  positionHint(event, box, card)
  if (event.clientX > box.right - 16) scroller.value.scrollLeft += 10
  if (event.clientX < box.left + label + 10) scroller.value.scrollLeft -= 10
  const delta = (event.clientX - state.start + scroller.value.scrollLeft - state.scroll) / props.unit
  if (state.resize) state.duration = Math.max(.1,tick(row.duration + delta))
  else state.at = Math.max(0,tick(row.at + delta))
}
function end(row) {
  const state = drag.value
  cancelDrag()
  if (state?.id === row.id && (state.at !== row.at || state.duration !== row.duration)) {
    emit('change', { ...row, at:state.at, duration:state.duration })
  }
}
function at(event) {
  return Math.max(0,tick((event.clientX-event.currentTarget.getBoundingClientRect().left)/props.unit))
}
function position(event) { emit('seek', at(event)) }
function scrub(event) {
  if (event.button !== 0) return
  scrubbing.value = true
  event.currentTarget.setPointerCapture(event.pointerId)
  position(event)
}
function moveHead(event) { if (scrubbing.value) position(event) }
function matches(actor) { return actor.skills.some(s => s.id === props.draggingSkill?.id) }
function dragOver(event, actor) {
  if (!matches(actor)) return
  event.preventDefault()
  event.dataTransfer.dropEffect = 'copy'
  over.value = actor.id
}
function drop(event,actor) {
  over.value = ''
  if (matches(actor)) emit('drop', props.draggingSkill, at(event))
}
function reveal(t) {
  const el = scroller.value
  if (!el?.clientWidth) return
  const pos = t*props.unit
  const width = el.clientWidth-label
  if (pos < el.scrollLeft || pos > el.scrollLeft+width-36) el.scrollLeft = Math.max(0,pos-width*.3)
}
watch(() => props.time,t => { if (props.playing || t === 0 || scrubbing.value) reveal(t) })
watch(() => props.unit,() => reveal(props.time),{flush:'post'})
defineExpose({ reveal })
</script>

<style scoped>
.board{overflow:auto;min-height:135px;flex:1;position:relative;background:var(--surface-raised);scrollbar-width:thin;isolation:isolate}
.sheet{position:relative;min-width:100%;min-height:100%;background:linear-gradient(90deg,var(--soft) 1px,transparent 1px) 122px 0/var(--step) 100%,linear-gradient(90deg,var(--bg-secondary) 122px,transparent 122px)}
.line{display:flex;height:74px;border-bottom:1px solid var(--soft)}
.ruler{height:34px;background:var(--surface-sunken);position:sticky;top:0;z-index:5;font:12px var(--font-mono);user-select:none}
.lane-title{position:sticky;left:0;width:122px;flex:none;z-index:4;height:100%;background:var(--bg-secondary);border:0;border-right:1px solid var(--soft);color:inherit;display:flex;align-items:center;gap:8px;padding:0 10px;font-size:13px;text-align:left}
.ruler .lane-title{background:var(--surface-sunken);font-weight:700}
button.lane-title{cursor:pointer}
button.lane-title:hover{background:var(--surface-sunken)}
.lane-title i{height:28px;width:4px;flex:none;background:var(--role)}
.lane-title b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lane-title span{font:11px var(--font-mono);opacity:.72;margin-left:auto}
.scale,.lane{position:relative;flex:1;min-width:0;cursor:crosshair}
.scale{background:linear-gradient(to right,var(--rule-strong) 1px,transparent 1px) left bottom/var(--step) 6px repeat-x;touch-action:none}
.scale span{position:absolute;top:6px;padding-left:5px;pointer-events:none}
.target{background:color-mix(in srgb,var(--role) 13%,transparent)}
.block{position:absolute;top:10px;height:53px;display:block;padding:0;border:0;cursor:grab;touch-action:none;background:transparent;color:var(--text-primary);user-select:none}
.block-face{position:absolute;inset:0 2px 0 0;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:3px;padding:0 6px 0 8px;overflow:hidden;background:color-mix(in srgb,var(--role) 15%,var(--surface-raised));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--role) 70%,transparent),inset 3px 0 var(--role);box-sizing:border-box;pointer-events:none}
.block:hover .block-face,.block.selected .block-face{box-shadow:inset 0 0 0 2px var(--role),inset 4px 0 var(--role)}
.block.selected:before{content:'';position:absolute;top:-5px;height:3px;left:0;right:2px;background:var(--role)}
.block:active{cursor:grabbing}
.block-face{clip-path:var(--rotation-card,none)}
.block.current .block-face{background:color-mix(in srgb,var(--role) 30%,var(--surface-sunken));color:var(--text-primary)}
.who{display:flex;align-items:center;width:100%;gap:4px;line-height:19px;text-align:left}
.who b,.block span,.block kbd{font-size:12px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.block kbd{font:bold 12px var(--font-mono);padding:1px 3px;max-width:60%;box-sizing:border-box;flex-shrink:0;background:color-mix(in srgb,var(--role) 44%,#101626);color:#fff}
.block span{max-width:100%}
.block .repeated kbd{font-size:11px;padding-inline:2px;max-width:100%}
.resize{position:absolute;right:1px;top:0;width:min(24%,8px);height:100%;cursor:ew-resize;background:linear-gradient(currentColor,currentColor) center / 1px 11px no-repeat;opacity:.45}
/* 提示独立于卡片，始终在刻度尺、角色列和播放指针上方。 */
.drag-layer{position:sticky;left:0;top:0;height:0;z-index:6;pointer-events:none;container-type:inline-size}
.drag-layer output{position:absolute;top:0;left:0;padding:4px 8px;white-space:nowrap;font:12px/16px var(--font-mono);color:var(--bg-primary);background:var(--text-primary);
  transform:translate(clamp(6px,calc(var(--x) - 50%),calc(100cqw - 100% - 6px)),max(4px,calc(var(--y) - 100% - 7px)))}
.playhead{position:absolute;top:0;bottom:0;width:2px;background:var(--rotation-marker,var(--accent));z-index:3;pointer-events:none;box-shadow:0 0 0 1px var(--soft)}
.playhead:before{content:'';position:absolute;top:34px;left:-5px;border:6px solid transparent;border-top:9px solid var(--rotation-marker,var(--accent))}
</style>
