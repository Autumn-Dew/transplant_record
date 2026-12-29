<template>
  <div class="custom-look">
    <nav>
      <button v-for="item in sections" :key="item" :aria-pressed="section === item" @click="section = item">{{ item }}</button>
    </nav>
    <div class="custom-body" :key="section">
      <p v-if="section === '部件样式'">点击左侧预览选取同类部件，或从列表中选择。尺寸单位可用 px。</p>
      <p v-else-if="section === '主题配色'">按当前主题保存。点击色块选色，也可输入 #RRGGBBAA 或 rgba 颜色。</p>
      <p v-else>仅替换画布上的固定文案。留空可隐藏文字，点击 ↺ 恢复原文。</p>
      <div v-if="section === '部件样式'" class="target">
        <select v-model="part" aria-label="选择部件" @change="path = ''; single = false">
          <option v-for="(_, name) in parts[kind]" :key="name" :value="name">{{ name }}</option>
        </select>
        <select v-model="pseudo" aria-label="装饰层">
          <option value="">部件本身</option>
          <option value="before">前装饰 · before</option>
          <option value="after">后装饰 · after</option>
        </select>
        <button v-if="path" :aria-pressed="single" @click="single = !single">{{ single ? '仅此位置' : '同类全部' }}</button>
      </div>
      <p v-if="section === '部件样式' && path">{{ single ? '只改选中的位置，换数据后仍按位置应用。' : '当前修改同类部件，点「同类全部」可切换到仅此位置。' }}</p>
      <p v-if="section === '部件样式' && !sample">当前画布没有这个部件，设置会在它出现时生效。</p>
      <div class="fields" :class="{ wide: section === '固定文案' }">
        <div v-for="field in fields" :key="field.key" class="field">
          <label :for="field.key">{{ field.label }}</label>
          <div class="value" :class="{ changed: has(field.key), invalid: invalid[field.key] }">
            <input v-if="field.color" type="color" :aria-label="field.label + '选色'"
              :value="swatch(editor.settings[field.key] || field.hint)"
              @input="set(field, $event.target.value)">
            <input :id="field.key" type="text" maxlength="320" :placeholder="field.hint"
              :list="choices[field.prop] ? 'look-' + field.prop : null"
              :aria-invalid="!!invalid[field.key]" :value="invalid[field.key] ?? editor.settings[field.key] ?? ''"
              @input="set(field, $event.target.value)">
            <button :disabled="!has(field.key) && !invalid[field.key]" :title="'恢复' + field.label" @click="reset(field.key)">↺</button>
          </div>
          <small v-if="invalid[field.key]">格式无效，未应用</small>
        </div>
      </div>
      <datalist v-for="(options, prop) in choices" :key="prop" :id="'look-' + prop">
        <option v-for="option in options" :key="option">{{ option }}</option>
      </datalist>
    </div>
    <footer>
      <span role="status">{{ editor.failed ? '本机存储空间不足，修改仅当前会话有效' : '已自定义 ' + count + ' 项' }}</span>
      <button :disabled="!previous" @click="undo">撤销</button>
      <button :disabled="!count" @click="clear">{{ confirming ? '确认重置全部' : '重置当前皮肤' }}</button>
    </footer>
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { parts, words, palette, properties, variable, validValue } from '@/domain/canvas-appearance.js'

const props = defineProps({ editor: Object, canvas: HTMLElement })
const kind = props.editor.kind
const sections = ['主题配色', '部件样式', '固定文案']
const section = ref(sections[0])
const part = ref('画布')
const pseudo = ref('')
const path = ref('')
const single = ref(false)
const choices = {
  'font-family': ['微软雅黑','黑体','宋体','楷体','仿宋','Arial','Georgia','Consolas','sans-serif','monospace'],
  'font-size': ['10px','12px','14px','16px','18px','20px','24px','28px','32px'],
  'font-weight': ['300','400','500','600','700','800','900'],
  'font-style': ['normal','italic'],
  'text-decoration': ['none','underline','line-through','overline'],
  'border-style': ['none','solid','dashed','dotted','double'],
  'background-image': ['none','linear-gradient(90deg, #152951, #2365ad)','linear-gradient(135deg, #fff, #d8e5fc)'],
}
const invalid = reactive({})
const previous = ref(null)
const confirming = ref(false)
const count = computed(() => Object.keys(props.editor.settings).length)
const has = key => Object.hasOwn(props.editor.settings, key)

function pick(elements) {
  path.value = ''
  single.value = false
  for (const el of elements) {
    const match = Object.entries(parts[kind]).reverse().find(([, selector]) =>
      selector && selector !== '*' && !selector.includes('::') && el.matches(selector))
    if (match) {
      const indices = []
      for (let node = el; node && !node.classList.contains(props.editor.className); node = node.parentElement) {
        indices.unshift(Array.prototype.indexOf.call(node.parentElement.children, node) + 1)
      }
      path.value = indices.join('.')
      part.value = match[0]
      pseudo.value = ''
      section.value = '部件样式'
      return
    }
  }
  part.value = '画布'
  pseudo.value = ''
  section.value = '部件样式'
}
defineExpose({ pick })

