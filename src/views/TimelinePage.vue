<template>
  <div class="local-music timeline-page" :class="{ entered }">
    <div class="local-header">
      <div>
        <h2>排轴器</h2>
        <SelectBox v-if="game" class="game-picker" :options="games.map(g=>({value:g.id,label:g.name}))"
          :model-value="gameId" :searchable="games.length>6" @update:model-value="chooseGame" />
      </div>
      <div class="tools" v-if="game">
        <button class="btn key-settings" :class="{danger:unavailable.length}" @click="editKeys">
          快捷键{{ unavailable.length ? ' · '+unavailable.length+' 项不可用' : '' }}
        </button>
        <input type="file" ref="fileInput" hidden accept=".json,application/json" @change="loadFile" />
        <template v-if="floating">
          <button class="btn square visibility" :aria-label="hidden ? '显示悬浮窗' : '隐藏悬浮窗'"
            :title="hidden ? '显示悬浮窗' : '隐藏悬浮窗'" @click="toggleVisibility">
            <svg viewBox="0 0 20 20"><path d="M1 10Q10-3 19 10Q10 23 1 10Z"/><circle cx="10" cy="10" r="3"/><path v-if="hidden" d="M2 2l16 16"/></svg>
          </button>
          <button class="btn square overlay-options" aria-label="悬浮窗设置" title="悬浮窗设置"
            :aria-expanded="showOverlayTools" :class="{active:showOverlayTools}" @click="showOverlayTools=!showOverlayTools">
            <svg viewBox="0 0 20 20"><path d="M2 6h4m4 0h8M2 14h8m4 0h4"/><circle cx="8" cy="6" r="2"/><circle cx="12" cy="14" r="2"/></svg>
          </button>
        </template>
        <button class="btn primary" :disabled="busy || (!floating && !total)" @click="toggleOverlay">
          <svg viewBox="0 0 20 20"><rect x="1.5" y="3" width="17" height="14"/><path d="M9 9h7v5H9z"/></svg>
          {{ floating ? '关闭悬浮窗' : '打开悬浮窗' }}
        </button>
      </div>
    </div>
    <div class="no-game" v-if="!game">
      <h3>暂无启用的游戏</h3>
      <button class="btn primary" @click="navigate('admin')">前往数据管理</button>
    </div>

    <template v-else>
      <div v-if="floating && showOverlayTools" class="overlay-settings">
        <button class="btn" :class="{ active:rotations.locked }" @click="lock">
          {{ rotations.locked ? '解除穿透' : '锁定穿透' }}
        </button>
        <select class="speed" aria-label="悬浮窗布局" :value="rotations.mode" @change="settings({ mode:$event.target.value })">
          <option value="single">窄幅滚动</option>
          <option value="compact">标准滚动</option>
          <option value="detail">详细滚动</option>
        </select>
        <label>底色 <input type="range" min="30" max="100" step="5" :value="rotations.opacity"
          @input="settings({ opacity: +$event.target.value })" /> {{ rotations.opacity }}%</label>
        <label>每秒 <input type="range" min="60" max="200" step="4" :value="rotations.scale"
          @input="settings({ scale: +$event.target.value })" /> {{ rotations.scale }} px</label>
        <label title="拖动时靠近屏幕中线，松手自动对齐。设为 0 关闭吸附。">吸附
          <input type="number" min="0" max="64" step="1" aria-label="吸附距离" :value="rotations.snap" @change="setSnap" /> px
        </label>
      </div>
      <div class="workspace">
        <aside class="library" aria-label="角色与技能">
          <div class="bar">
            <h3>角色与技能</h3>
            <button v-if="doc.actors.length" class="btn small" @click="openActor()">＋ 角色</button>
          </div>
          <div class="catalog">
            <div v-if="!doc.actors.length" class="lib-empty">
              <button class="btn" @click="openActor()">＋ 添加角色</button>
            </div>
            <input v-if="doc.actors.length>3" class="filter" v-model="filter" type="search"
              aria-label="筛选角色或技能" placeholder="搜索角色或技能" />
            <div v-for="actor in filtered" :key="actor.id" class="actor" :style="{ '--role':actor.color }">
              <div class="actor-head">
                <button class="text role" :title="'编辑角色 · '+actor.name" @click="openActor(actor)">
                  <i></i><b>{{ actor.name }}</b>
                  <svg viewBox="0 0 20 20"><path d="M4 13 14 3l3 3L7 16l-4 1ZM12 5l3 3"/></svg>
                </button>
                <button v-if="actor.skills.length" class="text add-skill" @click="openSkill(actor)">＋ 技能</button>
              </div>
              <div class="skill" v-for="skill in actor.skills" :key="skill.id">
                <button class="text append" draggable="true" :title="'点击追加到末尾，或拖到 '+actor.name+' 的轨道'"
                  @dragstart="startSkillDrag($event,skill)" @dragend="draggingSkill=null" @click="append(skill)">
                  <kbd v-if="skill.key">{{ skill.key }}</kbd>
                  <b>{{ skill.name }}</b><span>{{ skill.duration }}s</span>
                </button>
                <button class="text edit-skill" @click="openSkill(actor,skill)" :aria-label="'编辑技能 '+skill.name" title="编辑技能">•••</button>
              </div>
              <button v-if="!actor.skills.length" class="text first-skill" @click="openSkill(actor)">添加第一个技能</button>
            </div>
            <p v-if="doc.actors.length && !filtered.length" class="tip">没有匹配的角色或技能</p>
          </div>
        </aside>

        <main class="editor" aria-label="时间轴编辑器">
          <div class="bar plan-bar">
            <PlanTabs :plans="doc.plans" :active="plan.id" :can-export="!!rows.length"
              @select="choosePlan" @action="planAction"/>
            <div class="spacer"></div>
            <button class="text square" title="撤销" aria-label="撤销" :disabled="!past.length" @click="undo">
              <svg viewBox="0 0 20 20"><path d="M8 4 3 9l5 5M3 9h9q5 0 5 7"/></svg>
            </button>
            <button class="text square" title="重做" aria-label="重做" :disabled="!future.length" @click="redo">
              <svg viewBox="0 0 20 20"><path d="m12 4 5 5-5 5m5-5H8q-5 0-5 7"/></svg>
            </button>
          </div>
          <div id="rotation-editor" role="tabpanel" :aria-labelledby="'plan-'+plan.id" class="plan-body">
            <div v-if="doc.actors.length" class="transport">
              <button class="btn square" title="复位" aria-label="复位" :disabled="!total" @click="stop">
                <svg viewBox="0 0 20 20"><path d="M4 3v14M16 4 7 10l9 6z" fill="currentColor"/></svg>
              </button>
              <button class="btn primary play" title="播放或暂停" :disabled="!total" @click="toggle">
                <svg viewBox="0 0 20 20"><path :d="playing?'M5 4h3v12H5zM12 4h3v12h-3z':'M5 3l12 7-12 7z'" fill="currentColor"/></svg>
                {{ playing ? '暂停' : time>=total && total ? '重播' : '播放' }}
              </button>
              <div class="timer" aria-label="当前时间和总时长"><b>{{ formatTime(time) }}</b> / {{ formatTime(total) }}</div>
              <button class="btn" :class="{active:clock.loop}" :aria-pressed="clock.loop" @click="transport({loop:!clock.loop})">循环</button>
              <span v-if="byKey" class="step-count">{{ stepNumber }} / {{ stepTimes.length }} 步</span>
              <select v-else class="speed" aria-label="播放速度" :value="clock.rate" @change="transport({rate:+$event.target.value})">
                <option v-for="s in rates" :key="s" :value="s">{{ s }}×</option>
              </select>
              <select class="speed detect" aria-label="按键检测" :value="clock.input" :disabled="!total"
                title="按键推进会等当前步骤的技能键全部按对，才进入下一步" @change="changeInput">
                <option value="off">检测关闭</option>
                <option value="feedback">仅检测对错</option>
                <option value="step">按键推进</option>
              </select>
              <div class="spacer"></div>
              <label class="zoom">缩放<input v-model.number="unit" type="range" min="18" max="160" step="2" /></label>
              <button class="text" @click="fit">适应</button>
            </div>

            <div v-if="!doc.actors.length" class="intro">
              <svg viewBox="0 0 420 116" class="sample" aria-hidden="true">
                <path d="M10 18h400M10 50h400M10 82h400M10 114h400" opacity=".15"/>
                <path v-for="n in 10" :key="n" :d="'M'+(n*40)+' 10v104'" opacity=".13"/>
                <g stroke="none" v-for="(bar,i) in [[20,24,55],[144,24,72],[80,56,60],[240,56,72],[180,88,54],[273,88,103]]"
                  :key="i" :fill="colors[(bar[1]-24)/32]">
                  <rect :x="bar[0]" :y="bar[1]" :width="bar[2]" height="20" opacity=".23"/>
                  <rect :x="bar[0]" :y="bar[1]" width="4" height="20"/>
                </g>
                <path d="M158 6H172L165 16Z M165 12V115" fill="#e44e56" stroke="#e44e56"/>
              </svg>
              <button class="btn" @click="loadExample">载入示例排轴</button>
            </div>
            <TimelineBoard v-else ref="board" :key="plan.id" :actors="doc.actors" :rows="rows" :unit="unit"
              :time="time" :total="total" :playing="playing" :by-key="byKey" :selected-id="selectedId" :dragging-skill="draggingSkill"
              @actor="openActor" @select="selectedId=$event" @pause="pause"
              @change="changeStep" @seek="seek" @drop="append"/>
            <div class="inspector" v-if="selected && !playing" :key="selected.id">
              <div class="selection" :style="{ '--role':selected.color }" :title="selected.actor+' · '+selected.skill">
                <strong>{{ selected.actor }} {{ selected.key }}</strong>
                <span>{{ selected.skill }}</span>
              </div>
              <label>开始 / 秒<input type="number" step=".1" min="0" :value="selected.at" @change="adjust('at',$event)" /></label>
              <label>时长 / 秒<input type="number" step=".1" min=".1" :value="selected.duration" @change="adjust('duration',$event)" /></label>
              <label class="note">提示<input :value="selected.note" maxlength="100" placeholder="悬浮窗备注" @change="adjust('note',$event)" /></label>
              <button class="btn small" @click="repeatStep">复制</button>
              <button class="text danger" @click="removeStep(selected)">移除</button>
              <button class="text square" aria-label="取消选择" title="取消选择" @click="selectedId=''">
                <svg viewBox="0 0 20 20"><path d="m4 4 12 12M4 16 16 4"/></svg>
              </button>
            </div>
            <SkillCues v-if="playing" :rows="rows" :time="time" :total="total" :loop="clock.loop" :feedback="feedback" :by-key="byKey"/>
          </div>
        </main>
      </div>
    </template>
    <RotationShortcuts v-if="editingKeys" :bindings="rotations.keys" :unavailable="unavailable" :rows="rows"
      :message="message" @close="closeKeys" @save="saveKeys" />
    <div class="notice" role="status" v-if="message && !dialog && !editingKeys">{{ message }}</div>
    <dialog class="edit-dialog" ref="popup" @cancel.prevent="dismiss" @click.self="dismiss" aria-labelledby="edit-heading">
      <form v-if="dialog" @submit.prevent="submit">
        <h3 id="edit-heading">{{ dialog.title }}</h3>
        <template v-if="dialog.mode==='remove'">
          <p>{{ dialog.detail }}</p>
        </template>
        <template v-else>
          <label>名称<input v-model.trim="dialog.name" maxlength="32" required autofocus /></label>
          <label v-if="dialog.kind==='actor'">轨道颜色
            <span class="colors">
              <button type="button" v-for="(color,i) in colors" :key="color" :aria-label="'配色 '+(i+1)"
                :style="{background:color}" :aria-pressed="dialog.color===color" @click="dialog.color=color"></button>
              <input type="color" v-model="dialog.color" aria-label="自定义轨道颜色"/>
            </span>
          </label>
          <label v-if="dialog.kind==='actor' && doc.actors.length">轨道顺序（本游戏共用）
            <select class="speed" v-model.number="dialog.order">
              <option v-for="n in doc.actors.length+(dialog.id?0:1)" :key="n" :value="n-1">第 {{ n }} 行</option>
            </select>
          </label>
          <label v-if="dialog.kind==='actor' && !dialog.id">首个技能（选填）<input v-model.trim="dialog.skill" maxlength="32" placeholder="例如 普攻"/></label>
          <div class="pair" v-if="dialog.kind==='skill'||dialog.skill">
            <label>按键提示<input v-model.trim="dialog.key" maxlength="24" placeholder="例如 Shift + E" /></label>
            <label>默认时长 / 秒<input type="number" min=".1" max="3600" step=".1" v-model.number="dialog.duration" required /></label>
          </div>
          <p v-if="(dialog.kind==='skill'||dialog.skill) && dialog.key && !skillBinding(dialog.key)">该写法只显示提示。检测支持字母、数字、方向键、功能键、鼠标左右键及组合键。</p>
          <p v-if="dialog.kind==='skill' && dialog.id">修改默认时长只影响新加入的动作。</p>
        </template>
        <p v-if="message" role="alert" class="danger">{{ message }}</p>
        <footer>
          <button v-if="dialog.id && dialog.mode!=='remove'" class="text danger" type="button" @click="confirmRemoval()">删除</button>
          <div class="spacer"></div>
          <button class="btn" type="button" @click="dismiss">取消</button>
          <button class="btn primary" type="submit">{{ dialog.mode==='remove'?'确认删除':'保存' }}</button>
        </footer>
      </form>
    </dialog>
  </div>
