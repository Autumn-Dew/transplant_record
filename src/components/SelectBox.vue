<template>
  <div class="sb-wrap" @keydown="onKeydown">
    <button
      ref="triggerRef"
      type="button"
      class="sb-trigger"
      :class="{ open, disabled }"
      :style="{ width }"
      :disabled="disabled"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click.stop="toggle"
    >
      <span class="sb-text">{{ selectedLabel }}</span>
      <svg class="sb-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <path d="M6 9l6 6 6-6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    </button>
    <div v-if="open" popover="manual" class="sb-panel" ref="panelRef" :style="panelStyle" @click.stop>
      <!-- 可搜索：输入关键字就地筛选 -->
      <div v-if="searchable" class="sb-search-wrap">
        <input
          ref="searchRef"
          v-model="keyword"
          class="sb-search"
          type="text"
          :placeholder="searchPlaceholder"
          @input="highlight = 0"
        />
      </div>
      <div v-if="!filteredOptions.length" class="sb-empty">{{ searchable && keyword ? '没有匹配项' : '无可选项' }}</div>
      <div role="listbox">
        <div
          v-for="(opt, i) in filteredOptions"
          :key="i"
          class="sb-option"
          role="option"
          :aria-selected="opt.value === modelValue"
          :class="{ active: opt.value === modelValue, highlighted: i === highlight }"
          @mousedown.prevent
          @click="pick(opt)"
        >{{ opt.label }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'

const props = defineProps({
  modelValue: { default: '' },
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '请选择' },
  width: { type: String, default: '100%' },
  disabled: { type: Boolean, default: false },
  // 可搜索：面板顶部多一个输入框，按 label 实时筛选
  searchable: { type: Boolean, default: false },
  searchPlaceholder: { type: String, default: '输入关键字筛选…' },
})
const emit = defineEmits(['update:modelValue', 'change'])

const open = ref(false)
const triggerRef = ref(null)
const panelRef = ref(null)
const highlight = ref(-1)
const panelStyle = ref({})
const keyword = ref('')
const searchRef = ref(null)
const filteredOptions = computed(() => {
  const list = props.options || []
  const kw = keyword.value.trim().toLowerCase()
  if (!props.searchable) return list
  if (!kw) return list
  return list.filter(o => String(o.label || '').toLowerCase().includes(kw))
})

const selectedLabel = computed(() => {
  const o = (props.options || []).find(x => x.value === props.modelValue)
  return o ? o.label : props.placeholder
})

function updatePos() {
  const el = triggerRef.value
  if (!el) return
  const r = el.getBoundingClientRect()
  const clip = el.closest('.drawer-content, .catalog')
  if (clip) {
    const bounds = clip.getBoundingClientRect()
    if (r.bottom <= bounds.top || r.top >= bounds.bottom) { open.value = false; return }
  }
  const below = window.innerHeight - r.bottom - 8
  const above = r.top - 8
  const height = Math.min(280, (panelRef.value?.scrollHeight || 276) + 4)
  const flip = below < height && above > below
  const width = Math.min(Math.max(r.width, 120), window.innerWidth - 8)
  panelStyle.value = {
    position: 'fixed',
    ...(flip ? { bottom: window.innerHeight - r.top + 4 + 'px' } : { top: r.bottom + 4 + 'px' }),
    left: Math.max(4, Math.min(r.left, window.innerWidth - width - 4)) + 'px',
    width: width + 'px',
    maxHeight: Math.min(280, Math.max(0, flip ? above : below)) + 'px',
  }
}
function toggle() {
  if (props.disabled) return
  if (open.value) { open.value = false; return }
  keyword.value = ''
  open.value = true
  highlight.value = props.searchable ? 0 : filteredOptions.value.findIndex(o => o.value === props.modelValue)
  updatePos()
  nextTick(() => {
    if (!open.value || !panelRef.value) return
    // 侧栏的滑入动画会改变 fixed 的定位基准。顶层浮窗始终使用视口坐标。
    panelRef.value.showPopover()
    updatePos()
    searchRef.value?.focus({ preventScroll: true })
    showHighlighted()
  })
}
function showHighlighted() {
  panelRef.value?.querySelector('.highlighted')?.scrollIntoView({ block: 'nearest' })
}
function onKeydown(event) {
  if (event.isComposing) return
  const key = event.key
  if (key === 'Tab') { open.value = false; return }
  const arrow = key === 'ArrowDown' || key === 'ArrowUp'
  if (!arrow && !(open.value && (key === 'Escape' || key === 'Enter'))) return
  event.preventDefault()
  event.stopPropagation()
  if (!open.value) { toggle(); return }
  if (key === 'Escape') {
    open.value = false
    triggerRef.value?.focus({ preventScroll: true })
  } else if (key === 'Enter') {
    const option = filteredOptions.value[Math.max(0, highlight.value)]
    if (option) pick(option)
  } else {
    const delta = key === 'ArrowDown' ? 1 : -1
    highlight.value = Math.max(0, Math.min(filteredOptions.value.length - 1, highlight.value + delta))
    nextTick(showHighlighted)
  }
}
function pick(opt) {
  emit('update:modelValue', opt.value)
  emit('change', opt.value)
  open.value = false
  triggerRef.value?.focus({ preventScroll: true })
}
function onDocClick(e) {
  if (!open.value) return
  if (triggerRef.value?.contains(e.target) || panelRef.value?.contains(e.target)) return
  open.value = false
}
let scrollTick = null
function closeOnScroll(e) {
  // 面板内部滚动不关闭（支持滚轮浏览选项）
  if (open.value && panelRef.value && e && e.target && panelRef.value.contains(e.target)) return
  if (!open.value) return
  if (scrollTick) return
  // 滚动时让面板跟着 trigger 走，而不是直接关掉。
  // 以前这里无条件 open = false：页面只要有轻微滚动（连「点开那一刻因为聚焦产生的滚动」
  // 都算），面板刚出现就消失，看起来像点了没反应。只有 trigger 滚出视口才真的关闭。
  scrollTick = requestAnimationFrame(() => {
    scrollTick = null
    if (!open.value) return
    const r = triggerRef.value ? triggerRef.value.getBoundingClientRect() : null
    if (!r || r.bottom < 0 || r.top > window.innerHeight) { open.value = false; return }
    updatePos()
  })
}