const sample = computed(() => {
  if (single.value && path.value) {
    return props.canvas.querySelector(':scope' + path.value.split('.').map(i => ' > :nth-child(' + i + ')').join(''))
  }
  const selector = parts[kind][part.value]
  return selector.trim() && selector !== '*' ? props.canvas.querySelector(selector.replace('::placeholder', '')) : props.canvas
})
const fields = computed(() => {
  const classic = kind === 'price' && !props.canvas.classList.contains('pr-ef')
  if (section.value === '固定文案') {
    return Object.entries(words[kind]).filter(([key]) => kind !== 'price' || !(classic ? ['head','tag','prefix'] : ['name','price','note']).includes(key)).map(([name, label]) => ({ key: 'text/' + name, label, hint: '沿用原文', prop: 'content' }))
  }
  if (section.value === '主题配色') {
    const style = getComputedStyle(props.canvas)
    return Object.entries(palette[kind]).filter(([key]) => !classic || !['texture','lime','accent','accent-2','no-bg','no-fg','ink-soft'].includes(key)).map(([name, label]) => ({
      key: 'color/' + name, prop: 'color', label, color: true,
      hint: style.getPropertyValue(variable(kind, name)).trim() || '默认',
    }))
  }
  const layer = pseudo.value ? '::' + pseudo.value : part.value === '占位提示' ? '::placeholder' : null
  const style = sample.value && getComputedStyle(sample.value, layer)
  return Object.entries(properties).filter(([prop]) => part.value !== '全部文字' || /^(font-|text-|color|letter-)/.test(prop)).filter(([prop]) => prop !== 'content' || pseudo.value)
    .map(([prop, [label, hint]]) => ({
      key: ['part', part.value, pseudo.value, prop].join('/') + (single.value ? '/' + path.value : ''), prop, label,
      color: hint === 'color', hint: hint === 'color' ? style?.getPropertyValue(prop) || '默认' : hint,
    }))
})
const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
function swatch(value) {
  ctx.fillStyle = '#000000'
  ctx.fillStyle = value
  if (ctx.fillStyle.startsWith('#')) return ctx.fillStyle
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillRect(0, 0, 1, 1)
  return '#' + [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('')
}
function change(next) {
  confirming.value = false
  previous.value = props.editor.settings
  props.editor.update(next)
}
function set(field, value) {
  if (value === '' && field.prop !== 'content') return reset(field.key)
  if (!validValue(field.prop, value)) { invalid[field.key] = value; return }
  delete invalid[field.key]
  change({ ...props.editor.settings, [field.key]: value })
}
function reset(key) {
  delete invalid[key]
  if (!has(key)) return
  const next = { ...props.editor.settings }
  delete next[key]
  change(next)
}
function clearDrafts() {
  confirming.value = false
  for (const key of Object.keys(invalid)) delete invalid[key]
}
watch([section, part, pseudo, path, single], clearDrafts)
function undo() {
  clearDrafts()
  props.editor.update(previous.value)
  previous.value = null
}
function clear() {
  if (!confirming.value) { confirming.value = true; return }
  clearDrafts()
  change({})
}
</script>

<style scoped>
.custom-look { flex: 1; min-height: 0; display: flex; flex-direction: column; font-size: 12px; }
nav, footer, .target, .value { display: flex; align-items: center; gap: 8px; }
nav, footer { padding: 12px 16px; border-bottom: 1px solid var(--border-color); }
footer { border-top: 1px solid var(--border-color); border-bottom: 0; }
footer span { margin-right: auto; }
button, select, .value { border: 1px solid var(--border-color); background: var(--bg-primary); color: inherit; }
button, select { font: inherit; cursor: pointer; padding: 7px 10px; }
button:disabled { opacity: .4; cursor: default; }
button:enabled:hover, nav button[aria-pressed=true] { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
nav button, select { min-width: 0; flex: 1; font-weight: 700; }
.custom-body { flex: 1; min-height: 0; overflow-y: auto; padding: 14px 16px 24px; scrollbar-width: thin; }
.custom-body p { margin: 0 0 14px; opacity: .8; line-height: 1.6; }
.target { position: sticky; top: -14px; background: var(--bg-primary); padding: 8px 0 14px; z-index: 1; }
.fields { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 15px; }
.fields.wide { grid-template-columns: minmax(0,1fr); }
label { display: block; font-weight: 600; margin-bottom: 5px; }
.value { gap: 5px; padding-left: 6px; }
.value.changed { box-shadow: inset 3px 0 var(--accent); }
.value.invalid { border-color: #d45542; }
.value:focus-within { outline: 1px solid var(--text-primary); }
.value button { border: 0; padding: 7px; font-size: 15px; }
input[type=text] { flex: 1; min-width: 0; background: transparent; color: inherit; border: 0; outline: none; font-size: 12px; }
input[type=color] { width: 27px; height: 26px; background: transparent; border: none; padding: 0; cursor: pointer; }
</style>
