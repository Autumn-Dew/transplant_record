<template>
  <!-- 空值只显示占位，不装成按钮（避免点到一个没有内容的可点区域） -->
  <span v-if="!value" class="cf-empty">{{ emptyText }}</span>
  <button
    v-else
    type="button"
    class="cf"
    :class="{ 'cf-mono': mono, 'cf-copied': state === 'ok', 'cf-failed': state === 'fail', 'cf-wrap': wrap }"
    :title="title"
    @click.stop="doCopy"
  ><span class="cf-value" :class="{ 'cf-mask': masked }">{{ shown }}</span></button>
</template>

<script setup>
import { ref, computed } from 'vue'
import { copyText } from '@/utils/clipboard.js'

const props = defineProps({
  // 真正复制进剪贴板的文本（账号 / 密码等要复制**完整值**，不是掩码）
  value: { type: [String, Number], default: '' },
  // 界面上显示的样子（默认与 value 相同；账号 / 密码传掩码文本）
  text: { type: String, default: '' },
  // 提示里用的字段名：'账号已复制' / '密码复制失败'
  label: { type: String, default: '' },
  mono: { type: Boolean, default: false },
  masked: { type: Boolean, default: false },
  // 备注这类长文本允许换行（默认单行截断，保证字段行高度一致）
  wrap: { type: Boolean, default: false },
  emptyText: { type: String, default: '—' },
})

const state = ref('')   // '' | 'ok' | 'fail'
let timer = null

const shown = computed(() => {
  const t = props.text || ''
  return t || String(props.value == null ? '' : props.value)
})
const name = computed(() => props.label || '内容')
const title = computed(() => `点击复制${name.value}`)

async function doCopy() {
  const ok = await copyText(String(props.value == null ? '' : props.value))
  state.value = ok ? 'ok' : 'fail'
  if (timer) clearTimeout(timer)
  // 反馈只停留一小会儿：账号密码这类字段长期挂着「已复制」容易让人分心
  timer = setTimeout(() => { state.value = '' }, 1600)
}
</script>

<style scoped>
.cf-empty { opacity: 0.5; }
.cf {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 0;
  max-width: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.cf-mono { font-family: var(--font-mono); }
.cf-value {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-bottom: 1px dashed transparent;
  transition: border-color var(--motion-duration-fast, 120ms) ease, color var(--motion-duration-fast, 120ms) ease;
}
/* 掩码（账号 / 密码）：等宽 + 字距，让 * 不被挤在一起 */
.cf-mask { letter-spacing: 1px; }
.cf:hover .cf-value,
.cf:focus-visible .cf-value { border-bottom-color: currentColor; }
.cf:focus-visible { outline: none; }
/* 反馈挂在右侧、绝对定位：不撑开字段行，鼠标移开就消失 */
.cf::after {
  content: '点击复制';
  position: absolute;
  left: calc(100% + 8px);
  top: 50%;
  transform: translateY(-50%);
  font-family: var(--font-mono);
  font-size: 10px;
  letter-spacing: 0.5px;
  white-space: nowrap;
  color: var(--accent);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--motion-duration-fast, 120ms) ease;
}
.cf:hover::after,
.cf:focus-visible::after { opacity: 0.7; }
.cf-copied::after,
.cf-failed::after { opacity: 1; content: '已复制'; }
.cf-failed::after { content: '复制失败'; color: #d9534f; }
.cf-copied .cf-value { color: var(--accent); }
/* 长文本换行：提示会压在字上，这里只保留下划线 + 变色的反馈 */
.cf-wrap { display: flex; }
.cf-wrap .cf-value { white-space: normal; word-break: break-all; }
.cf-wrap::after { content: none; }
</style>
