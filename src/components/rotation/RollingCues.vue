<template>
  <div class="strip" :class="{detail,stepping:data.clock.input==='step'}" :style="{ '--pin':pin+'px' }">
    <div class="track" v-for="(lane,i) in lanes" :key="i">
      <div v-for="{row,start,end,extra} in lane" :key="row.id+'@'+start" class="cue"
        :class="{current:start<=time && time<end, past:end<=time, future:start>time, short:row.duration*data.scale<pin}"
        :style="geometry(row,start)" :title="[row.actor,keyLabel(row.key,row.presses),row.skill,row.note].filter(Boolean).join(' · ')">
        <div class="body">
          <div class="identity">
            <strong>{{ row.actor }}</strong>
            <SkillKey v-if="row.key" :row="row" :result="start<=time && time<end ? data.feedback[row.id] : null" />
            <b v-if="extra" class="more">+{{ extra }}</b>
            <span v-if="!row.key && !detail" class="skill">{{ row.skill }}</span>
          </div>
          <small v-if="detail">{{ row.skill }}{{ row.note?' · '+row.note:'' }}</small>
        </div>
      </div>
    </div>
    <div v-if="!data.total || time>=data.total" class="empty">{{ data.total ? '已结束' : '等待编排' }}</div>
    <div v-else-if="!lanes[0].some(c=>c.start<=time && c.end>time)" class="wait">{{ remaining }}</div>
    <div class="pin"></div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { rollingAt } from '@/domain/rotation.js'
import { keyLabel } from '../../../electron/rotation-input.mjs'
import SkillKey from './SkillKey.vue'
const props = defineProps({data:Object, time:Number, wrapped:Boolean})
const detail = computed(()=>props.data.mode==='detail')
const pin = computed(()=>detail.value?124:96)
const lanes = computed(() => {
  const { rows, total, scale, clock, mode } = props.data
  const width = mode==='detail'?668:mode==='single'?216:416
  return rollingAt(rows,props.time,total,clock.loop,pin.value/scale,(width-pin.value)/scale,clock.input==='step',clock.loopFrom,props.wrapped)
})
const remaining = computed(() => {
  const next = props.data.rows.find(s=>s.at>props.time)
  return next ? (next.at-props.time).toFixed(1)+'s' : ''
})
function geometry(row,start) {
  const width = row.duration*props.data.scale
  const x = pin.value+(start-props.time)*props.data.scale
  // 卡片边沿严格对齐起止时间。当前文字靠左停住，极短动作借用指针左侧的已播区域。
  const offset = Math.min(width-pin.value,Math.max(0,-x))
  return {
    width:width+'px',transform:'translate3d('+x+'px,0,0)', '--role':row.color,
    '--offset':offset+'px', '--visible':(width-offset)+'px',
  }
}
</script>
<style scoped>
.strip{position:relative;overflow:hidden;min-width:0;background:rgba(14,18,28,var(--panel-alpha));display:grid;gap:1px}
.track{position:relative;height:40px;overflow:hidden}
.detail .track{height:56px}
.cue{position:absolute;inset:3px auto 3px 0;display:flex;align-items:center;box-shadow:inset 3px 0 var(--role),inset -2px 0 #111521;background:color-mix(in srgb,var(--role) 21%,#191f2bcc)}
.cue.past{opacity:.33}
@media (prefers-reduced-motion:no-preference){.stepping .cue{transition:transform 100ms ease-out}}
.cue.current{background:color-mix(in srgb,var(--role) 62%,#0c101b);box-shadow:inset 0 -2px var(--role),inset -2px 0 #111521;z-index:1}
.body{min-width:0;width:100%;box-sizing:border-box;padding:0 8px;line-height:1.2}
.current .body{position:absolute;left:var(--offset);width:var(--visible);min-width:var(--pin);padding-block:3px}
.current.short .body{background:linear-gradient(90deg,#141928 0%,#141928ed 60%,#14192844)}
.identity{display:flex;align-items:center;gap:6px;min-height:22px}
strong,kbd,small,.skill{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skill{color:#e3eaf8}
strong{font-size:14px;font-weight:600;text-shadow:0 1px 2px #0006}
.current strong{font-size:15px;font-weight:700}
kbd{box-sizing:border-box;flex:none;max-width:62%;font:bold 15px/20px Consolas,monospace;background:#ffffff09;padding:0 5px;box-shadow:inset 0 0 0 1px #ffffff85}
.current kbd{background:#fff;color:#121827}
.current .hit{background:#81f3bc;color:#063b23}
.current .miss{background:#ff9ca4;color:#530914}
.body:has(kbd.repeated){padding-inline:4px}
.identity:has(kbd.repeated){gap:3px}
kbd.repeated{max-width:72%;font-size:12px;padding-inline:3px}
small{display:block;font-size:12px;margin-top:3px;opacity:.93}
.more{font:12px Consolas,monospace;color:#fff}
.future,.past{overflow:hidden}
.cue:not(.short){clip-path:var(--cue-shape,none)}
.pin{position:absolute;left:var(--pin);top:0;bottom:0;width:1px;background:#ffffff30;pointer-events:none;z-index:2}
.pin:before,.pin:after{position:absolute;left:-4px;width:9px;height:6px;background:var(--signal,#fff3ac);content:'';clip-path:polygon(0 0,100% 0,50% 100%);z-index:3}
.pin:before{top:0}
.pin:after{bottom:0;transform:rotate(180deg)}
.empty,.wait{position:absolute;inset:0 0 0 var(--pin);display:flex;align-items:center;padding-left:12px;font-size:13px;color:#e6eafa;font-variant-numeric:tabular-nums}
.wait{inset:0 auto 0 0;width:var(--pin);justify-content:center;background:#151b28;padding:0}
</style>