onMounted(() => {
  document.addEventListener('click', onDocClick, true)
  window.addEventListener('scroll', closeOnScroll, true)
  window.addEventListener('resize', closeOnScroll)
})
onUnmounted(() => {
  document.removeEventListener('click', onDocClick, true)
  window.removeEventListener('scroll', closeOnScroll, true)
  window.removeEventListener('resize', closeOnScroll)
  if (scrollTick) { cancelAnimationFrame(scrollTick); scrollTick = null }
})
</script>

<style>
/* 可搜索下拉：顶部输入框 */
.sb-search-wrap { position: sticky; top: 0; padding: 4px; border-bottom: 1px solid var(--border-color); background: var(--bg-primary); }
.sb-search {
  width: 100%; height: 26px; padding: 0 8px; box-sizing: border-box;
  border: 1px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-family: var(--font-mono); font-size: 11px;
}
.sb-search:focus { outline: none; border-color: var(--accent); }
.sb-wrap { position: relative; display: inline-block; max-width: 100%; }
.sb-trigger {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  height: 28px; padding: 0 6px 0 10px;
  border: 2px solid var(--border-color); background: var(--bg-secondary);
  color: var(--text-primary); font-size: 12px; font-family: inherit;
  cursor: pointer; max-width: 100%;
  transition: background var(--motion-duration-normal), color var(--motion-duration-normal);
}
.sb-trigger:hover, .sb-trigger.open { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.sb-trigger.disabled { opacity: 0.5; cursor: not-allowed; }
.sb-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sb-arrow { width: 18px; height: 18px; flex-shrink: 0; transition: transform var(--motion-duration-fast) var(--motion-easing-ease); }
.sb-trigger.open .sb-arrow { transform: rotate(180deg); }
.sb-panel {
  inset: auto; padding: 0; margin: 0; box-sizing: border-box; overscroll-behavior: contain;
  z-index: 100000; background: var(--bg-primary); color: var(--text-primary);
  border: 2px solid var(--border-color); overflow-y: auto;
  scrollbar-width: none; box-shadow: 0 4px 16px rgba(0,0,0,0.25);
  animation: mt-fade-in var(--motion-duration-fast) var(--motion-easing-ease);
}
.sb-panel::-webkit-scrollbar { display: none; }
.sb-option {
  padding: 6px 10px; font-size: 12px; cursor: pointer; color: var(--text-primary);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  transition: background var(--motion-duration-fast), color var(--motion-duration-fast);
}
.sb-option:hover, .sb-option.highlighted { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.sb-panel:has(.sb-search-wrap) { scroll-padding-top: 36px; }
.sb-option.active { font-weight: 700; }
.sb-empty { padding: 6px 10px; opacity: 0.5; font-size: 12px; color: var(--text-primary); }
</style>
