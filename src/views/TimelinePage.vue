<template>
  <div class="local-music timeline-page" :class="{ entered }">
    <div class="local-header">
      <div>
        <h2>技能排轴</h2>
        <SelectBox v-if="game" class="game-picker" :options="games.map(g=>({value:g.id,label:g.name}))"
          :model-value="gameId" :searchable="games.length>6" @update:model-value="chooseGame" />
      </div>
      <div class="tools" v-if="game">
        <button class="btn key-settings" :class="{danger:unavailable.length}" @click="editKeys">
          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="4" width="18" height="12"/><path d="M4 7h1m2 0h1m2 0h1m2 0h2M4 10h2m2 0h1m2 0h1m2 0h2M6 13h8"/></svg>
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
        <SelectBox class="layout-picker" aria-label="悬浮窗布局" :model-value="rotations.mode"
          :options="layoutOptions" @update:model-value="settings({mode:$event})" />
        <label>底色 <input type="range" min="30" max="100" step="5" :value="rotations.opacity" :style="{'--fill':(rotations.opacity-30)/70*100+'%'}"
          @input="settings({ opacity: +$event.target.value })" /> {{ rotations.opacity }}%</label>
        <label>每秒 <input type="range" min="60" max="200" step="4" :value="rotations.scale" :style="{'--fill':(rotations.scale-60)/140*100+'%'}"
          @input="settings({ scale: +$event.target.value })" /> {{ rotations.scale }} px</label>
        <label title="拖动时靠近屏幕中线，松手自动对齐。设为 0 关闭吸附。">吸附
          <input type="number" min="0" max="64" step="1" aria-label="吸附距离" :value="rotations.snap" @change="setSnap" /> px
        </label>
      </div>
      <div class="workspace" :class="{ compactLibrary:libraryClosed, relaying:relay }">
        <aside v-if="!relay" class="library" :class="{ dense:rotations.compactSkills }" aria-label="角色与技能">
          <div class="bar">
            <h3>
              <button class="text library-toggle" :aria-expanded="!libraryClosed" aria-controls="role-catalog"
                :title="libraryClosed?'展开角色与技能':'收起角色与技能'" @click="libraryClosed=!libraryClosed">
                <svg viewBox="0 0 20 20"><path d="M3 3h14v14H3zM8 3v14"/></svg>
                <span>角色与技能</span>
              </button>
            </h3>
            <template v-if="!libraryClosed && doc.actors.length">
              <button class="btn small density" aria-label="简洁模式" :aria-pressed="rotations.compactSkills"
                :title="rotations.compactSkills?'恢复单列显示':'简洁模式 · 双列显示技能'"
                @click="settings({compactSkills:!rotations.compactSkills})">简洁</button>
              <button class="btn small" @click="openActor()">＋ 角色</button>
            </template>
          </div>
          <input v-if="!libraryClosed && showSkillFilter" class="filter" v-model="filter" type="search"
            aria-label="筛选角色或技能" placeholder="搜索角色、技能或按键" @keydown.esc="!$event.isComposing && (filter = '')" />
          <div v-show="!libraryClosed" id="role-catalog" class="catalog">
            <div v-if="!doc.actors.length" class="lib-empty">
              <button class="btn" @click="openActor()">＋ 添加角色</button>
            </div>
            <div v-for="actor in filtered" :key="actor.id" class="actor" :style="{ '--role':actor.color }">
              <div class="actor-head">
                <button class="text fold" :aria-label="(folded.has(actor.id)?'展开':'收起')+actor.name+'的技能'"
                  :aria-expanded="!folded.has(actor.id)" :aria-controls="'skills-'+actor.id" @click="toggleActor(actor.id)">
                  <svg viewBox="0 0 16 16"><path d="m3 6 5 5 5-5"/></svg>
                </button>
                <button class="text role" :title="'编辑角色 · '+actor.name" @click="openActor(actor)">
                  <i></i><b>{{ actor.name }}</b>
                  <svg viewBox="0 0 20 20"><path d="M4 13 14 3l3 3L7 16l-4 1ZM12 5l3 3"/></svg>
                </button>
                <button class="text copy-actor" :aria-label="'复制角色 · '+actor.name" title="复制角色及全部技能" @click="openActor(null,actor)">
                  <svg viewBox="0 0 20 20"><path d="M7 7h10v10H7zM4 13H3V3h10v1"/></svg>
                </button>
                <button v-if="actor.skills.length" class="text add-skill" @click="openSkill(actor)">＋ 技能</button>
              </div>
              <div v-show="!folded.has(actor.id)" class="skill-list" :id="'skills-'+actor.id">
                <div class="skill" v-for="skill in actor.skills" :key="skill.id">
                  <button class="text append" draggable="true" :title="[skill.name,skill.key,skill.duration+'s','点击追加或拖到'+actor.name+'的轨道'].filter(Boolean).join(' · ')"
                    @dragstart="startSkillDrag($event,skill)" @dragend="draggingSkill=null" @click="append(skill)">
                    <kbd v-if="skill.key">{{ skill.key }}</kbd>
                    <b>{{ skill.name }}</b><span>{{ skill.duration }}s</span>
                  </button>
                  <button class="text edit-skill" @click="openSkill(actor,skill)" :aria-label="'编辑技能 '+skill.name" title="编辑或复制技能">•••</button>
                </div>
                <button v-if="!actor.skills.length" class="text first-skill" @click="openSkill(actor)">添加第一个技能</button>
              </div>
            </div>
            <p v-if="doc.actors.length && !filtered.length" class="tip">没有匹配的角色或技能</p>
          </div>
        </aside>

        <main class="editor" aria-label="时间轴编辑器">
          <div class="bar plan-bar">
            <PlanTabs :plans="doc.plans" :active="shownPlan" :preview="!!relay" :can-export="!!rows.length"
              @select="choosePlan" @action="planAction"/>
            <div class="spacer"></div>
            <button v-if="!relay" class="text square" title="撤销" aria-label="撤销" :disabled="!past.length" @click="undo">
              <svg viewBox="0 0 20 20"><path d="M8 4 3 9l5 5M3 9h9q5 0 5 7"/></svg>
            </button>
            <button v-if="!relay" class="text square" title="重做" aria-label="重做" :disabled="!future.length" @click="redo">
              <svg viewBox="0 0 20 20"><path d="m12 4 5 5-5 5m5-5H8q-5 0-5 7"/></svg>
            </button>
            <button class="btn small relay-toggle" :class="{active:relay}" :disabled="!doc.plans.some(p=>p.steps.length)"
              :title="relay?'编辑接力顺序和次数':'设置排轴接力'" @click="openRelay">
              <svg viewBox="0 0 20 20"><path d="M3 5h11a5 5 0 0 1 0 10H5m4-4-4 4 4 4"/><circle cx="3" cy="5" r="2"/></svg>
              {{ relay ? '接力设置' : '接力' }}
            </button>
            <button v-if="relay" class="btn small exit-relay" @click="exitRelay">退出接力</button>
          </div>
          <div id="rotation-editor" role="tabpanel" :aria-labelledby="'plan-'+shownPlan" class="plan-body">
            <RelayTrack v-if="relay" :stages="relay.stages" :current="currentLeg"
              :loop-to="clock.loop ? relay.loopTo ?? 0 : null" @jump="seekStage"/>
            <div v-if="doc.actors.length" class="transport">
              <div class="playback" role="group" aria-label="播放控制">
                <button class="text square" title="复位" aria-label="复位" :disabled="!total" @click="stop">
                  <svg viewBox="0 0 20 20"><path d="M4 3v14M16 4 7 10l9 6z" fill="currentColor"/></svg>
                </button>
                <button class="btn primary play" title="播放或暂停" :disabled="!total" @click="toggle">
                  <svg viewBox="0 0 20 20"><path :d="playing?'M5 4h3v12H5zM12 4h3v12h-3z':'M5 3l12 7-12 7z'" fill="currentColor"/></svg>
                  {{ playing ? '暂停' : time>=total && total ? '重播' : '播放' }}
                </button>
                <div class="timer" :aria-label="relay ? '接力时间和首趟时长' : '当前时间和总时长'">
                  <b>{{ formatTime(time) }}</b><span>/</span>{{ formatTime(total) }}
                </div>
              </div>
              <div class="play-options" role="group" aria-label="循环与按键检测">
                <button class="btn loop" :class="{active:clock.loop}" :aria-pressed="clock.loop" aria-label="循环"
                  :title="clock.loop?'关闭循环':'开启循环'" @click="transport({loop:!clock.loop})">
                  <svg viewBox="0 0 20 20"><path d="M3 9V7a2 2 0 0 1 2-2h11m-3-3 3 3-3 3m4 3v2a2 2 0 0 1-2 2H4m3-3-3 3 3 3"/></svg>
                  <span>循环</span>
                </button>
                <span v-if="byKey" class="step-count">{{ stepNumber }} / {{ stepTimes.length }} 步</span>
                <SelectBox v-else class="rate-picker" aria-label="播放速度" :model-value="clock.rate"
                  :options="rateOptions" @update:model-value="transport({ rate:$event })" />
                <SelectBox class="detect" aria-label="按键检测" :model-value="clock.input" :disabled="!total"
                  :options="inputOptions" @update:model-value="setInput" />
              </div>
              <div class="scale-tools" role="group" aria-label="轨道缩放">
                <button class="text" aria-label="缩小轨道" title="缩小轨道" :disabled="unit<=18" @click="zoomBy(-6)">−</button>
                <input aria-label="轨道缩放" :title="'每秒 '+unit+' 像素'" :value="unit" type="range" :style="{'--fill':(unit-18)/142*100+'%'}"
                  min="18" max="160" step="2" @input="setUnit($event.target.valueAsNumber)"/>
                <button class="text" aria-label="放大轨道" title="放大轨道" :disabled="unit>=160" @click="zoomBy(6)">＋</button>
                <button class="text fit" title="适应轨道宽度" aria-label="适应轨道宽度" @click="fit">
                  <svg viewBox="0 0 20 20"><path d="M2 3v14M18 3v14M5 10h10M8 7l-3 3 3 3m4-6 3 3-3 3"/></svg><span>适应</span>
                </button>
              </div>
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
            <TimelineBoard v-else ref="board" :key="plan.id" :actors="doc.actors" :rows="currentLeg?.stage.rows ?? rows" :unit="unit"
              :time="boardTime" :total="boardTotal" :preview="!!relay" :playing="playing" :by-key="byKey" :selected-id="selectedId" :dragging-skill="draggingSkill"
              @width="boardWidth=$event"
              @actor="openActor" @select="selectedId=$event" @pause="pause"
              @change="changeStep" @seek="seekBoard" @drop="append"/>
            <div class="inspector" v-if="selected && !playing" :key="selected.id">
              <div class="selection" :style="{ '--role':selected.color }" :title="[selected.actor,selected.skill,keyLabel(selected.key,selected.presses)].filter(Boolean).join(' · ')">
                <strong>{{ selected.skill }}</strong>
                <span><span>{{ selected.actor }}</span><kbd v-if="selected.key">{{ keyLabel(selected.key,selected.presses) }}</kbd></span>
              </div>
              <label>开始（秒）<input type="number" step=".1" min="0" :value="selected.at" @change="adjust('at',$event)" /></label>
              <label>时长（秒）<input type="number" step=".1" min=".1" :value="selected.duration" @change="adjust('duration',$event)" /></label>
              <label v-if="skillBinding(selected.key)" class="count-field">按键次数<input type="number" min="1" max="99" step="1" :value="selected.presses"
                title="仅修改当前卡片的按键次数" @change="adjust('presses',$event)" /></label>
              <label class="note">悬浮窗提示<input :value="selected.note" maxlength="100" placeholder="选填" @change="adjust('note',$event)" /></label>
              <div class="step-tools">
                <button class="btn small" @click="repeatStep">复制</button>
                <button class="text danger" @click="removeStep(selected)">移除</button>
                <button class="text square" aria-label="取消选择" title="取消选择" @click="selectedId=''">
                  <svg viewBox="0 0 20 20"><path d="m4 4 12 12M4 16 16 4"/></svg>
                </button>
              </div>
            </div>
            <SkillCues v-if="playing" :rows="rows" :time="time" :total="total" :loop="clock.loop" :loop-from="clock.loopFrom" :feedback="feedback" :by-key="byKey"/>
          </div>
        </main>
      </div>
    </template>
    <RotationShortcuts v-if="editingKeys" :bindings="rotations.keys" :unavailable="unavailable" :rows="rows"
      :message="message" @close="closeKeys" @save="saveKeys" />
    <RotationRelay v-if="editingRelay" :doc="doc" :message="message" @close="closeRelay" @save="saveRelay"/>
    <div class="notice" role="status" v-if="message && !editing">{{ message }}</div>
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
          <div v-if="dialog.kind==='actor' && doc.actors.length" class="field">轨道顺序（本游戏共用）
            <SelectBox v-model="dialog.order" aria-label="轨道顺序"
              :options="Array.from({length:doc.actors.length+(dialog.id?0:1)},(_,i)=>({value:i,label:'第 '+(i+1)+' 行'}))" />
          </div>
          <div v-if="dialog.kind==='actor' && !dialog.id && doc.actors.length" class="field">复制已有角色的技能
            <SelectBox v-model="dialog.source" aria-label="复制已有角色的技能"
              :options="[{value:'',label:'不复制'},...doc.actors.map(a=>({value:a.id,label:a.name+' · '+a.skills.length+' 个技能'}))]" />
          </div>
          <label v-if="dialog.kind==='actor' && !dialog.id && !dialog.source">首个技能（选填）<input v-model.trim="dialog.skill" maxlength="32" placeholder="例如 普攻"/></label>
          <div v-if="dialog.kind==='skill' && dialog.mode==='copy'" class="field">复制到
            <SelectBox class="skill-target" aria-label="复制到角色" :model-value="dialog.actor"
              :options="doc.actors.map(a=>({value:a.id,label:a.name}))" @update:model-value="setSkillTarget" />
          </div>
          <template v-if="dialog.kind==='skill'||(dialog.skill && !dialog.source)">
            <div class="pair">
              <label>按键提示<input v-model.trim="dialog.key" maxlength="24" placeholder="如 E、左键×3" @change="splitPresses" /></label>
              <label class="count-field">按键次数<input type="number" min="1" max="99" step="1" v-model.number="dialog.presses" required /></label>
              <label class="default-duration">默认时长 / 秒<input type="number" min=".1" max="3600" step=".1" v-model.number="dialog.duration" required /></label>
            </div>
            <div class="mouse-buttons" role="group" aria-label="选择鼠标按键">
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="1.5" width="12" height="17" rx="6"/><path d="M10 2v6M4 8h12"/></svg>
              <button v-for="name in mouseButtons" :key="name" type="button" class="btn small"
                :aria-pressed="dialog.key===name" :title="dialog.key===name?'再点一次，次数加一':'选择鼠标'+name"
                @click="pickMouse(name)">{{ name }}</button>
            </div>
            <div class="press-preview">
              <span>重复点同一个鼠标键可增加次数</span>
              <output v-if="dialog.key && skillBinding(dialog.key)">{{ keyLabel(dialog.key,dialog.presses) }}</output>
            </div>
            <p v-if="dialog.key && !skillBinding(dialog.key)">该写法只能作为提示。可填单键、组合键，或选择上方的鼠标按键。</p>
          </template>
          <p v-if="dialog.kind==='skill' && dialog.id">修改默认时长只影响新加入的动作。</p>
        </template>
        <p v-if="message" role="alert" class="danger">{{ message }}</p>
        <footer>
          <button v-if="dialog.id && dialog.mode!=='remove'" class="text danger" type="button" @click="confirmRemoval()">删除</button>
          <button v-if="dialog.kind==='skill' && dialog.id && dialog.mode!=='remove'" class="btn copy-skill" type="button" @click="copySkill">复制技能</button>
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
import RotationRelay from '@/components/rotation/RotationRelay.vue'
import RelayTrack from '@/components/rotation/RelayTrack.vue'
import RotationShortcuts from '@/components/rotation/RotationShortcuts.vue'
import TimelineBoard from '@/components/rotation/TimelineBoard.vue'
import SkillCues from '@/components/rotation/SkillCues.vue'
import { colors, uid, place, tick, formatTime, example, newPlan, importPlan, exportPlan } from '@/domain/rotation.js'
import { rotations, rotationReset } from '@/data/rotations.js'
import { keyFromEvent, pageActions, rates } from '../../electron/rotation-shortcuts.mjs'
import { keyLabel, skillBinding, skillInput, skillKeyCodes } from '../../electron/rotation-input.mjs'
import { useRotation } from '@/composables/useRotation.js'
import { usePageEnter } from '@/composables/usePageEnter.js'

