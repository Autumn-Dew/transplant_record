<template>
  <dialog ref="dialog" class="modal-mask appearance" :aria-label="title"
    @dragover.prevent @drop.prevent="onDrop"
    @click.self="$emit('close')" @cancel.prevent="$emit('close')">
    <section class="preview">
      <div class="preview-bar">
        <strong>实时预览</strong>
        <span :title="caption">{{ caption }}</span>
        <button :aria-pressed="actual" @click="actual = !actual">{{ actual ? '适应宽度' : '原始大小' }}</button>
      </div>
      <div class="viewport" ref="viewport" tabindex="0" aria-label="画布预览">
        <div class="frame" :class="{ picking: custom }" @click="pick"
          :style="{ width: width * scale + 'px', height: height * scale + 'px' }">
          <div inert ref="copy" :style="{ width: width + 'px', transform: 'scale(' + scale + ')' }"></div>
        </div>
      </div>
    </section>
    <section class="edit-popup pd-popup" :class="panelClass">
      <header>
        <strong>{{ title }}</strong>
        <small>{{ editor.failed ? '保存失败' : '更改自动保存' }}</small>
        <button class="toggle-custom" :aria-pressed="custom" @click="custom = !custom">{{ custom ? '返回外观' : '自定义' }}</button>
        <button autofocus @click="$emit('close')">完成</button>
      </header>
      <template v-if="custom">
        <div class="skin-tools">
          <button @click="$emit('import')">导入皮肤</button>
          <button @click="$emit('export')">导出外观</button>
          <button @click="$emit('apply-poster')">套用望海</button>
          <button @click="$emit('download')">下载示例 · Agent</button>
          <BatchGuideButton />
        </div>
        <small class="skin-feedback" role="status">{{ notice || '多套设计用「批量指南」，单套可用「下载示例」。搭配参考图发给 Agent，生成后逐份拖入。' }}</small>
        <CanvasAppearanceEditor :key="editor.key" ref="editorRef" :editor="editor" :canvas="canvas" />
      </template>
      <slot v-else />
    </section>
  </dialog>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import CanvasAppearanceEditor from './CanvasAppearanceEditor.vue'
import BatchGuideButton from './BatchGuideButton.vue'

const props = defineProps({
  title: String, caption: String, panelClass: String, canvas: HTMLElement, editor: Object, notice: String,
})
const emit = defineEmits(['close', 'import', 'export', 'apply-poster', 'download', 'file'])
function onDrop(event) {
  const file = event.dataTransfer?.files[0]
  if (file) emit('file', file)
}
const dialog = ref(null)
const viewport = ref(null)
const copy = ref(null)
const actual = ref(false)
const custom = ref(false)
const editorRef = ref(null)
function pick(event) {
  if (!custom.value) return
  // 只在命中测试期间允许查找预览里的元素，不转发点击或焦点。
  const node = copy.value
  node.inert = false
  node.style.pointerEvents = 'auto'
  try {
    const elements = document.elementsFromPoint(event.clientX, event.clientY)
    editorRef.value.pick(elements.filter(el => node.contains(el)))
  } finally {
    node.inert = true
    node.style.pointerEvents = ''
  }
}
const width = ref(1)
const height = ref(0)
const available = ref(0)
const scale = computed(() => actual.value ? 1 : Math.min(1, available.value / width.value))

// 保持原始画布的排版宽度，避免预览缩放影响测量和导出。
function resize() {
  available.value = viewport.value.clientWidth
  width.value = props.canvas.offsetWidth || 1
  height.value = props.canvas.offsetHeight
}
let frame
function refresh() {
  frame = null
  resize()
  const snapshot = props.canvas.cloneNode(true)
  snapshot.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'))
  snapshot.querySelectorAll('[name]').forEach(el => el.removeAttribute('name'))
  copy.value.replaceChildren(snapshot)
}
const mutations = new MutationObserver(() => {
  if (frame == null) frame = requestAnimationFrame(refresh)
})
// 滚动条会反过来改变可用宽度，下一帧再测量，避免同帧循环布局。
let resizeFrame
const sizes = new ResizeObserver(() => {
  cancelAnimationFrame(resizeFrame)
  resizeFrame = requestAnimationFrame(resize)
})
onMounted(() => {
  dialog.value.showModal()
  refresh()
  sizes.observe(viewport.value)
  sizes.observe(props.canvas)
  mutations.observe(props.canvas, { attributes: true, childList: true, subtree: true, characterData: true })
})
onBeforeUnmount(() => {
  sizes.disconnect()
  mutations.disconnect()
  cancelAnimationFrame(frame)
  cancelAnimationFrame(resizeFrame)
  dialog.value.close()
})
</script>

<style scoped>
.modal-mask.appearance {
  inset: 0; margin: 0; max-width: none; max-height: none; border: 0;
  background: rgba(12,14,18,.72);
  color: var(--text-primary); overflow: hidden;
}
.preview, .appearance .edit-popup {
  background: var(--bg-primary); border: 1px solid var(--border-color);
  min-width: 0; height: 100%; max-height: 100%; padding: 0;
  display: flex; flex-direction: column; overflow: hidden;
}
.preview { flex: 1; }
header, .preview-bar {
  display: flex; gap: 10px; align-items: center; padding: 0 var(--drawer-pad);
  flex: none; min-height: 60px; border-bottom: 1px solid var(--drawer-rule);
}
strong { font-size: 17px; white-space: nowrap; }
small, .preview-bar span {
  opacity: .75; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
button {
  flex: none; margin-left: auto; padding: 6px 14px; font-size: 12px; font-weight: 700;
  color: inherit; background: none; border: 1px solid var(--border-color); cursor: pointer;
}
header button, button:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
header .toggle-custom { background: var(--bg-primary); color: var(--text-primary); }
header .toggle-custom + button { margin-left: 0; }
.frame.picking { cursor: crosshair; }
.skin-tools { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 6px; padding: 12px var(--drawer-pad) 6px; }
.skin-tools button { margin: 0; min-width: 0; min-height: 32px; padding: 5px 2px; }
.skin-feedback { margin: 0 var(--drawer-pad); line-height: 1.6; white-space: normal; flex: none; }
.viewport {
  overflow: auto; flex: 1; border: 16px solid transparent;
  background: var(--bg-secondary); scrollbar-width: thin;
}
.frame { margin: auto; overflow: hidden; box-shadow: 0 2px 12px #0002; }
.frame > div { transform-origin: top left; pointer-events: none; }
.appearance :slotted(.look-scroll) {
  padding: 16px var(--drawer-pad); flex: 1; overflow: auto; scrollbar-width: thin; min-height: 0; scroll-padding: 12px;
}
.appearance :slotted(.look-actions) {
  display: flex; flex-wrap: wrap; gap: 8px; padding: 12px var(--drawer-pad); flex: none;
  border-top: 1px solid var(--drawer-rule); margin: 0; background: var(--bg-secondary);
}
</style>
