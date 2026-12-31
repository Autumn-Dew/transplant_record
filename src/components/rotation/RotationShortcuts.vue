<template>
  <dialog ref="drawer" class="modal-mask shortcut-mask" aria-labelledby="rotation-keys-title"
    @cancel.prevent="requestClose" @click.self="requestClose">
    <form class="edit-popup key-drawer" @submit.prevent="submit">
      <header>
        <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14"/>
          <path d="M5 9h2m2 0h2m2 0h2m2 0h2M5 12h2m2 0h2m2 0h2m2 0h2M8 15h8"/></svg>
        <h3 id="rotation-keys-title">排轴快捷键</h3>
        <button type="button" class="icon" autofocus aria-label="关闭快捷键侧栏" @click="requestClose">×</button>
      </header>
      <nav aria-label="快捷键作用范围">
        <button v-for="tab in tabs" :key="tab.id" type="button" :aria-pressed="scope===tab.id"
          :data-scope="tab.id" @click="switchTab(tab.id)">
          {{ tab.name }} <span>{{ tab.names.filter(name=>draft[name]).length }} / {{ tab.names.length }}</span>
        </button>
      </nav>
      <div class="intro">
        <p>{{ scope==='global' ? '排轴页有动作或悬浮窗开启时生效。切到游戏后也能用。' : '只在排轴页生效。编辑文字或打开对话框时暂停响应。' }}</p>
        <p>点击右侧按键框录入{{ scope==='global' ? '组合键或 F1 至 F24' : '单键或组合键' }}，按退格键清除。</p>
      </div>
      <div class="key-tools">
        <DrawerSearch v-model="query" label="搜索当前分组的操作或按键" @submit="focusFirst" />
        <button v-if="issueCount" type="button" class="plain" @click="locateIssue">定位冲突 ({{ issueCount }})</button>
      </div>
      <div class="key-list" ref="list">
        <p v-if="!groups.length">当前范围没有匹配的快捷键</p>
        <section v-for="group in groups" :key="group.title">
          <h4>{{ group.title }}</h4>
          <div class="binding" v-for="[name,label,,tip] in group.items" :key="name" :class="{invalid:issues[name]}">
            <label :for="'binding-'+name">
              <strong>{{ label }}</strong>
              <small v-if="issues[name]" class="danger">{{ issues[name] }}</small>
              <small v-else-if="tip">{{ tip }}</small>
            </label>
            <input readonly :id="'binding-'+name" :data-key="name" :aria-label="label"
              :value="draft[name]" :placeholder="capturing===name?'请按键…':'点击设置'"
              @keydown="record($event,name)" @focus="capturing=name" @blur="capturing=''"/>
            <button type="button" class="icon clear" :disabled="!draft[name]" :aria-label="'清除'+label" title="清除绑定" @click="assign(name,'')">×</button>
          </div>
        </section>
      </div>
      <div class="error" role="alert" v-if="error || problem || message">{{ error || problem || message }}</div>
      <footer>
        <button type="button" class="plain" @click="restore">恢复全部默认</button>
        <span class="modified" v-if="changes">{{ changes }} 项修改</span>
        <button type="button" class="cancel" @click="emit('close')">取消</button>
        <button type="submit" class="save" :disabled="!!problem">保存</button>
      </footer>
    </form>
  </dialog>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import DrawerSearch from '../DrawerSearch.vue'
import { actions, captureShortcut, defaults, labels, pageActions, shortcutGroups, shortcutProblem } from '../../../electron/rotation-shortcuts.mjs'
import { skillBinding } from '../../../electron/rotation-input.mjs'

const props = defineProps({ bindings:Object, unavailable:Array, rows:Array, message:String })
const emit = defineEmits(['save','close'])
const drawer = ref(null)
const list = ref(null)
const tabs = [{id:'global',name:'全局',names:actions},{id:'page',name:'仅排轴页',names:pageActions}]
const scope = ref('global')
const draft = ref({...props.bindings})
const capturing = ref('')
const error = ref('')
const query = ref('')
const groups = computed(() => {
  const term = query.value.trim().toLowerCase()
  return shortcutGroups.filter(g => g.scope === scope.value).map(g => ({
    ...g, items: g.items.filter(([name, label, , tip]) =>
      [g.title, label, tip, draft.value[name]].join(' ').toLowerCase().includes(term)),
  })).filter(g => g.items.length)
})
const changes = computed(()=>Object.keys(defaults).filter(name=>draft.value[name]!==props.bindings[name]).length)
const problem = computed(()=>shortcutProblem(draft.value))
const skills = computed(()=>props.rows.map(row=>({...skillBinding(row.key),label:row.actor+' · '+row.skill})))
const issues = computed(()=>{
  const result = {}
  const used = new Map()
  for (const [name,value] of Object.entries(draft.value)) {
    if (!value) continue
    if (props.unavailable.includes(name) && value===props.bindings[name]) result[name]='系统未能注册，请更换按键'
    if (actions.includes(name)) {
      const key = skillBinding(value)
      const skill = key && skills.value.find(b=>b.vk===key.vk && b.mask===key.mask)
      if (skill) result[name]='与技能「'+skill.label+'」冲突'
    }
    if (value==='Alt+P') result[name]='主窗口已占用'
    if (used.has(value)) {
      const other = used.get(value)
      result[other]='与「'+labels[name]+'」重复'
      result[name]='与「'+labels[other]+'」重复'
    }
    used.set(value,name)
  }
  return result
})
const issueCount = computed(() => Object.keys(issues.value).length)
onMounted(()=>drawer.value.showModal())
function requestClose() {
  if (!changes.value || window.confirm('快捷键尚未保存，放弃本次修改？')) emit('close')
}
function focusFirst() {
  list.value.querySelector('input')?.focus()
}
function locateIssue() {
  const name = Object.keys(issues.value)[0]
  if (!name) return
  switchTab(actions.includes(name) ? 'global' : 'page')
  nextTick(() => {
    const key = list.value.querySelector('[data-key="' + name + '"]')
    key?.focus()
    key?.scrollIntoView({ block: 'center' })
  })
}
function switchTab(value) {
  query.value = ''
  scope.value = value
  error.value = ''
  list.value.scrollTop = 0
}
function assign(name,value) {
  error.value = ''
  draft.value[name] = value
}
function record(event,name) {
  if (event.code==='Escape' || (event.code==='Tab' && !event.ctrlKey && !event.altKey)) return
  event.preventDefault()
  if (event.repeat || event.isComposing) return
  try {
    const clear = !event.ctrlKey && !event.altKey && !event.shiftKey &&
      (event.code==='Backspace' || (scope.value==='global' && event.code==='Delete'))
    const key = clear ? '' : captureShortcut(event,scope.value==='page')
    if (key!=null) assign(name,key)
  } catch (e) { error.value = e.message }
}
function restore() {
  error.value = ''
  draft.value = {...defaults}
}
function submit() {
  if (!problem.value) emit('save',{...draft.value})
}
</script>