const { entered } = usePageEnter()
const activeTab = inject('activeTab')
const navigate = inject('navigateTo')
const visible = computed(() => activeTab.value === 'timeline')
const dialog = ref(null)
const editingKeys = ref(false)
const editingRelay = ref(false)
const editing = computed(()=>editingKeys.value || editingRelay.value || !!dialog.value)
const { games, game, gameId, chooseGame, doc, plan, choosePlan, rows, total, time, clock, playing,
  seek, pause, toggle, stop, transport, selectedId, selected, edit, past, future, undo, redo, notify,
  message, settings, lock, floating, busy, unavailable, toggleOverlay, hidden, toggleVisibility,
  setInput, byKey, stepNumber, stepTimes, feedback, relay, currentLeg, applyRelay, exitRelay } = useRotation(visible,editing)
const shownPlan = computed(()=>currentLeg.value?.stage.planId ?? plan.value.id)
const boardTime = computed(()=>currentLeg.value?.time ?? time.value)
const boardTotal = computed(()=>currentLeg.value?.stage.duration ?? total.value)
function openRelay() {
  pause()
  message.value = ''
  editingRelay.value = true
}
function closeRelay() {
  if (!editingRelay.value) return
  editingRelay.value = false
  message.value = ''
}
function saveRelay(config) {
  if (applyRelay(config)) closeRelay()
}
function seekStage(stage) {
  seek(tick(stage.at + (byKey.value ? stage.rows[0].at : 0)))
}
function seekBoard(at) {
  const leg = currentLeg.value
  if (!leg) return seek(at)
  seek(tick(leg.offset+Math.min(at,leg.stage.duration)))
}
watch(()=>currentLeg.value?.offset, ()=>{
  board.value?.reveal(boardTime.value)
}, {flush:'post'})
const showOverlayTools = ref(false)
watch(floating, open => { if (!open) showOverlayTools.value = false })
const filter = ref('')
const libraryClosed = ref(false)
const mouseButtons = ['左键','右键','中键','侧键1','侧键2']
const foldedActors = ref(new Set())
const searchFolds = ref(new Set())
const folded = computed(() => filter.value.trim() ? searchFolds.value : foldedActors.value)
watch(filter, () => searchFolds.value.clear())
function toggleActor(id) {
  if (folded.value.has(id)) folded.value.delete(id)
  else folded.value.add(id)
}
const showSkillFilter = computed(() => filter.value || doc.value.actors.length > 3 ||
  doc.value.actors.reduce((sum, actor) => sum + actor.skills.length, 0) > 6)
