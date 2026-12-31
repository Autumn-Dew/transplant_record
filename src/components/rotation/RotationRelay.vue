<template>
  <dialog ref="drawer" class="modal-mask relay-mask" aria-labelledby="relay-heading"
    @cancel.prevent="requestClose" @click.self="requestClose">
    <form class="edit-popup relay-drawer" @submit.prevent="apply">
      <header>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h11a5 5 0 0 1 0 10H5m4-4-4 4 4 4"/><circle cx="3" cy="5" r="2"/></svg>
        <h3 id="relay-heading">排轴接力</h3>
        <button type="button" class="icon" aria-label="关闭接力设置" @click="requestClose">×</button>
      </header>
      <div class="body">
        <div class="summary"><strong>播放顺序</strong><span>共 {{ items.length }} 段</span></div>
        <div class="line headings"><span></span><span>排轴</span><span>播放次数</span><span></span></div>
        <div v-for="(item, i) in items" :key="item.id" class="line leg">
          <span class="index">{{ String(i+1).padStart(2,'0') }}</span>
          <SelectBox class="source" v-model="item.planId" :options="options" :searchable="options.length>6"
            :aria-label="'第 '+(i+1)+' 段排轴'"/>
          <div class="counter">
            <button type="button" :disabled="item.count<=1" :aria-label="'减少第 '+(i+1)+' 段次数'" @click="adjust(item,-1)">−</button>
            <input type="number" min="1" max="99" step="1" required v-model.number="item.count"
              :aria-label="'第 '+(i+1)+' 段播放次数'"/>
            <button type="button" :disabled="item.count>=99" :aria-label="'增加第 '+(i+1)+' 段次数'" @click="adjust(item,1)">＋</button>
          </div>
          <div class="actions">
            <button type="button" class="icon" :disabled="!i" title="上移" :aria-label="'上移第 '+(i+1)+' 段'" @click="move(i,-1)">
              <svg viewBox="0 0 20 20"><path d="m4 13 6-6 6 6"/></svg>
            </button>
            <button type="button" class="icon" :disabled="i===items.length-1" title="下移" :aria-label="'下移第 '+(i+1)+' 段'" @click="move(i,1)">
              <svg viewBox="0 0 20 20"><path d="m4 7 6 6 6-6"/></svg>
            </button>
            <button type="button" class="icon remove" :disabled="items.length===1" title="移除" :aria-label="'移除第 '+(i+1)+' 段'" @click="remove(i)">×</button>
          </div>
        </div>
        <button type="button" class="add" @click="add">＋ 添加一段</button>
        <p v-if="options.length===1">目前只有一套可播放的排轴。新建排轴并加入技能后，就能在这里选择。</p>
        <div class="ending">
          <strong>播完后</strong>
          <SelectBox v-model="target" class="target" :options="targets" aria-label="接力结束后"/>
        </div>
        <section class="summary-box" aria-label="接力预览">
          <div class="summary"><strong>接力预览</strong>
            <span>{{ !target?'总时长':loopTo===0?'每轮':'首趟' }} <b>{{ formatTime(duration) }}</b>
              <template v-if="loopTo>0"> · 每轮 <b>{{ formatTime(loopDuration) }}</b></template>
            </span>
          </div>
          <RelayTrack :stages="stages" :loop-to="loopTo" />
        </section>
      </div>
      <div v-if="message" class="error" role="alert">{{ message }}</div>
      <footer>
        <button type="button" class="cancel" @click="emit('close')">取消</button>
        <button type="submit" class="save">保存并启用</button>
      </footer>
    </form>
  </dialog>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import SelectBox from '@/components/SelectBox.vue'
import RelayTrack from './RelayTrack.vue'
import { formatTime, lengthOf } from '@/domain/rotation.js'
import { relayDraft } from '@/domain/rotationRelay.js'

