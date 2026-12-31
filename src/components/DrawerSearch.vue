<template>
  <div class="drawer-search">
    <input ref="input" type="search" v-model="query" :aria-label="label" :placeholder="label"
      @keydown.esc="escape" @keydown.enter="submit" />
    <button v-if="query" type="button" title="清空搜索" aria-label="清空搜索" @click="clear">×</button>
  </div>
</template>

<script setup>
import { ref } from 'vue'
defineProps({ label: { type: String, required: true } })
const query = defineModel({ type: String, required: true })
const emit = defineEmits(['submit'])
const input = ref(null)
function submit(event) {
  if (event.isComposing) return
  event.preventDefault()
  event.stopPropagation()
  emit('submit')
}
defineExpose({ focus: () => input.value?.focus() })
function clear() {
  query.value = ''
  input.value.focus()
}
function escape(event) {
  if (event.isComposing || !query.value) return
  event.preventDefault()
  event.stopPropagation()
  clear()
}
</script>

<style scoped>
.drawer-search {
  min-width: 0; display: flex; align-items: center; flex: 1;
  border: 1px solid var(--drawer-rule); background: var(--surface-raised); color: var(--text-primary);
}
.drawer-search:focus-within { border-color: var(--text-primary); box-shadow: inset 0 -2px var(--accent); }
.drawer-search input {
  flex: 1; width: 0; min-width: 0; height: 32px; background: transparent;
  color: inherit; font: inherit; font-size: 13px; border: 0; outline: 0; padding: 0 10px;
}
input::-webkit-search-cancel-button { appearance: none; }
.drawer-search button {
  background: transparent; color: inherit; font-size: 17px; border: 0;
  padding: 0; width: 30px; height: 30px; cursor: pointer;
}
.drawer-search button:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
</style>