const filtered = computed(() => {
  const term = filter.value.trim().toLowerCase()
  if (!term) return doc.value.actors
  return doc.value.actors.map(actor => actor.name.toLowerCase().includes(term) ? actor : {
    ...actor, skills: actor.skills.filter(s => [s.name, s.key].join(' ').toLowerCase().includes(term)),
  }).filter(actor => actor.skills.length || actor.name.toLowerCase().includes(term))
})
const board = ref(null)
const boardWidth = ref(0)
const manualUnit = ref(null)
const unit = computed(()=>{
  if (manualUnit.value!==null) return manualUnit.value
  if (!boardWidth.value || !boardTotal.value) return 66
  return Math.min(160,Math.max(18,Math.floor((boardWidth.value-12)/boardTotal.value/2)*2))
})
const fileInput = ref(null)
const popup = ref(null)
const draggingSkill = shallowRef(null)
watch([gameId,rotationReset], () => {
  filter.value = ''
  libraryClosed.value = false
  draggingSkill.value = null
  closeRelay()
  closeKeys()
  dismiss()
})
watch(visible, v => {
  if (v) nextTick(() => board.value?.reveal(boardTime.value))
  else {
    closeRelay()
    closeKeys()
    if (!floating.value) pause()
  }
})
watch(() => doc.value.actors.length, n => { if (!n) filter.value = '' })