const props = defineProps({doc:Object, message:String})
const emit = defineEmits(['save','close'])
const drawer = ref(null)
const options = props.doc.plans.filter(p=>p.steps.length).map(p=>({value:p.id, label:p.name, duration:lengthOf(p.steps)}))
const draft = relayDraft(props.doc)
let serial = 0
const items = ref(draft.items.map(item=>({...item, id:++serial})))
// 回跳点跟随具体段落，即使同一排轴在队列中出现多次，也可以分别选中。
const target = ref(items.value[draft.loopTo]?.id ?? 0)
const loopTo = computed(()=>target.value ? items.value.findIndex(item=>item.id===target.value) : null)
const source = item => options.find(p=>p.value===item.planId)
const stages = computed(()=>items.value.map(item=>({
  id:item.id, name:source(item).label, count:item.count || '–', duration:source(item).duration*(Number(item.count)||0),
})))
const lengthFrom = start=>stages.value.slice(start).reduce((sum,stage)=>sum+stage.duration,0)
const duration = computed(()=>lengthFrom(0))
const loopDuration = computed(()=>lengthFrom(loopTo.value))
const targets = computed(()=>[
  {value:0, label:'停止播放'},
  ...items.value.map((item,i)=>({value:item.id, label:'回到第 '+(i+1)+' 段 · '+source(item).label})),
])
function move(i, delta) {
  const [entry] = items.value.splice(i,1)
  items.value.splice(i+delta,0,entry)
  nextTick(() => drawer.value?.querySelectorAll('.line.leg')[i+delta]?.scrollIntoView({ block:'nearest' }))
}
function adjust(item, delta) {
  item.count = Math.min(99, Math.max(1, Math.floor(Number(item.count)||0)+delta))
}
function remove(i) {
  if (items.value[i].id===target.value) target.value = 0
  items.value.splice(i,1)
}
function add() {
  const next = options.find(p=>!items.value.some(item=>item.planId===p.value)) || options[0]
  items.value.push({id:++serial,planId:next.value,count:1})
  nextTick(() => {
    const last = drawer.value?.querySelectorAll('.line.leg')[items.value.length-1]
    last?.scrollIntoView({ block:'nearest' })
    last?.querySelector('.sb-trigger')?.focus({ preventScroll:true })
  })
}
function requestClose() {
  const dirty = items.value.length !== draft.items.length || loopTo.value !== draft.loopTo ||
    items.value.some(({planId,count}, i) => planId !== draft.items[i].planId || count !== draft.items[i].count)
  if (!dirty || window.confirm('接力顺序或次数尚未保存，放弃本次修改？')) emit('close')
}
function apply() {
  emit('save',{items:items.value.map(({planId,count})=>({planId,count})),loopTo:loopTo.value})
}
onMounted(()=>drawer.value.showModal())
</script>

<style scoped>
.relay-mask{inset:0;margin:0;max-width:none;max-height:none;overflow:hidden;border:0}
.relay-mask::backdrop{background:transparent}
.relay-mask .edit-popup.relay-drawer{padding:0;display:flex;flex-direction:column;overflow:hidden;background:var(--surface-raised);color:var(--text-primary);font-size:13px;animation-fill-mode:backwards}
.relay-mask .edit-popup.relay-drawer::before{content:none}
*{box-sizing:border-box}
h3,p{margin:0}
h3{flex:1;font-size:17px}
header,footer,.summary,.actions{display:flex;align-items:center}
header,footer{background:var(--bg-secondary);padding:12px var(--drawer-pad);gap:10px;flex:none;min-height:60px}
header{border-bottom:1px solid var(--soft)}
footer{border-top:1px solid var(--soft);justify-content:flex-end}
svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.6}
header svg{width:21px;height:21px}
.body{padding:16px var(--drawer-pad);flex:1;min-height:0;overflow:auto;scrollbar-width:thin;scroll-padding-block:12px}
.summary{justify-content:space-between;margin-bottom:12px}
strong{font-size:14px}
.summary span,.headings,p{font-size:12px;opacity:.8;line-height:1.7}
.line{display:grid;grid-template-columns:28px minmax(0,1fr) 106px 96px;align-items:center;gap:12px}
.headings span:nth-child(3){text-align:center}
.leg{padding:12px 0;border-bottom:1px solid var(--soft)}
.headings{padding-block:8px;background:var(--drawer-tint);font-weight:700;opacity:1}
.index{font:600 13px var(--font-mono);text-align:center}
button,input{height:32px;font:inherit;color:inherit;border:1px solid var(--rule-strong);background:var(--paper);clip-path:var(--rotation-card,none)}
.counter{display:grid;grid-template-columns:30px 1fr 30px;align-items:center;border:1px solid var(--soft);clip-path:var(--rotation-card,none)}
.counter button,.counter input{width:100%;height:30px;padding:0;border:0;text-align:center;min-width:0;background:var(--bg-secondary);clip-path:none}
.counter input{font:600 14px var(--font-mono);background:var(--paper)}
.counter input::-webkit-inner-spin-button{appearance:none}
button{cursor:pointer;padding-inline:14px}
button:hover:enabled{color:var(--btn-hover-text);background:var(--btn-hover-bg)}
button:disabled{cursor:default;opacity:.3}
button:focus-visible,input:focus{outline:2px solid var(--accent);outline-offset:-2px}
.icon{display:grid;place-items:center;width:32px;border:none;background:none;padding:0;font:20px Arial,sans-serif}
.add{margin:12px 0 6px;width:100%;border:1px dashed var(--rule-strong);background:none;height:36px}
.ending{display:grid;grid-template-columns:84px minmax(0,1fr);align-items:center;gap:12px;margin-top:18px}
.summary-box{margin-top:18px;background:var(--drawer-tint);border-left:3px solid var(--accent);padding:14px 16px}
.summary-box .summary{margin-bottom:10px;flex-wrap:wrap;gap:5px}
.summary-box b{font:600 13px var(--font-mono)}
.summary-box .relay-track{background:none}
.summary-box :deep(.preview .leg){background:var(--paper)}
.error{padding:10px 22px;color:var(--warn)}
.save{font-weight:700;background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
@media(max-width:1080px){
  .body{padding:16px}
  .line{grid-template-columns:22px minmax(0,1fr) 90px 84px;gap:5px}
  .actions .icon{width:28px}
}
</style>
