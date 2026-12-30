<template>
  <kbd :class="{ hit:done, miss, repeated }" role="status" :aria-label="label">
    <span class="key-name">{{ row.key }}</span>
    <span v-if="repeated" class="presses">{{ progress }}</span>
    <span v-else-if="result!=null" class="mark">{{ done?'✓':'×' }}</span>
  </kbd>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({ row:{type:Object,required:true}, result:{default:null} })
const repeated = computed(()=>props.row.presses>1)
const done = computed(()=>props.result===true)
const miss = computed(()=>props.result===false || !!props.result?.miss)
const progress = computed(()=>{
  const total = props.row.presses
  if (props.result==null) return '×'+total
  return (done.value ? total : props.result?.hits || 0)+'/'+total
})
const label = computed(()=>[props.row.key, repeated.value && progress.value,
  done.value ? '按键正确' : miss.value && '按键错误'].filter(Boolean).join(' '))
</script>

<style scoped>
kbd{display:inline-flex;align-items:center;gap:3px;box-sizing:border-box}
.key-name{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.mark{font-family:"Segoe UI Symbol",sans-serif}
.presses,.mark{flex:none;font-variant-numeric:tabular-nums}
</style>