function fit() { manualUnit.value = null }
function setUnit(value) { manualUnit.value = Math.min(160,Math.max(18,value)) }
function zoomBy(delta) { setUnit(unit.value+delta) }
function setSnap(event) {
  const value = event.target.valueAsNumber
  if (Number.isFinite(value)) settings({snap:Math.min(64,Math.max(0,Math.round(value)))})
  event.target.value = rotations.value.snap
}
const rateOptions = rates.map(value => ({ value, label:value+'×' }))
const layoutOptions = [{value:'single',label:'窄幅滚动'}, {value:'compact',label:'标准滚动'}, {value:'detail',label:'详细滚动'}]
const inputOptions = [{value:'off',label:'检测关闭'}, {value:'feedback',label:'仅检测对错'}, {value:'step',label:'按键推进'}]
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
    if (!popup.value.open) popup.value.showModal()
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
function copyName(name, items) {
  const base = name.slice(0,24)+' 副本'
  const names = new Set(items.map(item=>item.name))
  let result = base
  let i = 2
  while (names.has(result)) result = base+' '+i++
  return result
}
function openActor(actor,source) {
  show({ kind:'actor', id:actor?.id, title:actor?'编辑角色':source?'复制角色':'添加角色',
    name:source?copyName(source.name,doc.value.actors):actor?.name || '', source:source?.id || '',
    order:actor ? doc.value.actors.indexOf(actor) : doc.value.actors.length,
    color:actor?.color || colors[doc.value.actors.length%colors.length], skill:'', key:'', presses:1, duration:1.5 })
}
function openSkill(actor, skill) {
  show({ kind:'skill', id:skill?.id, title:actor.name + (skill?' · 编辑技能':' · 添加技能'), actor:actor.id,
    name:skill?.name || '', ...skillInput(skill?.key || ''), duration:skill?.duration || 1.5 })
}
function splitPresses() {
  const d = dialog.value
  const input = skillInput(d.key)
  if (input.key!==d.key) Object.assign(d,input)
}
function pickMouse(name) {
  const d = dialog.value
  if (d.key===name) d.presses = Math.min(99,(Number(d.presses) || 0)+1)
  else d.key = name
}
function skillCopyName(actorId, name, key) {
  const skills = doc.value.actors.find(a=>a.id===actorId).skills
  return skills.some(s=>s.name===name && s.key===key) ? copyName(name,skills) : name
}
function copySkill() {
  splitPresses()
  const { actor, name, key, presses, duration } = dialog.value
  const suggested = skillCopyName(actor,name,keyLabel(key,presses))
  show({ kind:'skill', mode:'copy', title:'复制技能', actor, key, presses, duration, original:name, suggested, name:suggested })
}
function setSkillTarget(id) {
  const d = dialog.value
  d.actor = id
  if (d.name === d.suggested) d.name = d.suggested = skillCopyName(id,d.original,keyLabel(d.key,d.presses))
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
    name = copyName(name,doc.value.plans)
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
    if (d.kind==='skill' || (d.skill && !d.source)) {
      splitPresses()
      if (d.presses>1 && !skillBinding(d.key)) throw new Error('连按需要可检测的按键，请输入按键或选择鼠标键')
    }
    const key = keyLabel(d.key,d.presses)
    if (key?.length>24) throw new Error('按键提示和次数合计不能超过 24 个字符')
    const skill = () => ({ id:d.id || uid(), name:d.skill || name, key, duration:tick(d.duration) })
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
        : { id:uid(), skills:[] }
      if (d.source) {
        const source = copy.actors.find(a=>a.id===d.source)
        actor.skills = source.skills.map(s=>({ ...s, id:uid() }))
      } else if (!d.id && d.skill) actor.skills.push(skill())
      copy.actors.splice(d.order,0,{...actor,name,color:d.color})
    } else {
      const list = copy.actors.find(a=>a.id===d.actor).skills
      if (list.some(s=>s.name===name && s.key===key && s.id!==d.id)) throw new Error('技能名称和按键重复')
      if (d.id) Object.assign(list.find(s=>s.id===d.id),skill())
      else list.push(skill())
    }
  })
  if (ok) {
    if (d.kind==='skill' && !d.id) foldedActors.value.delete(d.actor)
    if (d.kind==='actor' && !d.id) libraryClosed.value = false
    filter.value = ''
    dismiss()
  }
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
const skillKeys = computed(() => new Set(rows.value.flatMap(row=>skillKeyCodes(skillBinding(row.key)))))
function nudge(field,delta) {
  const row = selected.value
  if (row) changeStep({...row, [field]:tick(row[field]+delta)})
}
const pageCommands = {
  play:toggle, undo, redo, redoAlt:redo,
  addActor:()=>openActor(), newPlan:()=>planAction('new'), fit,
  zoomIn:()=>zoomBy(6), zoomOut:()=>zoomBy(-6),
  earlier:()=>nudge('at',-.1), later:()=>nudge('at',.1),
  shorten:()=>nudge('duration',-.1), extend:()=>nudge('duration',.1),
  duplicate:()=>{if (selected.value) repeatStep()},
  remove:()=>{if (selected.value) removeStep(selected.value)},
}
const repeatable = new Set(['earlier','later','shorten','extend','zoomIn','zoomOut'])
function onKey(e) {
  if (!visible.value || editing.value || e.isComposing || e.target.closest('input,textarea,select,.sb-wrap,[contenteditable]')) return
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
  if (relay.value && !['play','fit','zoomIn','zoomOut'].includes(action)) return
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
:global(html[data-theme^="endfield"] .timeline-page){
  --rotation-shape:var(--ef-cut-corner);--rotation-card:polygon(0 0,100% 0,100% calc(100% - 7px),calc(100% - min(7px,15%)) 100%,0 100%);
  --rotation-thumb:polygon(0 0,100% 0,100% 70%,70% 100%,0 100%);--rotation-marker:color-mix(in srgb,var(--accent) 64%,var(--text-primary));
}
:global(html[data-theme^="p3r"] .timeline-page){
  --rotation-shape:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%);
  --rotation-card:polygon(0 0,calc(100% - min(8px,15%)) 0,100% 8px,100% 100%,0 100%);
  --rotation-thumb:polygon(30% 0,100% 0,70% 100%,0 100%);
}
.btn,.colors button,.timeline-page :deep(.key-drawer :is(.save,.cancel,nav button)){clip-path:var(--rotation-shape,none)}
input:not([type=range]),.timeline-page :deep(.binding input),.timeline-page :deep(.sb-panel){clip-path:var(--rotation-card,none)}
.timeline-page :deep(.sb-trigger){clip-path:var(--rotation-card,none)}
.btn.active{color:var(--accent-ink);background:var(--accent);border-color:var(--accent)}
.timeline-page :deep(.sb-wrap){min-width:0}
.timeline-page :deep(.sb-wrap:has(.sb-trigger.open)){z-index:8}
.timeline-page :deep(.sb-panel){text-align:left}
.timeline-page :deep(.sb-panel .sb-option){font-size:13px}
h3,p{margin:0}
h3{font-size:15px;letter-spacing:.6px}
.tools,.bar,.transport,.playback,.play-options,.scale-tools,.step-tools,.inspector,.overlay-settings,footer,.actor-head,.colors,.pair{display:flex;align-items:center;gap:8px}
button,input{font:inherit;color:inherit}
button,input[type=range],input[type=color]{cursor:pointer}
button:focus-visible{outline:2px solid currentColor;outline-offset:-3px}
button:disabled{opacity:.42;cursor:default}
.btn,.text{height:32px;padding:0 12px;border:1px solid var(--rule-strong);background:var(--paper);display:inline-flex;align-items:center;justify-content:center;gap:6px;white-space:nowrap}
.text{border:0;background:transparent;padding:0 7px}
.btn:hover:enabled,.text:hover:enabled,.active{background:var(--btn-hover-bg);color:var(--btn-hover-text)}
.btn.primary{font-weight:700;background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.btn.primary:hover:enabled{filter:brightness(1.08);background:var(--accent);color:var(--accent-ink)}
.small{height:28px;font-size:12px;padding:0 10px}
.square{width:32px;padding:0}
.spacer{flex:1}
svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.65}
input:not([type=range]){border:1px solid var(--soft);background:var(--paper);color:var(--text-primary);min-width:0;padding:0 8px;height:32px}
input:focus{outline:2px solid var(--accent);outline-offset:1px}
input[type=range]{appearance:none;background:transparent;width:85px;height:24px;margin:0}
input[type=range]::-webkit-slider-runnable-track{height:6px;background:linear-gradient(to right,var(--accent) var(--fill),var(--soft) var(--fill));box-shadow:inset 0 0 0 1px var(--soft)}
input[type=range]::-webkit-slider-thumb{appearance:none;width:13px;height:16px;margin-top:-5px;background:var(--accent);border:1px solid var(--text-primary);clip-path:var(--rotation-thumb,none)}
.game-picker{width:clamp(145px,16vw,258px)}
.workspace{display:grid;grid-template-columns:clamp(244px,21%,304px) minmax(0,1fr);gap:12px;flex:1;padding:clamp(10px,1.1vw,18px) var(--page-gutter);min-height:450px;--bar-height:48px}
.library,.editor{min-width:0;min-height:0;display:flex;flex-direction:column;border:1px solid var(--rule-strong);background:var(--paper)}
.catalog{flex:1;overflow-y:auto;min-height:0;scrollbar-width:thin}
.filter{width:calc(100% - 20px);margin:10px}
.bar,.transport{flex:none;border-bottom:1px solid var(--soft)}
.bar{height:var(--bar-height)}
.library .bar{gap:5px;padding-inline:9px}
.library .bar h3{margin-right:auto;min-width:0}
.library .bar .btn{padding:0 8px}
.library-toggle{padding-inline:1px;gap:7px}
.library-toggle span{font-size:14px;font-weight:700}
.density[aria-pressed=true],.mouse-buttons button[aria-pressed=true]{background:var(--accent);color:var(--accent-ink);border-color:var(--rule-strong)}
.workspace.compactLibrary{grid-template-columns:38px minmax(0,1fr);gap:10px}
.compactLibrary .library .bar{padding:0;justify-content:center;height:100%;align-items:stretch;border:0}
.compactLibrary .library-toggle{height:100%;width:36px;flex-direction:column;justify-content:flex-start;padding-top:14px;gap:12px}
.compactLibrary .library-toggle span{writing-mode:vertical-rl;letter-spacing:3px}
.actor-head{position:sticky;top:0;z-index:1;padding:5px 8px;gap:3px;background:var(--bg-secondary);border-block:1px solid var(--soft)}
.actor:first-child .actor-head{border-top:0}
.actor-head .role{font-size:14px}
.actor-head .fold,.actor-head .copy-actor{padding:0;width:26px;flex:none}
.fold[aria-expanded=false] svg{transform:rotate(-90deg)}
.actor-head .copy-actor svg{width:16px}
.actor-head i{background:var(--role);width:5px;height:17px;flex:none}
.actor-head svg{opacity:.6;flex:none;width:13px}
.actor-head b,.append b,.selection>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.actor-head .role{min-width:0;flex:1;justify-content:flex-start;padding:0 3px}
.actor-head .add-skill{font-size:12px;height:26px}
.skill{display:flex;align-items:center;border-bottom:1px solid var(--soft);margin:0 10px}
.skill:last-child{border-bottom:0}
.append{justify-content:flex-start;padding:0 6px;min-width:0;flex:1;height:42px;cursor:grab;gap:10px}
.append b{font-weight:500}
.append span{margin-left:auto;font:12px var(--font-mono);opacity:.78}
kbd{font:600 12px/18px var(--font-mono);padding:1px 4px;border:1px solid var(--soft)}
.append kbd{background:color-mix(in srgb,var(--role) 12%,var(--paper));border-color:color-mix(in srgb,var(--role) 42%,var(--paper));color:var(--text-primary);max-width:44%;min-width:30px;text-align:center;overflow:hidden;text-overflow:ellipsis;flex:none}
.edit-skill{font-size:10px;width:30px;padding:0;opacity:.75}
.first-skill{margin:6px 8px;font-size:12px}
.dense .actor-head{padding:2px 4px}
.dense .actor-head button{height:26px}
.dense .actor-head .role{font-size:13px}
.dense .skill-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;padding:4px}
.dense .first-skill{grid-column:1/-1;margin:0;height:26px}
.dense .skill{margin:0;min-width:0;background:color-mix(in srgb,var(--role) 6%,var(--paper));border:1px solid var(--soft);clip-path:var(--rotation-card,none)}
.dense .append{height:28px;padding:0 0 0 3px;font-size:12px;gap:3px}
.dense .append kbd{padding:0 2px;font-size:11px;max-width:68%;min-width:19px}
.dense .append span{display:none}
.dense .edit-skill{padding:0;flex:none;width:21px;height:28px;font-size:9px}
.dense .filter{width:calc(100% - 12px);margin:6px;height:28px}
.tip{padding:12px;line-height:1.6;border-top:1px solid var(--soft);font-size:12px;opacity:.8}
.plan-bar{padding-right:10px;gap:4px}
.workspace.relaying{grid-template-columns:minmax(0,1fr)}
.plan-bar .btn,.plan-bar .square{flex:none}
.plan-bar .relay-toggle{margin-left:6px;font-weight:600}
.plan-body{display:flex;flex:1;min-height:0;flex-direction:column;container-type:inline-size}
.transport{background:var(--bg-secondary);padding:9px 12px;gap:14px}
.playback,.play-options,.scale-tools{flex:none}
.timer{white-space:nowrap;font:12px var(--font-mono);font-variant-numeric:tabular-nums;padding-inline:4px;display:flex;align-items:baseline;gap:6px}
.timer span{opacity:.45}
.timer b{font-size:16px}
.play{min-width:80px}
.play-options,.scale-tools{position:relative}
.play-options{padding-left:14px}
.play-options:before{content:"";height:21px;width:1px;background:var(--soft);position:absolute;left:0}
.loop{padding-inline:10px}
.scale-tools{margin-left:auto;gap:2px}
.scale-tools .text{height:30px;width:26px;font-weight:600}
.scale-tools .fit{width:auto;gap:5px;padding-inline:8px;font-size:12px}
.scale-tools input{width:clamp(64px,8cqw,116px)}
.rate-picker{width:82px}
.detect{width:124px}
.timeline-page :deep(.sb-trigger){height:32px;font-size:13px}
.layout-picker{width:120px}
.field .sb-wrap{min-width:0}
.timeline-page :deep(.sb-option.active){background:var(--accent);color:var(--accent-ink)}
.inspector{padding:12px 14px;align-items:flex-end;border-top:1px solid var(--soft);background:var(--bg-secondary);gap:12px;flex:none}
.selection{display:grid;align-content:center;gap:6px;width:clamp(118px,16%,185px);align-self:stretch;border-left:3px solid var(--role);padding:2px 0 2px 11px}
.selection strong{font-size:14px}
.selection>span{display:flex;align-items:center;gap:5px;font-size:12px}
.selection>span>span,.selection kbd{min-width:0;overflow:hidden;text-overflow:ellipsis}
.selection kbd{background:var(--paper);flex:none;max-width:100%;font-size:11px}
.inspector .btn,.bar .btn{height:32px}
.inspector label,form label,form .field{display:grid;gap:5px;font-size:12px}
.inspector label{flex:none;min-width:0;white-space:nowrap}
.inspector input{width:clamp(74px,9cqw,108px);font:14px var(--font-mono);font-variant-numeric:tabular-nums}
.inspector .count-field input{width:68px}
.inspector .note{flex:1;min-width:72px}
.note input{width:100%;font:inherit;font-size:13px}
.step-tools{gap:4px}
.danger{color:var(--warn)}
.intro,.no-game{display:flex;flex:1;flex-direction:column;align-items:center;justify-content:center;gap:18px;text-align:center;padding:22px}
.lib-empty{padding:12px}
.lib-empty .btn{width:100%;border-style:dashed;height:38px}
form p{font-size:13px;opacity:.78;line-height:1.7}
.sample{width:min(55%,320px);height:auto}
.overlay-settings{gap:16px;padding:8px var(--page-gutter);flex-wrap:wrap;font-size:12px;background:var(--paper);border-bottom:1px solid var(--soft)}
.overlay-settings label{display:flex;align-items:center;gap:6px}
.overlay-settings input[type=number]{width:60px}
.step-count{font:13px var(--font-mono);white-space:nowrap;min-width:82px;text-align:center}
.notice{position:absolute;z-index:9;left:50%;transform:translateX(-50%);bottom:118px;padding:11px 18px;background:var(--text-primary);color:var(--bg-primary);box-shadow:0 3px 16px #0002;pointer-events:none}
.edit-dialog{margin:auto;width:405px;max-width:94%;background:var(--paper);color:var(--text-primary);border:1px solid var(--rule-strong);padding:0}
.edit-dialog::backdrop{background:#0a0d1770}
form{display:grid;gap:16px;padding:22px}
form input:not([type=range]){width:100%;background:var(--bg-secondary);font-size:14px}
form h3{overflow-wrap:anywhere}
.pair label{min-width:0;flex:1}
.pair .count-field{flex:0 0 72px}
.pair .default-duration{flex:0 0 100px}
.mouse-buttons{display:flex;align-items:center;gap:5px;margin-top:-6px}
.mouse-buttons button{flex:1;padding-inline:4px}
.mouse-buttons svg{margin-right:4px}
.press-preview{display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:20px;margin-top:-9px;font-size:12px}
.press-preview span{opacity:.8;flex:none}
.press-preview output{font:700 13px var(--font-mono);overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.colors button{width:28px;height:28px;border:0}
.colors button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--text-primary),inset 0 0 0 4px var(--paper)}
.colors input[type=color]{width:45px;flex:none}
footer{border-top:1px solid var(--soft);padding-top:15px}
@container (max-width:910px){
  .transport,.inspector{gap:9px;padding-inline:10px}
  .play-options,.playback{gap:6px}
  .play-options{padding-left:10px}
  .timer{gap:4px;padding:0 2px}
  .timer b{font-size:15px}
  .loop{padding-inline:7px}
  .scale-tools .fit span{display:none}
  .scale-tools .fit{padding-inline:4px}
  .selection{width:108px}
  .step-tools{gap:1px}
}
@container (max-width:800px){
  .play{min-width:72px;padding-inline:9px}
  .loop{width:34px;padding:0}
  .loop span{display:none}
  .rate-picker{width:74px}
  .detect{width:111px}
  .scale-tools input{width:60px}
}
@container (max-width:735px){
  .transport,.inspector{gap:6px;padding-inline:7px}
  .play-options,.playback{gap:4px}
  .play-options{padding:0}
  .play-options:before{display:none}
  .selection{width:94px}
  .inspector label:not(.note) input{width:67px;padding-inline:6px}
}
@container (max-width:670px){
  .transport,.inspector{flex-wrap:wrap}
  .step-tools{margin-left:auto}
}
@media(max-height:850px){
  .workspace{--bar-height:44px}
  .transport{padding-block:7px}
  .inspector{padding-block:8px}
}
</style>
