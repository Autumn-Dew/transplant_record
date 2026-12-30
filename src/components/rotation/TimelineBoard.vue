<template>
  <div ref="scroller" class="board" :class="{preview}" aria-label="技能时间轴"
    :style="{ '--step': unit + 'px', '--label':label+'px', '--lanes':Math.max(1,actors.length) }" @wheel="scrollBoard">
    <div v-if="drag" class="drag-layer" :style="{ '--x': drag.x+'px', '--y': drag.y+'px' }">
      <output>开始 {{ drag.at }}s · 时长 {{ drag.duration }}s</output>
    </div>
    <div class="sheet" :style="{ width: label + sheetDuration * unit + 12 + 'px' }">
      <div class="ruler line">
        <div class="lane-title">角色轨道 <span>{{ actors.length }}</span></div>
        <div class="scale" @pointerdown="scrub" @pointermove="moveHead" @lostpointercapture="scrubbing=false">
          <span v-for="n in ticks" :key="n" :style="{ left: n*unit+'px' }">{{ n }}s</span>
          <span v-if="total*unit>64" class="end-time" :style="{ left: total*unit+'px' }">{{ total }}s</span>
        </div>
      </div>
      <div v-for="{actor, items} in lanes" :key="actor.id" class="line" :style="{ '--role': actor.color }">
        <button class="lane-title" :disabled="preview" :title="preview ? actor.name : '编辑角色 · '+actor.name" @click="emit('actor',actor)">
          <i></i><b>{{ actor.name }}</b><span>{{ items.length }}</span>
        </button>
        <div class="lane" :class="{ target: over === actor.id }"
          @click.self="position($event)" @dragover="dragOver($event,actor)"
          @dragleave.self="over=''" @drop.prevent="drop($event,actor)">
          <button v-for="row in items" :key="row.id" class="block"
            :class="{ selected: selectedId === row.id, current: playing && (byKey ? time===row.at : time >= row.at && time < row.end) }"
            :style="geometry(row)" :title="hint(row)" :aria-label="hint(row)"
            @click="preview ? emit('seek',row.at) : emit('select',row.id)" @focus="!preview && emit('select',row.id)"
            @pointerdown="begin($event,row)">
            <div class="block-face">
              <div class="who" :class="{ wideKey:row.presses>1 || row.key?.length>3 }">
                <kbd v-if="row.key">{{ keyLabel(row.key,row.presses) }}</kbd>
                <b>{{ row.actor }}</b>
              </div>
              <div class="skill-name"><span>{{ row.skill }}</span><small>{{ row.duration }}s</small></div>
            </div>
            <i v-if="!preview" class="resize" title="拖动调整时长"></i>
          </button>
        </div>
      </div>
      <div v-if="total" class="tail" :style="{ left: label + total * unit + 'px' }"></div>
      <div class="playhead" :style="{ left: label + time * unit + 'px' }"></div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { tick } from '@/domain/rotation.js'
import { keyLabel } from '../../../electron/rotation-input.mjs'
const props = defineProps({
  actors: Array, rows: Array, time: Number, total: Number, playing: Boolean, byKey:Boolean,
  unit: Number, selectedId: String, draggingSkill: Object, preview:Boolean,
})
const emit = defineEmits(['select','change','seek','drop','actor','pause','width'])
const scroller = ref(null)
const viewport = ref(0)
const label = computed(()=>viewport.value<840 ? 102 : 122)
function measure() {
  if (!scroller.value?.clientWidth || viewport.value===scroller.value.clientWidth) return
  viewport.value = scroller.value.clientWidth
  emit('width',viewport.value-label.value)
}
// 适应宽度时滚动条也会变化，等滚动区域完成本轮布局再测量。
let frame
const observer = new ResizeObserver(()=>{
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(measure)
})
onMounted(()=>{
  measure()
  observer.observe(scroller.value)
})
onUnmounted(()=>{
  observer.disconnect()
  cancelAnimationFrame(frame)
})
const drag = ref(null)
const sheetDuration = computed(()=>drag.value ? Math.max(props.total,drag.value.at+drag.value.duration) : props.total)
const ticks = computed(() => {
  const gap = props.unit < 32 ? 5 : props.unit < 55 ? 2 : 1
  const width = Math.max(viewport.value-label.value,sheetDuration.value*props.unit+12)
  const end = props.total*props.unit
  return Array.from({ length: Math.ceil((width-30) / props.unit / gap) }, (_, i) => i * gap)
    .filter(n=>!n || end<=64 || n*props.unit<end-64 || n*props.unit>end+8)
})
const lanes = computed(() => {
  const groups = new Map(props.actors.map(a => [a.id, []]))
  for (const row of props.rows) groups.get(row.actorId)?.push(row)
  return props.actors.map(actor => ({ actor, items: groups.get(actor.id) }))
})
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
  if (props.preview || event.button !== 0 || drag.value) return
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
  const width = el.clientWidth-label.value
  if (pos < el.scrollLeft || pos > el.scrollLeft+width-36) el.scrollLeft = Math.max(0,pos-width*.3)
}
watch(() => props.time,t => { if (props.playing || t === 0 || scrubbing.value) reveal(t) })
watch(() => props.unit,() => reveal(props.time),{flush:'post'})
defineExpose({ reveal })
</script>

<style scoped>
.board{overflow:auto;min-height:138px;flex:1;position:relative;background:var(--surface-raised);scrollbar-width:thin;isolation:isolate;container-type:size}
.sheet{position:relative;min-width:100%;min-height:100%;background:
  linear-gradient(90deg,var(--bg-secondary) var(--label),transparent var(--label)),
  linear-gradient(90deg,var(--soft) 1px,transparent 1px) var(--label) 0/var(--step) 100%}
