<template>
  <div class="cues" :class="{ multiple: cue.current.length>1 || upcoming.length>1 }">
    <div v-for="(group, index) in groups" :key="index" class="group" :class="{ future: index }">
      <div class="label">
        {{ index ? '下一步' : '当前' }}
        <span v-if="byKey && !index && group.length">{{ group.length>1 ? '等待本组按键' : '等待按键' }}</span>
        <span v-else-if="byKey && index && group.length">按对后推进</span>
        <span v-else-if="index && group.length">{{ untilNext.toFixed(1) }} 秒后</span>
        <span v-else-if="!index && group.length===1">剩余 {{ (group[0].end-time).toFixed(1) }} 秒</span>
        <span v-else-if="group.length>1">{{ group.length }} 个动作</span>
      </div>
      <div v-if="!group.length" class="waiting">{{ index ? '—' : '等待释放' }}</div>
      <div v-else class="actions">
        <div v-for="row in group" :key="row.id" class="cue" :style="{ '--role': row.color }"
          :title="[row.actor, keyLabel(row.key,row.presses), row.skill, row.note].filter(Boolean).join(' · ')">
          <div class="identity">
            <strong>{{ row.actor }}</strong>
            <SkillKey v-if="row.key" :row="row" :result="index ? null : feedback[row.id]" />
          </div>
          <small>{{ row.skill }}{{ row.note ? ' · ' + row.note : '' }}</small>
          <i v-if="!index && !byKey" :style="{ transform: 'scaleX(' + ((time-row.at)/row.duration) + ')' }"></i>
        </div>
      </div>
    </div>
  </div>
</template>
<script setup>
import { computed } from 'vue'
import { cuesAt } from '@/domain/rotation.js'
import { keyLabel } from '../../../electron/rotation-input.mjs'
import SkillKey from './SkillKey.vue'
const props = defineProps({ rows: Array, time: Number, total: Number, loop: Boolean, loopFrom:{type:Number,default:0}, byKey:Boolean, feedback:{type:Object, default:()=>({})} })
const cue = computed(() => cuesAt(props.rows, props.time, props.byKey))
const upcoming = computed(() => {
  if (cue.value.next.length || !props.loop) return cue.value.next
  const first = props.rows.find(row=>row.at>=props.loopFrom)
  return props.rows.filter(row=>row.at===first?.at)
})
const untilNext = computed(() => (upcoming.value[0]?.at || 0) + (cue.value.next.length ? 0 : props.total-props.loopFrom) - props.time)
const groups = computed(() => [cue.value.current,upcoming.value])
</script>
<style scoped>
.cues{position:relative;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:start;box-sizing:border-box;padding:10px 14px;color:var(--text-primary);background:var(--surface-sunken);border-top:1px solid var(--soft);line-height:1.15;text-align:left;user-select:none;flex:none}
.label,.waiting{font-size:12px}
.label{display:flex;justify-content:space-between;margin-bottom:6px}
.label span{font-variant-numeric:tabular-nums}
.actions{display:grid;gap:6px;grid-template-columns:minmax(0,1fr)}
.multiple .actions{grid-template-columns:repeat(2,minmax(0,1fr));max-height:118px;overflow-y:auto}
.waiting,.cue{height:56px;display:flex;flex-direction:column;justify-content:center;box-sizing:border-box;padding:5px 11px 6px}
.waiting{border:1px dashed var(--soft);align-items:center}
.cue{position:relative;min-width:0;background:color-mix(in srgb,var(--role) 14%,var(--paper));border:1px solid var(--soft);box-shadow:inset 4px 0 var(--role);gap:3px;clip-path:var(--rotation-card,none)}
.future .cue{background:var(--paper)}
.identity{display:flex;gap:10px;align-items:center;min-width:0;height:25px}
.cue strong,.cue small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.cue strong{font-size:17px;font-weight:700}
.cue small{font-size:12px}
kbd{max-width:55%;background:var(--accent);color:var(--accent-ink);padding:1px 7px;font:bold 16px Consolas,monospace;flex-shrink:0;box-shadow:0 2px var(--soft)}
.future kbd{background:var(--bg-secondary);color:var(--text-primary);border:1px solid var(--rule-strong)}
.multiple .cue{padding-inline:9px 6px}
.multiple .identity{gap:5px}
.multiple .cue strong{font-size:15px}
.multiple kbd{padding-inline:5px;font-size:14px}
.cue i{position:absolute;bottom:0;height:3px;background:var(--rotation-marker,var(--accent));width:100%;left:0;transform-origin:left}
kbd.hit,kbd.miss,kbd.repeated{max-width:70%}
kbd.hit{background:#81f3bc;color:#033521;box-shadow:0 2px #26b77c}
kbd.miss{background:#ff9ca4;color:#530914;box-shadow:0 2px #e64250}
</style>