</template>

<script setup>
import { computed, inject, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import SelectBox from '@/components/SelectBox.vue'
import PlanTabs from '@/components/rotation/PlanTabs.vue'
import RotationShortcuts from '@/components/rotation/RotationShortcuts.vue'
import TimelineBoard from '@/components/rotation/TimelineBoard.vue'
import SkillCues from '@/components/rotation/SkillCues.vue'
import { colors, uid, place, tick, formatTime, example, newPlan, importPlan, exportPlan } from '@/domain/rotation.js'
import { rotations, rotationReset } from '@/data/rotations.js'
import { keyFromEvent, pageActions, rates } from '../../electron/rotation-shortcuts.mjs'
import { skillBinding } from '../../electron/rotation-input.mjs'
import { useRotation } from '@/composables/useRotation.js'
import { usePageEnter } from '@/composables/usePageEnter.js'

const { entered } = usePageEnter()
const activeTab = inject('activeTab')
const navigate = inject('navigateTo')
const visible = computed(() => activeTab.value === 'timeline')
const dialog = ref(null)
const editingKeys = ref(false)
const editing = computed(()=>editingKeys.value || !!dialog.value)
const { games, game, gameId, chooseGame, doc, plan, choosePlan, rows, total, time, clock, playing,
  seek, pause, toggle, stop, transport, selectedId, selected, edit, past, future, undo, redo, notify,
  message, settings, lock, floating, busy, unavailable, toggleOverlay, hidden, toggleVisibility,
  setInput, byKey, stepNumber, stepTimes, feedback } = useRotation(visible,editing)
const showOverlayTools = ref(false)
watch(floating, open => { if (!open) showOverlayTools.value = false })
const filter = ref('')
const filtered = computed(() => {
  const term = filter.value.trim().toLowerCase()
  return doc.value.actors.filter(a => !term || a.name.toLowerCase().includes(term) ||
    a.skills.some(s => s.name.toLowerCase().includes(term)))
})
const board = ref(null)
const unit = ref(66)
const fileInput = ref(null)
const popup = ref(null)
const draggingSkill = shallowRef(null)
watch([gameId,rotationReset], () => {
  filter.value = ''
  draggingSkill.value = null
  closeKeys()
  dismiss()
})
watch(visible, v => {
  if (v) nextTick(() => board.value?.reveal(time.value))
  else {
    closeKeys()
    if (!floating.value) pause()
  }
})
watch(() => doc.value.actors.length, n => { if (n <= 3) filter.value = '' })

function fit() {
  const width = board.value?.$el.clientWidth
  if (width && total.value) unit.value = Math.max(18,Math.min(160,2*Math.floor((width-154)/total.value/2)))
}
function setSnap(event) {
  const value = event.target.valueAsNumber
  if (Number.isFinite(value)) settings({snap:Math.min(64,Math.max(0,Math.round(value)))})
  event.target.value = rotations.value.snap
}
function changeInput(event) {
  setInput(event.target.value)
  event.target.value = clock.value.input
  event.target.blur()
}
function startSkillDrag(event, skill) {
  draggingSkill.value = skill
  event.dataTransfer.effectAllowed = 'copy'
  event.dataTransfer.setData('text/plain', skill.name)
}
function changeStep(step) {
  const ok = edit((copy, current) => { place(copy, current, step) })
  if (ok) {
    selectedId.value = step.id
    nextTick(() => board.value?.reveal(step.at))
  }
  return ok
}
function append(skill, at=total.value) {
  changeStep({ id:uid(), skillId:skill.id, at, duration:skill.duration, note:'' })
}
function repeatStep() {
  changeStep({ ...selected.value, id:uid(), at:total.value })
}
function removeStep(step) {
  if (edit((_, current) => { current.steps = current.steps.filter(s => s.id !== step.id) })) selectedId.value = ''
}
function adjust(field, event) {
  const el = event.target
  const value = field === 'note' ? el.value : el.valueAsNumber
  if (!changeStep({ ...selected.value, [field]:value })) el.value = selected.value[field]
}
function loadExample() {
  if (doc.value.actors.length) return
  const sample = example(gameId.value)
  if (edit((copy, current) => {
    copy.actors = sample.actors
    current.steps = sample.plans[0].steps
    if (copy.plans.length===1 && current.name==='排轴 01') current.name = sample.plans[0].name
  })) nextTick(fit)
}

function show(config) {
  pause()
  message.value = ''
  dialog.value = config
  nextTick(() => {
    popup.value.showModal()
    popup.value.querySelector('input')?.select()
  })
}
function editKeys() {
  pause()
  message.value = ''
  editingKeys.value = true
}
function closeKeys() {
  if (!editingKeys.value) return
  editingKeys.value = false
  message.value = ''
}
function saveKeys(keys) {
  if (settings({keys})) closeKeys()
}
function dismiss() {
  popup.value?.close()
  dialog.value = null
  message.value = ''
}
function openActor(actor) {
  show({ kind:'actor', id:actor?.id, title:actor?'编辑角色':'添加角色', name:actor?.name || '',
    order:actor ? doc.value.actors.indexOf(actor) : doc.value.actors.length,
    color:actor?.color || colors[doc.value.actors.length%colors.length], skill:'', key:'', duration:1.5 })
}
function openSkill(actor, skill) {
  show({ kind:'skill', id:skill?.id, title:actor.name + (skill?' · 编辑技能':' · 添加技能'), actor:actor.id,
    name:skill?.name || '', key:skill?.key || '', duration:skill?.duration || 1.5 })
}
function planAction(mode) {
  if (mode==='import') return fileInput.value.click()
  if (mode==='export') return download()
  if (mode==='remove') return confirmRemoval({kind:'plan',id:plan.value.id,name:plan.value.name})
  const titles = { new:'新建排轴', copy:'复制排轴', rename:'重命名排轴' }
  const names = new Set(doc.value.plans.map(p=>p.name))
  let name = plan.value.name
  if (mode==='new') {
    let i = 1
    do { name = '排轴 '+String(i++).padStart(2,'0') } while (names.has(name))
  } else if (mode==='copy') {
    const base = name.slice(0,24)+' 副本'
    name = base
    let i = 2
    while (names.has(name)) name = base+' '+i++
  }
  show({ kind:'plan', id:mode==='rename'?plan.value.id:null, title:titles[mode], mode, name })
}
function confirmRemoval(d = dialog.value) {
  let detail
  if (d.kind==='plan') detail = '将移除本套排轴的全部动作，保留角色与技能库。'
  else {
    const ids = d.kind==='skill' ? [d.id] : doc.value.actors.find(a=>a.id===d.id).skills.map(s=>s.id)
    const affected = doc.value.plans.flatMap(p => p.steps.filter(s=>ids.includes(s.skillId))).length
    detail = '这会同时移除该游戏全部排轴中相关的 '+affected+' 个动作。'
  }
  const config = { ...d, mode:'remove', title:'删除「'+d.name+'」？', detail }
  if (dialog.value) dialog.value = config
  else show(config)
}
function removeItem(copy,d) {
  if (d.kind==='plan') {
    const index = copy.plans.findIndex(p => p.id === d.id)
    copy.plans.splice(index,1)
    if (!copy.plans.length) copy.plans.push(newPlan('排轴 01'))
    copy.active = copy.plans[Math.min(index,copy.plans.length-1)].id
  } else {
    if (d.kind==='actor') copy.actors = copy.actors.filter(a=>a.id!==d.id)
    else {
      const actor = copy.actors.find(a=>a.id===d.actor)
      actor.skills = actor.skills.filter(s=>s.id!==d.id)
    }
    const live = new Set(copy.actors.flatMap(a=>a.skills.map(s=>s.id)))
    for (const p of copy.plans) p.steps = p.steps.filter(s=>live.has(s.skillId))
  }
}
function submit() {
  const d = dialog.value
  const ok = edit((copy,current) => {
    if (d.mode==='remove') return removeItem(copy,d)
    const name = d.name.trim()
    if (!name) throw new Error('请输入名称')
    const duplicate = list => list.some(item => item.name===name && item.id!==d.id)
    const skill = () => ({ id:d.id || uid(), name:d.skill || name, key:d.key, duration:tick(d.duration) })
    if (d.kind==='plan') {
      if (duplicate(copy.plans)) throw new Error('排轴名称已存在')
      if (d.id) current.name = name
      else {
        const added = newPlan(name)
        if (d.mode==='copy') added.steps = current.steps.map(s => ({ ...s, id:uid() }))
        copy.plans.push(added)
        copy.active = added.id
      }
    } else if (d.kind==='actor') {
      if (duplicate(copy.actors)) throw new Error('已有同名角色')
      const actor = d.id ? copy.actors.splice(copy.actors.findIndex(a=>a.id===d.id),1)[0]
        : { id:uid(), skills:d.skill?[skill()]:[] }
      copy.actors.splice(d.order,0,{...actor,name,color:d.color})
    } else {
      const list = copy.actors.find(a=>a.id===d.actor).skills
      if (list.some(s=>s.name===name && s.key===d.key && s.id!==d.id)) throw new Error('技能名称和按键重复')
      if (d.id) Object.assign(list.find(s=>s.id===d.id),skill())
      else list.push(skill())
    }
  })
  if (ok) { filter.value = ''; dismiss() }
}

async function loadFile(event) {
  const file = event.target.files[0]
  event.target.value = ''
  if (!file) return
  const target = gameId.value
  try {
    if (file.size > 2*1024*1024) throw new Error('导入文件不能超过 2 MB')
    const input = JSON.parse(await file.text())
    if (target !== gameId.value) return notify('游戏已切换，请重新导入')
    if (edit(copy => importPlan(copy,input))) { notify('已将排轴添加到'+game.value.name); nextTick(fit) }
  } catch (e) { notify(e instanceof SyntaxError?'文件不是有效的 JSON':e.message) }
}
function download() {
  const data = JSON.stringify(exportPlan(doc.value,plan.value),null,2)
  const url = URL.createObjectURL(new Blob([data], {type:'application/json'}))
  const link = document.createElement('a')
  link.href = url
  link.download = (game.value.name+'-'+plan.value.name+'.json').replace(/[\\/:*?"<>|]/g,'_')
  link.click()
  setTimeout(() => URL.revokeObjectURL(url),2000)
}
const skillKeys = computed(() => new Set(rows.value.map(row=>skillBinding(row.key)?.vk).filter(Boolean)))
function nudge(field,delta) {
  const row = selected.value
  if (row) changeStep({...row, [field]:tick(row[field]+delta)})
}
const pageCommands = {
  play:toggle, undo, redo, redoAlt:redo,
  addActor:()=>openActor(), newPlan:()=>planAction('new'), fit,
  zoomIn:()=>{unit.value=Math.min(160,unit.value+6)},
  zoomOut:()=>{unit.value=Math.max(18,unit.value-6)},
  earlier:()=>nudge('at',-.1), later:()=>nudge('at',.1),
  shorten:()=>nudge('duration',-.1), extend:()=>nudge('duration',.1),
  duplicate:()=>{if (selected.value) repeatStep()},
  remove:()=>{if (selected.value) removeStep(selected.value)},
}
const repeatable = new Set(['earlier','later','shorten','extend','zoomIn','zoomOut'])
function onKey(e) {
  if (!visible.value || editing.value || e.isComposing || e.target.closest('input,textarea,select,[contenteditable]')) return
  if (byKey.value && playing.value) {
    const key = skillBinding(e.code.replace(/^(Key|Digit|Arrow)/,''))
    if (key && skillKeys.value.has(key.vk)) {
      // 由桌面端确认技能，避免同一次空格暂停播放、方向键编辑轨道或回车触发按钮。
      e.preventDefault()
      e.stopPropagation()
      return
    }
  }
  if (!game.value || e.defaultPrevented || document.querySelector('#plan-actions:popover-open')) return
  if (e.target.closest('[role=tab]') && ['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return
  const key = keyFromEvent(e)
  if (!key || (['Space','Enter'].includes(key) && e.target.closest('button:not(.block)'))) return
  const action = pageActions.find(name=>rotations.value.keys[name]===key)
  if (!action) return
  e.preventDefault()
  e.stopPropagation()
  if (!e.repeat || repeatable.has(action)) pageCommands[action]()
}
onMounted(()=>window.addEventListener('keydown',onKey,true))
onUnmounted(()=>window.removeEventListener('keydown',onKey,true))
</script>

<style scoped>
.timeline-page{--soft:var(--rule-soft,color-mix(in srgb,var(--text-primary) 15%,transparent));--paper:var(--surface-raised,var(--bg-secondary));display:flex;flex-direction:column;position:relative;font-size:13px}
.timeline-page *{box-sizing:border-box}
h3,p{margin:0}
h3{font-size:15px;letter-spacing:.6px}
.tools,.bar,.transport,.inspector,.overlay-settings,footer,.actor-head,.colors,.pair,.zoom{display:flex;align-items:center;gap:8px}
button,select,input{font:inherit;color:inherit}
button,select,input[type=range],input[type=color]{cursor:pointer}
button:focus-visible{outline:2px solid currentColor;outline-offset:-3px}
button:disabled{opacity:.42;cursor:default}
.btn,.text,.speed{height:32px;padding:0 12px;border:1px solid var(--rule-strong);background:var(--paper);display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.text{border:0;background:transparent;padding:0 7px}
.btn:hover:enabled,.text:hover:enabled,.active{background:var(--btn-hover-bg);color:var(--btn-hover-text)}
.btn.primary{font-weight:700;background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.btn.primary:hover:enabled{filter:brightness(1.08);background:var(--accent);color:var(--accent-ink)}
.small{height:28px;font-size:12px;padding:0 10px}
.square{width:32px;padding:0}
.spacer{flex:1}
svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.65}
input:not([type=range]),.speed{border:1px solid var(--soft);background:var(--paper);color:var(--text-primary);min-width:0;padding:0 8px;height:32px}
input:focus,.speed:focus{outline:2px solid var(--accent);outline-offset:1px}
input[type=range]{accent-color:var(--accent);width:85px}
.game-picker{width:clamp(145px,16vw,258px)}
.workspace{display:grid;grid-template-columns:clamp(228px,21%,310px) minmax(0,1fr);gap:16px;flex:1;padding:var(--page-gutter);min-height:465px}
.library,.editor{min-width:0;min-height:0;display:flex;flex-direction:column;border:1px solid var(--rule-strong);background:var(--paper)}
.catalog{flex:1;overflow-y:auto;min-height:0;scrollbar-width:thin}
.filter{width:calc(100% - 24px);margin:12px}
.bar,.transport{min-height:52px;flex:none;padding:8px 14px;border-bottom:1px solid var(--soft)}
.library .bar{justify-content:space-between}
.actor-head{padding:6px 7px;justify-content:space-between;background:var(--bg-secondary);border-bottom:1px solid var(--soft)}
.actor-head i{background:var(--role);width:5px;height:17px;flex:none}
.actor-head svg{opacity:.6;flex:none;width:13px}
.actor-head b,.append b,.selection>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.actor-head .role{min-width:0;justify-content:flex-start}
.actor-head .add-skill{font-size:12px;height:26px}
.skill{display:flex;align-items:center;border-bottom:1px solid var(--soft);margin:0 12px}
.skill:last-child{border-bottom:0}
.append{justify-content:flex-start;padding:0 4px;min-width:0;flex:1;height:40px;cursor:grab}
.append b{font-weight:500}
.append span{margin-left:auto;font:12px var(--font-mono)}
kbd{font:12px var(--font-mono);padding:1px 4px;border:1px solid var(--soft)}
.append kbd{background:color-mix(in srgb,var(--role) 14%,var(--paper));color:var(--text-primary);max-width:42%;overflow:hidden;text-overflow:ellipsis;flex:none}
.edit-skill{font-size:10px}
.first-skill{margin:6px 8px;font-size:12px}
.tip{padding:12px;line-height:1.6;border-top:1px solid var(--soft);font-size:12px;opacity:.8}
.plan-bar{height:48px;padding:0 10px 0 0;gap:5px}
.plan-body{display:flex;flex:1;min-height:0;flex-direction:column;container-type:inline-size}
.transport{background:var(--bg-secondary);flex-wrap:wrap}
.timer{white-space:nowrap;font:12px var(--font-mono);font-variant-numeric:tabular-nums;padding:0 6px}
.timer b{font-size:14px}
.play{min-width:76px}
.speed{font:13px var(--font-mono)}
.inspector{padding:12px 14px;min-height:82px;align-items:flex-end;border-top:1px solid var(--soft);gap:12px}
.selection{display:grid;gap:4px;width:clamp(72px,15%,155px);align-self:center;border-left:3px solid var(--role);padding:2px 0 2px 10px}
.selection span{font-size:12px;opacity:.82}
.inspector .btn,.bar .btn{height:32px}
.inspector label,form label{display:grid;gap:5px;font-size:12px}
.inspector input{width:84px;font-size:14px}
.inspector .note{flex:1;min-width:60px}
.note input{width:100%}
.danger{color:var(--warn)}
.intro,.no-game{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:22px}
.lib-empty{padding:12px}
.lib-empty .btn{width:100%;border-style:dashed;height:38px}
form p{font-size:13px;opacity:.78;line-height:1.7}
.sample{width:min(55%,320px);height:auto}
.overlay-settings{gap:16px;padding:8px var(--page-gutter);flex-wrap:wrap;font-size:12px;background:var(--paper);border-bottom:1px solid var(--soft)}
.overlay-settings label{display:flex;align-items:center;gap:6px}
.overlay-settings input[type=number]{width:60px}
.step-count{font:13px var(--font-mono);white-space:nowrap;padding-inline:5px}
.detect{font-family:inherit}
.notice{position:absolute;z-index:9;left:50%;transform:translateX(-50%);bottom:118px;padding:11px 18px;background:var(--text-primary);color:var(--bg-primary);box-shadow:0 3px 16px #0002;pointer-events:none}
.edit-dialog{margin:auto;width:405px;max-width:94%;background:var(--paper);color:var(--text-primary);border:1px solid var(--rule-strong);padding:0}
.edit-dialog::backdrop{background:#0a0d1770}
form{display:grid;gap:16px;padding:22px}
form input:not([type=range]){width:100%;background:var(--bg-secondary);font-size:14px}
form h3{overflow-wrap:anywhere}
.pair label{min-width:0;flex:1}
.colors button{width:28px;height:28px;border:0}
.colors button[aria-pressed=true]{outline:2px solid currentColor;outline-offset:2px}
.colors input[type=color]{width:45px;flex:none}
footer{border-top:1px solid var(--soft);padding-top:15px}
@container (max-width:820px){
  .transport,.inspector{gap:6px;padding-inline:10px}
  .zoom input{width:64px}
  .timer{padding:0 2px}
  .inspector{flex-wrap:wrap}
}
@media(max-height:850px){
  .bar,.transport{min-height:46px}
  .library .bar,.transport{padding-block:6px}
  .plan-bar{height:46px}
  .inspector{min-height:69px;padding-block:8px}
}
</style>
