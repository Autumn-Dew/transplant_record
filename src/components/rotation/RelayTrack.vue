<template>
  <div class="relay-track" :class="{preview:!current}" aria-label="接力顺序">
    <div class="route" ref="route" @wheel="scroll">
      <template v-for="(stage,i) in stages" :key="stage.id ?? i">
        <svg v-if="i" class="arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13m-5-5 5 5-5 5"/></svg>
        <component :is="current?'button':'span'" class="leg" :type="current?'button':undefined"
          :aria-current="i===current?.stage.index ? 'step' : null"
          :title="(current?'跳至':'')+'第 '+(i+1)+' 段 · '+stage.name" @click="current && emit('jump',stage)">
          <span class="num">{{ String(i+1).padStart(2,'0') }}</span>
          <b>{{ stage.name }}</b>
          <span class="count">{{ i===current?.stage.index ? current.round+'/'+stage.count+' 轮' : '×'+stage.count }}</span>
        </component>
      </template>
    </div>
    <div class="relay-end">
      <svg v-if="loopTo!==null" viewBox="0 0 18 18" aria-hidden="true"><path d="M1 4h10a5 5 0 1 1 0 10H3m4-4-4 4 4 4"/></svg>
      {{ loopTo===null ? '播完停止' : '回到第 '+(loopTo+1)+' 段' }}
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
const props = defineProps({stages:Array, current:Object, loopTo:Number})
const emit = defineEmits(['jump'])
const route = ref(null)
function scroll(event) {
  const el = route.value
  if (event.ctrlKey || event.deltaX || el.scrollWidth<=el.clientWidth) return
  event.preventDefault()
  el.scrollLeft += event.deltaY
}
watch(()=>props.current?.stage.index, ()=>{
  route.value?.querySelector('[aria-current]')?.scrollIntoView({block:'nearest',inline:'nearest'})
},{flush:'post'})
</script>

<style scoped>
.relay-track,.route,.leg,.relay-end{display:flex;align-items:center;gap:8px;min-width:0}
.relay-track{flex:none;padding:5px 12px;border-bottom:1px solid var(--soft);background:var(--paper)}
.route{flex:1;overflow-x:auto;scrollbar-width:thin;padding-block:3px}
.leg{flex:none;padding:0 11px;height:32px;font:inherit;color:inherit;background:var(--bg-secondary);border:1px solid var(--soft)}
button.leg{cursor:pointer;clip-path:var(--rotation-card,none)}
button.leg:hover{border-color:var(--rule-strong)}
.leg b{max-width:180px;text-overflow:ellipsis;white-space:nowrap;overflow:hidden;font-weight:600}
.leg .num,.leg .count{font:12px var(--font-mono);white-space:nowrap}
.leg .num{opacity:.76}
.leg .count{font-weight:700}
.leg[aria-current]{color:var(--accent-ink);background:var(--accent);border-color:var(--accent);box-shadow:inset 0 -2px currentColor}
.relay-end{flex:none;font-size:12px;padding:3px 6px 3px 14px;border-left:1px solid var(--soft)}
svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6}
.arrow{opacity:.55}
.preview{padding:0;flex-wrap:wrap;border:0;background:none;gap:6px}
.preview .route{flex:1 0 100%;flex-wrap:wrap;max-height:104px;overflow:auto;gap:6px}
.preview .leg{padding:0 9px;font-size:12px;height:28px;box-sizing:border-box}
.preview .relay-end{padding-left:0;border:0}
</style>
