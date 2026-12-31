<template>
  <nav v-if="sections.length > 1" class="drawer-links" aria-label="跳转到分组">
    <button v-for="section in sections" :key="section.label" type="button"
      @click="jump(section.el)">{{ section.label }}</button>
  </nav>
  <div ref="body" class="drawer-content"><slot /></div>
</template>

<script setup>
import { onMounted, onUpdated, ref, shallowRef } from 'vue'

const body = ref(null)
const sections = shallowRef([])
// 直接复用当前可见的分组标题，托管和单次任务的分组不同。
function collect() {
  const next = Array.from(body.value.querySelectorAll('.detail-section'), el => ({
    el, label: el.textContent.split('（')[0].trim(),
  }))
  if (next.length !== sections.value.length ||
      next.some((s, i) => s.el !== sections.value[i].el || s.label !== sections.value[i].label)) {
    sections.value = next
  }
}
function jump(el) {
  el.tabIndex = -1
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'start' })
}
onMounted(collect)
onUpdated(collect)
</script>

<style scoped>
.drawer-links {
  display: flex; gap: 6px; flex-wrap: wrap; padding: 10px var(--drawer-pad);
  border-bottom: 1px solid var(--drawer-rule);
}
.drawer-links button {
  background: var(--bg-secondary); color: var(--text-primary);
  border: 1px solid var(--drawer-rule); padding: 6px 10px; font: inherit; font-size: 12px; cursor: pointer;
}
.drawer-links button:hover, .drawer-links button:focus-visible {
  background: var(--btn-hover-bg); color: var(--btn-hover-text);
}
</style>