<style scoped>
.shortcut-mask{inset:0;margin:0;max-height:none;max-width:none;overflow:hidden;border:0}
.shortcut-mask::backdrop{background:transparent}
.shortcut-mask .edit-popup.key-drawer{padding:0;display:flex;flex-direction:column;overflow:hidden;max-height:100%;background:var(--surface-raised);color:var(--text-primary);font-size:13px}
.shortcut-mask .edit-popup.key-drawer::before{content:none}
*{box-sizing:border-box}
button,input{font:inherit;color:inherit;border:1px solid var(--soft);background:var(--surface-raised);height:32px}
button{padding-inline:14px;cursor:pointer}
button:enabled:hover{background:var(--btn-hover-bg);color:var(--btn-hover-text)}
button:disabled{cursor:default;opacity:.34}
button:focus-visible,input:focus{outline:2px solid var(--accent);outline-offset:1px}
header,footer,nav,nav button{display:flex;align-items:center;gap:10px;flex:none}
header,footer{background:var(--bg-secondary);padding:12px var(--drawer-pad);min-height:60px}
header{border-bottom:1px solid var(--soft)}
header svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.6}
h3{font-size:17px;letter-spacing:.04em;margin:0;flex:1}
.icon{width:32px;padding:0;font:20px/1 Arial,sans-serif;border:0;background:transparent}
nav{margin:0 var(--drawer-pad);gap:22px;border-bottom:1px solid var(--soft)}
nav button{font-weight:600;height:48px;background:none;border:0;padding:0 2px;border-bottom:3px solid transparent}
nav button[aria-pressed=true]{border-color:var(--accent);color:var(--text-primary)}
nav button span,.modified{font:12px var(--font-mono);opacity:.75}
.intro{padding:12px var(--drawer-pad);font-size:12px;line-height:1.65}
p{margin:0}
.intro p+p{opacity:.78}
.key-tools{display:flex;gap:8px;padding:0 var(--drawer-pad) 12px}
.key-list{flex:1;min-height:0;padding:0 var(--drawer-pad) 16px;overflow:auto;scrollbar-width:thin;scroll-padding-block:46px}
section+section{margin-top:14px}
.key-drawer .key-list h4{position:sticky;top:0;z-index:1;margin:0 0 4px;background:var(--drawer-tint);border-left:3px solid var(--accent);padding:7px 10px;font-size:14px;letter-spacing:.03em}
.binding{display:grid;grid-template-columns:minmax(0,1fr) minmax(156px,36%) 30px;align-items:center;gap:8px;padding:9px 0 9px 12px;border-bottom:1px solid var(--soft)}
.binding:focus-within{background:var(--bg-secondary)}
.binding label{display:grid;gap:4px;cursor:pointer;overflow-wrap:anywhere}
.binding strong{font-weight:600}
.binding small{font-size:12px;opacity:.72}
.binding input{width:100%;min-width:0;text-align:center;font:600 13px var(--font-mono);cursor:pointer;background:var(--bg-secondary)}
.binding input:focus{background:var(--surface-raised)}
.binding input::placeholder{font-weight:400;font-size:12px}
.binding .danger,.error{color:var(--warn);opacity:1}
.binding.invalid input{border-color:var(--warn)}
.clear{font-size:16px}
.error{border-top:1px solid var(--soft);padding:10px 22px}
footer{border-top:1px solid var(--soft)}
.plain{border:0;background:none;padding:0}
.cancel{margin-left:auto;border-color:var(--rule-strong)}
.save{min-width:80px;background:var(--accent);color:var(--accent-ink);border-color:var(--accent);font-weight:700}
</style>