.line{position:relative;display:flex;height:clamp(68px,calc((100cqh - 34px) / var(--lanes)),98px);border-bottom:1px solid var(--soft);box-sizing:border-box}
.ruler{height:34px;background:var(--surface-sunken);position:sticky;top:0;z-index:5;font:12px var(--font-mono);user-select:none}
.lane-title{position:sticky;left:0;width:var(--label);flex:none;z-index:4;height:100%;box-sizing:border-box;background:var(--bg-secondary);border:0;border-right:1px solid var(--soft);color:inherit;display:flex;align-items:center;gap:7px;padding:0 10px;font-size:13px;text-align:left}
.ruler .lane-title{background:var(--surface-sunken);font-weight:700}
button.lane-title{cursor:pointer}
button.lane-title:hover:enabled{background:var(--surface-sunken)}
.lane-title i{height:32px;width:4px;flex:none;background:var(--role)}
.lane-title b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lane-title span{font:12px var(--font-mono);opacity:.72;margin-left:auto}
.scale,.lane{position:relative;flex:1;min-width:0;cursor:crosshair}
.scale{background:linear-gradient(to right,var(--rule-strong) 1px,transparent 1px) left bottom/var(--step) 7px repeat-x,
  linear-gradient(to right,var(--soft) 1px,transparent 1px) left bottom/calc(var(--step)/2) 4px repeat-x;touch-action:none;overflow:hidden}
.scale span{position:absolute;top:6px;padding-left:5px;pointer-events:none}
.scale .end-time{transform:translateX(-100%);border-right:2px solid currentColor;top:5px;padding:1px 6px 2px 0;font-weight:700}
.lane{background:color-mix(in srgb,var(--role) 3%,transparent)}
.lane:has(.current),.target{background:color-mix(in srgb,var(--role) 10%,transparent)}
.block{position:absolute;inset-block:0;margin-block:auto;height:clamp(52px,72%,68px);display:block;padding:0;border:0;cursor:grab;touch-action:none;background:transparent;color:var(--text-primary);user-select:none;container-type:inline-size;z-index:1}
.block-face{position:absolute;inset:0 2px 0 0;display:flex;flex-direction:column;justify-content:center;gap:5px;padding:0 9px;overflow:hidden;
  background:color-mix(in srgb,var(--role) 14%,var(--surface-raised));box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--role) 62%,transparent),inset 3px 0 var(--role);box-sizing:border-box;pointer-events:none;clip-path:var(--rotation-card,none)}
.block:hover .block-face,.block.selected .block-face{box-shadow:inset 0 0 0 2px var(--role),inset 4px 0 var(--role)}
.block.selected:before{content:'';position:absolute;top:-5px;height:3px;left:0;right:2px;background:var(--role)}
.block:active{cursor:grabbing}
.preview .block{cursor:pointer}
.preview button.lane-title{cursor:default}
.block.current .block-face{background:color-mix(in srgb,var(--role) 30%,var(--surface-raised));box-shadow:inset 0 0 0 2px var(--role),inset 4px 0 var(--role)}
.who,.skill-name{display:flex;align-items:center;gap:5px;line-height:18px;text-align:left}
.who b,.skill-name span,.block kbd{font-size:12px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.block kbd{font:bold 12px/18px var(--font-mono);text-align:center;min-width:min(20px,100%);padding-inline:4px;max-width:100%;box-sizing:border-box;flex-shrink:0;background:color-mix(in srgb,var(--role) 46%,#101626);color:white}
.skill-name small{margin-left:auto;font:11px var(--font-mono);opacity:.78}
.block .wideKey kbd{font-size:11px;padding-inline:2px}
@container (max-width:110px){
  .skill-name small{display:none}
  .who.wideKey b{display:none}
}
@container (max-width:82px){
  .block-face{padding:0 5px 0 7px;gap:3px}
  .who{gap:3px}
  .block kbd{font-size:11px;padding-inline:2px}
  .who b{min-width:0}
}
@container (max-width:63px){
  .who:has(kbd) b{display:none}
}
@container (max-width:54px){
  .block-face{padding:0 3px 0 4px}
  .who kbd,.who.wideKey kbd{padding-inline:1px;font-size:10px}
}
.resize{position:absolute;right:1px;top:0;width:min(24%,8px);height:100%;cursor:ew-resize;background:linear-gradient(currentColor,currentColor) center / 1px 11px no-repeat;opacity:.45}
/* 提示独立于卡片，始终在刻度尺、角色列和播放指针上方。 */
.drag-layer{position:sticky;left:0;top:0;height:0;z-index:6;pointer-events:none;container-type:inline-size}
.drag-layer output{position:absolute;top:0;left:0;padding:4px 8px;white-space:nowrap;font:12px/16px var(--font-mono);color:var(--bg-primary);background:var(--text-primary);
  transform:translate(clamp(6px,calc(var(--x) - 50%),calc(100cqw - 100% - 6px)),max(4px,calc(var(--y) - 100% - 7px)))}
.tail{position:absolute;top:34px;bottom:0;right:0;border-left:1px dashed color-mix(in srgb,var(--text-primary) 38%,transparent);background:repeating-linear-gradient(135deg,transparent 0 4px,var(--soft) 4px 5px) left top / 9px 100% no-repeat;pointer-events:none}
.playhead{position:absolute;top:34px;bottom:0;width:2px;background:var(--rotation-marker,var(--accent));pointer-events:none;box-shadow:0 0 0 1px var(--soft)}
.playhead:before{content:'';position:absolute;left:-5px;border:6px solid transparent;border-top:9px solid var(--rotation-marker,var(--accent))}
</style>
