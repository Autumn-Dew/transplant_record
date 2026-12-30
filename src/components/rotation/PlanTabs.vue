<template>
  <div class="plans">
    <div class="tabs">
      <button v-if="overflow" type="button" :disabled="atStart" aria-label="向左滚动排轴" @click="scroll(-1)">
        <svg viewBox="0 0 16 16"><path d="m10 3-5 5 5 5"/></svg>
      </button>
      <div ref="strip" class="strip" role="tablist" aria-label="已保存的排轴" @wheel="wheel" @scroll="updateEdges">
        <button v-for="p in plans" :key="p.id" :id="'plan-'+p.id" role="tab" aria-controls="rotation-editor"
          :aria-selected="active===p.id" :tabindex="active===p.id ? 0 : -1" :title="p.name"
          @click="emit('select',p.id)" @keydown="move($event,p.id)">
          {{ p.name }}
        </button>
      </div>
      <button v-if="overflow" type="button" :disabled="atEnd" aria-label="向右滚动排轴" @click="scroll(1)">
        <svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5"/></svg>
      </button>
    </div>
    <button v-if="!preview" class="new-plan" aria-label="新建排轴" @click="emit('action','new')">
      <svg viewBox="0 0 16 16"><path d="M8 2v12M2 8h12"/></svg>新建
    </button>
    <button v-if="!preview" class="more" popovertarget="plan-actions" aria-label="排轴操作" title="排轴操作">
      <svg viewBox="0 0 16 16"><path d="M3 8h.1M8 8h.1M13 8h.1" stroke-linecap="round" stroke-width="2.6"/></svg>
    </button>
    <div ref="menu" id="plan-actions" popover class="actions" role="group" aria-label="排轴操作">
      <button @click="action('copy')">复制排轴</button>
      <button @click="action('rename')">重命名</button>
      <button @click="action('import')">导入排轴</button>
      <button :disabled="!canExport" @click="action('export')">导出当前排轴</button>
      <button class="danger" @click="action('remove')">删除排轴</button>
    </div>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
const props = defineProps({ plans:Array, active:String, canExport:Boolean, preview:Boolean })
const emit = defineEmits(['select','action'])
const strip = ref(null)
const menu = ref(null)
const overflow = ref(false)
const atStart = ref(true)
const atEnd = ref(false)
function updateEdges() {
  const el = strip.value
  atStart.value = el.scrollLeft < 1
  atEnd.value = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
}
function update() {
  const el = strip.value
  if (!el.clientWidth) return
  overflow.value = el.scrollWidth > el.parentElement.clientWidth
  el.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  updateEdges()
}
const observer = new ResizeObserver(update)
onMounted(() => observer.observe(strip.value))
onUnmounted(() => observer.disconnect())
watch([() => props.plans, () => props.active], update, {flush:'post'})
function scroll(direction) {
  strip.value.scrollLeft += direction * Math.max(80,strip.value.clientWidth*.8)
}
function wheel(event) {
  if (!overflow.value || event.deltaX || event.ctrlKey) return
  event.preventDefault()
  strip.value.scrollLeft += event.deltaY
}
function move(event,id) {
  const i = props.plans.findIndex(p=>p.id===id)
  const n = props.plans.length
  const target = { ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n, Home:0, End:n-1 }[event.key]
  if (target == null || event.ctrlKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  strip.value.children[target].focus()
  emit('select',props.plans[target].id)
}
function action(type) {
  menu.value.hidePopover()
  emit('action',type)
}
</script>

<style scoped>
.plans,.tabs,.strip{display:flex;align-items:stretch;min-width:0}
.plans{height:100%;max-width:100%}
.strip{overflow-x:auto;scrollbar-width:none}
.tabs:has(>button:first-child:enabled) .strip{--left:transparent}
.tabs:has(>button:last-child:enabled) .strip{--right:transparent}
.tabs:has(>button) .strip{mask-image:linear-gradient(to right,var(--left,#000),#000 12px,#000 calc(100% - 12px),var(--right,#000))}
button{display:flex;align-items:center;justify-content:center;gap:4px;flex:none;padding:0;width:28px;border:0;background:transparent;color:inherit;font:inherit;cursor:pointer}
button:hover:enabled{background:var(--btn-hover-bg);color:var(--btn-hover-text)}
button:focus-visible{outline:2px solid currentColor;outline-offset:-3px}
button:disabled{cursor:default;opacity:.45}
svg{width:15px;height:15px;stroke:currentColor;stroke-width:1.6;fill:none}
[role=tab]{display:block;width:auto;min-width:82px;max-width:174px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;padding:0 16px;border-right:1px solid var(--soft)}
[role=tab][aria-selected=true]{font-weight:700;box-shadow:inset 0 -3px var(--accent);background:color-mix(in srgb,var(--accent) 14%,var(--paper));color:var(--text-primary)}
.new-plan{width:auto;padding:0 10px 0 13px;white-space:nowrap}
.more{anchor-name:--plan-menu;width:34px}
.actions{position:fixed;position-anchor:--plan-menu;inset:anchor(bottom) anchor(right) auto auto;margin:2px 0 0;width:154px;padding:4px;background:var(--paper);color:var(--text-primary);border:1px solid var(--rule-strong);box-shadow:0 7px 24px #0002}
.actions button{justify-content:flex-start;padding:0 12px;width:100%;height:34px}
.actions,[role=tab][aria-selected=true]{clip-path:var(--rotation-card,none)}
.actions button:nth-child(3),.danger{border-top:1px solid var(--soft)}
.danger{color:var(--warn)}
</style>
