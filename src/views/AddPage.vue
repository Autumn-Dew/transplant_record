<template>
  <div class="local-music record-page" :class="{ entered: entered }">
    <div class="local-header">
      <div>
        <h2>{{ editingId ? '编辑记录' : '新增记录' }}</h2>
        <p class="desc">{{ editingId ? '修改已有记录信息' : '可从已有记录带入信息，也可以直接填写' }}</p>
      </div>
      <span class="view-tabs" role="group" aria-label="记录类型">
        <button class="tl-entry-btn" :aria-pressed="activeTab === 'tasks'" :class="{ active: activeTab === 'tasks' }" @click="switchTab('tasks')">代肝代办</button>
        <button class="tl-entry-btn" :aria-pressed="activeTab === 'blueprints'" :class="{ active: activeTab === 'blueprints' }" @click="switchTab('blueprints')">蓝图记录</button>
      </span>
    </div>

    <!-- 表单区域 -->
    <div class="inline-edit" @scroll="updateServicePanelPos">
      <!-- ========== 代肝代办表单 ========== -->
      <div class="edit-form" v-if="activeTab === 'tasks'">
        <section class="record-group">
          <h3><b aria-hidden="true">01</b>账号与服务</h3>
          <div class="form-row" v-if="!editingId">
            <label>从已有选择</label>
            <SelectBox style="flex:1;min-width:0" searchable search-placeholder="输入名字 / 账号筛选记录…" v-model="selectedTemplate" :options="templateOptions" placeholder="— 手动填写 —" @change="applyTemplate" />
          </div>
          <div class="form-row"><label for="taskForm.account">账号</label><input id="taskForm.account" :type="showAccountInput ? 'text' : 'password'" v-model="taskForm.account" placeholder="11位手机号格式" /><button class="pwd-toggle" @click="showAccountInput = !showAccountInput">{{ showAccountInput ? '隐藏' : '显示' }}</button></div>
          <div class="form-row"><label for="taskForm.password">密码</label><input id="taskForm.password" :type="showPasswordInput ? 'text' : 'password'" v-model="taskForm.password" placeholder="游戏密码" /><button class="pwd-toggle" @click="showPasswordInput = !showPasswordInput">{{ showPasswordInput ? '隐藏' : '显示' }}</button></div>
          <div class="form-row"><label>游戏</label><SelectBox style="flex:1;min-width:0" v-model="taskForm.game" :options="gameOptions" /></div>
          <div class="form-row"><label for="taskForm.service">服务项目</label><input id="taskForm.service" v-model="taskForm.service" placeholder="选择或输入" /><button ref="serviceBtnRef" aria-label="选择服务项目" :aria-expanded="servicePanelOpen" class="pwd-toggle svc-drop-btn" @click="toggleServicePanel">▾</button></div>
          <div class="form-row"><label>状态</label><SelectBox style="flex:1;min-width:0" v-model="taskForm.status" :options="statusOptions" /></div>
          <div class="form-row" v-if="Number(taskForm.status) === 2"><label for="taskForm.hostDays">托管天数</label><input id="taskForm.hostDays" type="number" min="1" v-model.number="taskForm.hostDays" placeholder="如 20（留空按 1 天）" /><span class="form-hint" >结束日 = 开始日 + 天数 − 1</span></div>
          <div class="form-row"><label for="taskForm.note">备注</label><input id="taskForm.note" v-model="taskForm.note" /></div>
        </section>
        <section class="record-group">
          <h3><b aria-hidden="true">02</b>平台昵称</h3>
          <div class="form-row"><label for="taskForm.wechatName">微信</label><input id="taskForm.wechatName" v-model="taskForm.wechatName" placeholder="微信名" /></div>
          <div class="form-row"><label for="taskForm.qqName">QQ</label><input id="taskForm.qqName" v-model="taskForm.qqName" placeholder="QQ昵称" /></div>
          <div class="form-row"><label for="taskForm.bilibiliName">B站</label><input id="taskForm.bilibiliName" v-model="taskForm.bilibiliName" placeholder="B站用户名" /></div>
          <div class="form-row"><label for="taskForm.xiaohongshuName">小红书</label><input id="taskForm.xiaohongshuName" v-model="taskForm.xiaohongshuName" placeholder="小红书用户名" /></div>
          <div class="form-row"><label for="taskForm.douyinName">抖音</label><input id="taskForm.douyinName" v-model="taskForm.douyinName" placeholder="抖音用户名" /></div>
          <div class="form-row"><label>优先显示</label><SelectBox style="flex:1;min-width:0" v-model="taskForm.preferredPlatform" :options="platformOptions" /></div>
        </section>
        <section class="record-group record-fees record-wide">
          <h3><b aria-hidden="true">03</b>收费信息（元）</h3>
          <div class="form-row"><label for="taskForm.totalFee">总收费</label><input id="taskForm.totalFee" type="number" v-model.number="taskForm.totalFee" /></div>
          <div class="form-row"><label for="taskForm.actualFee">实际收费</label><input id="taskForm.actualFee" type="number" v-model.number="taskForm.actualFee" /></div>
          <div class="form-row"><label for="taskForm.delayedFee">延后收费</label><input id="taskForm.delayedFee" type="number" v-model.number="taskForm.delayedFee" /></div>
        </section>
        <div class="edit-actions">
          <small role="status">{{ cfm.titleOf('save-task', editingId ? '保存' : '添加') }}</small>
          <button class="cancel-btn" @click="cancelEdit">取消</button>
          <button class="save-btn" data-sfx-overcharge :style="cfm.styleOf('save-task')" :title="cfm.titleOf('save-task', editingId ? '保存' : '添加')" @click="saveTask">{{ editingId ? '保存' : '添加' }}</button>
        </div>
      </div>

      <div class="edit-form" v-if="activeTab === 'blueprints'">
        <section class="record-group">
          <h3><b aria-hidden="true">01</b>蓝图信息</h3>
          <div class="form-row" v-if="!editingId">
            <label>从已有选择</label>
            <SelectBox style="flex:1;min-width:0" searchable search-placeholder="搜索已有蓝图" v-model="selectedBlueprint" :options="blueprintTemplateOptions" placeholder="— 手动填写 —" @change="applyBlueprintTemplate" />
          </div>
          <div class="form-row"><label for="blueprintForm.group">分组</label><input id="blueprintForm.group" v-model="blueprintForm.group" placeholder="未分组" list="add-bp-groups" />
            <datalist id="add-bp-groups"><option v-for="g in blueprintGroups" :key="g" :value="g" /></datalist>
          </div>
          <div class="form-row"><label for="blueprintForm.name">名称</label><input id="blueprintForm.name" v-model="blueprintForm.name" /></div>
          <div class="form-row"><label for="blueprintForm.code">蓝图码</label><input id="blueprintForm.code" v-model="blueprintForm.code" class="mono-input" /></div>
          <div class="form-row"><label>颜色</label>
            <ColorPicker v-model="blueprintForm.color" />
          </div>
        </section>
        <section class="record-group">
          <h3><b aria-hidden="true">02</b>生产与来源</h3>
          <div class="form-row"><label for="blueprintForm.land">占地</label><input id="blueprintForm.land" v-model="blueprintForm.land" /></div>
          <div class="form-row"><label for="blueprintForm.products">产物</label><input id="blueprintForm.products" v-model="blueprintForm.products" /></div>
          <div class="form-row"><label for="blueprintForm.source">蓝图来源</label><input id="blueprintForm.source" v-model="blueprintForm.source" /></div>
          <div class="form-row"><label for="blueprintForm.note">备注</label><input id="blueprintForm.note" v-model="blueprintForm.note" placeholder="备注（如：材料消耗 / 注意事项）" /></div>
        </section>
        <div class="edit-actions">
          <small role="status">{{ cfm.titleOf('save-blueprint', editingId ? '保存' : '添加') }}</small>
          <button class="cancel-btn" @click="cancelEdit">取消</button>
          <button class="save-btn" data-sfx-overcharge :style="cfm.styleOf('save-blueprint')" :title="cfm.titleOf('save-blueprint', editingId ? '保存' : '添加')" @click="saveBlueprint">{{ editingId ? '保存' : '添加' }}</button>
        </div>
      </div>
    </div>
  </div>

  <Teleport to="body">
    <div v-if="renewal" class="modal-mask" @click.self="cancelRenewal" @keydown.esc="!$event.isComposing && cancelRenewal()">
      <div class="edit-popup pd-popup">
        <h4>续费确认</h4>
        <div class="drawer-content">

          <!-- 与「详细信息」窗口同一套版式：名称行 + detail-grid 分组 -->
          <div class="pd-head">
            <div class="pd-head-main renew-head-line">
              <span class="pd-name">{{ renewal.candidate.gameName || renewal.candidate.game || '未命名' }}</span>
              <span class="renew-sep">|</span>
              <span class="pd-sub">{{ renewal.candidate.service || '—' }} · 托管续期</span>
              <span class="renew-sep">|</span>
              <span class="pd-state pd-state-active">续费</span>
            </div>
          </div>

          <div class="detail-grid">
            <p class="detail-section">原项目</p>
            <div class="detail-field"><span class="dl">账号</span>
              <span class="dv">{{ renewal.candidate.account || '—' }}</span>
            </div>
            <div class="detail-field"><span class="dl">游戏</span>
              <span class="dv">{{ renewal.candidate.gameName || renewal.candidate.game || '—' }}</span>
            </div>
            <div class="detail-field"><span class="dl">原周期</span>
              <span class="dv">{{ renewal.prevStart }} → {{ renewal.prevEnd }}</span>
            </div>
            <div class="detail-field"><span class="dl">原收费</span>
              <span class="dv mono">¥{{ renewal.candidate.totalFee || 0 }}</span>
            </div>

            <p class="detail-section">本次续费</p>
            <div class="detail-field"><span class="dl">加天数</span>
              <input ref="renewalInput" type="number" min="1" v-model.number="renewalDays" class="pd-inp" />
            </div>
            <div class="detail-field"><span class="dl">收费金额</span>
              <input type="number" min="0" v-model.number="renewalAmount" class="pd-inp" />
            </div>
            <div class="detail-field"><span class="dl">收费日期</span>
              <input type="date" v-model="renewalPaidAt" class="pd-inp" />
            </div>
            <div class="detail-field"><span class="dl">新结束日</span><span class="dv mono">{{ renewalEnd }}</span></div>

            <p class="detail-section">说明</p>
            <div class="detail-field full-row"><span class="dl">处理方式</span>
              <span class="dv">在原项目上加天数并记一笔收费，不新建项目</span>
            </div>
          </div>
        </div>
        <div class="edit-actions">
          <button class="save-btn" data-sfx-overcharge :style="cfm.styleOf('confirm-renewal')" :title="cfm.titleOf('confirm-renewal', '确认加天数')" @click="confirmRenewal">确认加天数</button>
          <button class="cancel-btn" @click="cancelRenewal">取消</button>
        </div>
      </div>
    </div>
  </Teleport>

  <Teleport to="body">
    <div v-if="servicePanelOpen" class="sb-panel" :style="servicePanelStyle" @click.stop>
      <div v-if="!serviceOptions.length" class="sb-empty">无可选项</div>
      <div v-for="(s, i) in serviceOptions" :key="i" class="sb-option" @click="pickService(s)">{{ s }}</div>
    </div>
  </Teleport>
</template>

<script>
export default { name: 'AddPage' }
</script>
<script setup>
import { computed, ref, watch, onMounted, nextTick, onUnmounted } from 'vue'
import { useEditState } from '@/composables/useEditState'
import { maskAccount, getDisplayName, PLATFORM_OPTIONS } from '@/domain/mask.js'
import { gameOptions as buildGameOptions, serviceNames, findGame, gameKeyOf } from '@/domain/games.js'
import { isClosed } from '@/domain/project.js'
import { createProject, updateProject, findRenewalCandidate, addHostingPeriod } from '@/services/projectService.js'
import { projectsRepo, completionsRepo, gamesRepo, blueprintsRepo, blueprintGroupsRepo } from '@/data/repos.js'
import { blueprintCopy, normalizeHex } from '@/domain/blueprints.js'
import { readRememberedServices, rememberService as rememberServiceName } from '@/data/service-memory.js'
import { newId } from '@/domain/completion.js'
import { addMonth, addDays, fmtDate, isYmd, todayLocal, naturalMonthDays, nextCycleStart } from '@/utils/date'
import { useConfirmClick } from '@/composables/useConfirmClick.js'
import SelectBox from '@/components/SelectBox.vue'
import ColorPicker from '@/components/ColorPicker.vue'
import { usePageEnter } from '@/composables/usePageEnter.js'

const { editType, editRecord, clearEdit } = useEditState()
// 多次点击确认（所有写操作统一走这套机制）
const cfm = useConfirmClick()

// 入场动画（统一节奏见 composables/usePageEnter）
const { entered } = usePageEnter()

const activeTab = ref('tasks')
onMounted(() => {
  if (editType.value === 'blueprints') activeTab.value = 'blueprints'
  if (editType.value === 'accounts') activeTab.value = 'tasks'
})
function switchTab(tab) { activeTab.value = tab }

const editingId = computed(() => editRecord.value?.id || null)

const defaultTask = () => ({
  account: '', game: '', service: '', status: 1,
  remainingDays: '', hostDays: '', note: '', password: '',
  wechatName: '', qqName: '', bilibiliName: '', xiaohongshuName: '', douyinName: '',
  preferredPlatform: 'wechat',
  totalFee: '', actualFee: '', delayedFee: '',
})
const defaultBlueprint = () => ({
  code: '', name: '', land: '', products: '', source: '', note: '', color: '', group: ''
})

// ── 表单字段白名单 ──
// 表单只承载「用户能编辑的字段」。记录里的 id / createdAt / host / payments / prevTaskId
// 等都不是表单内容：一旦被带进表单，取消编辑后再新增就会复用旧 id、继承别人的收费记录。
// 白名单直接取自两个默认表单的键，以后加表单项只需改 defaultTask / defaultBlueprint。
const TASK_FORM_FIELDS = Object.keys(defaultTask())
const BLUEPRINT_FORM_FIELDS = Object.keys(defaultBlueprint())

function pickFormFields(src, fields) {
  const out = {}
  if (!src) return out
  fields.forEach(k => { if (src[k] !== undefined) out[k] = src[k] })
  return out
}

const taskForm = ref(defaultTask())
const blueprintForm = ref(defaultBlueprint())
const showAccountInput = ref(false)
const showPasswordInput = ref(false)

// ══════ 一键补全：选择已有记录 ══════
const existingTasks = computed(() => projectsRepo.state.value.filter(r => r.status !== 0 && !isClosed(r)))
const existingCompletions = computed(() => completionsRepo.state.value)
const selectedTemplate = ref('')

// ══════ 服务项目（游戏目录 + 手动输入记忆 + 历史记录，合并去重）══════
// 手动记忆那一份走 data/service-memory.js（该键的读写规则都在那里，页面不直接碰存储）
const rememberedServices = ref(readRememberedServices())
const serviceOptions = computed(() => {
  const game = findGame(gamesRepo.state.value, taskForm.value.game)
  const out = []
  const seen = new Set()
  const push = (s) => {
    const v = String(s || '').trim()
    if (v && !seen.has(v)) { seen.add(v); out.push(v) }
  }
  // 1. 当前游戏维护的服务项目  2. 手动记忆过的服务  3. 历史执行记录里的服务
  serviceNames(game).forEach(push)
  rememberedServices.value.forEach(push)
  completionsRepo.state.value.forEach(c => push(c.service))
  return out
})
function rememberService(name) {
  rememberedServices.value = rememberServiceName(name)
}

// 服务项目下拉面板（定位 + 开关）
const servicePanelOpen = ref(false)
const serviceBtnRef = ref(null)
const servicePanelStyle = ref({})
function updateServicePanelPos() {
  const el = serviceBtnRef.value
  if (!el || !servicePanelOpen.value) return
  const r = el.getBoundingClientRect()
  const h = Math.min(240, serviceOptions.value.length * 28 + 8)
  let top = r.bottom + 2
  if (top + h > window.innerHeight) top = Math.max(4, r.top - h - 2)
  const w = r.right - el.previousElementSibling.getBoundingClientRect().left
  let left = r.right - w
  if (left < 4) left = 4
  servicePanelStyle.value = { position: 'fixed', top: top + 'px', left: left + 'px', width: w + 'px', maxHeight: '240px' }
}
function toggleServicePanel() {
  servicePanelOpen.value = !servicePanelOpen.value
  if (servicePanelOpen.value) { updateServicePanelPos(); nextTick(updateServicePanelPos) }
}
function pickService(s) { taskForm.value.service = s; servicePanelOpen.value = false }
function onSvcDocClick(e) {
  if (!servicePanelOpen.value) return
  if (serviceBtnRef.value && serviceBtnRef.value.contains(e.target)) return
  servicePanelOpen.value = false
}

// 下拉选项：游戏来自「游戏管理」目录（新增游戏后自动出现）
const gameOptions = computed(() => buildGameOptions(gamesRepo.state.value))
const statusOptions = [{ value: 1, label: '未完成（单次）' }, { value: 2, label: '托管' }]
const platformOptions = PLATFORM_OPTIONS
// 补全下拉：同一账号 + 同一游戏只留最新一条 —— 否则一个账号开过多期托管，
// 列表里会堆出一堆「[代办] 某某 | 138****0001」，看着完全一样，根本分不清。
const templateOptions = computed(() => {
  const out = []
  const seen = new Set()
  const add = (value, label, key) => {
    if (seen.has(key)) return
    seen.add(key)
    out.push({ value, label })
  }
  // 最近创建的排前面，去重时留下最新的那条
  const tasks = [...existingTasks.value].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
  for (const t of tasks) {
    add('task:' + t.id, '[代办] ' + (getDisplayName(t) || '未命名') + ' | ' + maskAccount(t.account), 't|' + (t.account || '') + '|' + (t.game || ''))
  }
  // 执行记录按发生顺序追加，补全仍要取同一账号最近一次的资料。
  const completedAt = c => [c.completedDate || c.date, c.time].join(' ')
  const completions = [...existingCompletions.value].reverse().sort((a, b) => completedAt(b).localeCompare(completedAt(a)))
  for (const c of completions) {
    add('completion:' + c.id, '[记录] ' + (c.displayName || getDisplayName(c) || '未命名') + ' | ' + maskAccount(c.account), 'c|' + (c.account || '') + '|' + (c.game || ''))
  }
  return out
})
function applyTemplate() {
  if (!selectedTemplate.value) return
  const [type, id] = selectedTemplate.value.split(':')
  let t = null
  if (type === 'completion') t = existingCompletions.value.find(r => r.id === id)
  else t = existingTasks.value.find(r => r.id === id)
  if (t) {
    // 只取表单字段：不复制 id / host / payments 等非表单内容
    const fields = pickFormFields(t, TASK_FORM_FIELDS)
    // 完成记录按 wasHosting 判定；代办项目保留原状态（托管→托管，单次→单次）
    const finalStatus = type === 'completion'
      ? (t.wasHosting ? 2 : 1)
      : (Number(t.status) === 2 ? 2 : 1)
    taskForm.value = { ...defaultTask(), ...fields, status: finalStatus }
  }
}

// 编辑态填充：把记录里的托管周期映射成表单的扁平字段（「托管天数」），
// 否则编辑时「托管天数」是空的 —— 用户就改不了天数。
// 游戏字段统一成游戏 id（老数据可能存的是游戏名），下拉才能正确选中。
// 只取表单字段：id / createdAt / host / payments 不进表单（否则取消编辑后再新增会复用旧 id）。
function fillTaskForm(rec) {
  const host = rec.host || {}
  const days = Number(host.cycleDays) || 0
  taskForm.value = {
    ...defaultTask(),
    ...pickFormFields(rec, TASK_FORM_FIELDS),
    game: gameKeyOf(gamesRepo.state.value, rec.game),
    hostDays: days > 0 ? days : '',
  }
}

onMounted(() => {
  // 数据补齐统一在 src/main.js 的 hydrateAll() 里做
  if (editRecord.value && editType.value === 'accounts') {
    fillTaskForm(editRecord.value)
  }
})

// 游戏目录可能在挂载后才补齐（hydrateAll）：数据到了之后再补默认游戏
watch(gameOptions, (opts) => {
  if (!taskForm.value.game && opts.length) taskForm.value.game = opts[0].value
}, { immediate: true })

// 编辑目标变化时同步表单：避免编辑另一条记录时表单残留上一条的数据
watch([editRecord, editType], ([rec, type]) => {
  if (!rec) return
  if (type === 'blueprints') blueprintForm.value = { ...defaultBlueprint(), ...pickFormFields(rec, BLUEPRINT_FORM_FIELDS) }
  if (type === 'accounts') fillTaskForm(rec)
}, { immediate: true })

// ══════ 蓝图记录（统一经由 Repository） ══════
const blueprintGroups = blueprintGroupsRepo.state
function rememberBlueprintGroup(name) {
  const v = String(name || '').trim()
  if (!v || blueprintGroups.value.includes(v)) return
  blueprintGroupsRepo.save([...blueprintGroups.value, v])
}

// ══════ 以已有蓝图为基础（仅新增时可选）══════
// 深拷贝为独立草稿：对草稿的任何修改都不会写回原蓝图。
const selectedBlueprint = ref('')
const blueprintTemplateOptions = computed(() => blueprintsRepo.state.value.map(b => ({
  value: 'bp:' + b.id,
  label: (b.group ? '[' + b.group + '] ' : '') + (b.name || b.code || '未命名'),
})))
function applyBlueprintTemplate() {
  if (!selectedBlueprint.value) return
  const src = blueprintsRepo.find(selectedBlueprint.value.replace(/^bp:/, ''))
  if (!src) return
  blueprintForm.value = { ...defaultBlueprint(), ...blueprintCopy(src) }
}
// ══════ 续费 = 在已有项目上加天数 + 记一笔收费（不新建项目）══════
const renewal = ref(null)
const renewalInput = ref(null)
watch(renewal, value => {
  if (value) {
    renewalInput.value?.focus()
    renewalInput.value?.select()
  }
}, { flush: 'post' })
const renewalDays = ref(30)
const renewalAmount = ref(0)
const renewalPaidAt = ref('')
const renewalEnd = computed(() => {
  const r = renewal.value
  if (!r) return ''
  const n = Math.max(1, Math.round(Number(renewalDays.value) || 0))
  return addDays(r.prevEnd, n)
})
function openRenewalPrompt(candidate, form) {
  const host = candidate.host || {}
  const prevStart = isYmd(host.startDate) ? host.startDate : fmtDate(candidate.createdAt)
  const prevEnd = isYmd(host.endDate) ? host.endDate : addMonth(prevStart)
  renewal.value = { candidate, form, prevStart, prevEnd }
  // 天数：优先用本次表单填的「托管天数」，留空则按新周期所在自然月的实际天数（28/30/31）
  const formDays = Number(form && form.hostDays)
  renewalDays.value = Number.isFinite(formDays) && formDays > 0
    ? Math.round(formDays)
    : Math.max(1, naturalMonthDays(nextCycleStart(prevEnd, todayLocal())) || 30)
  const fee = form && form.actualFee !== '' && form.actualFee != null ? form.actualFee : (form && form.totalFee)
  renewalAmount.value = Number(fee) || 0
  renewalPaidAt.value = todayLocal()
}
function confirmRenewal() {
  const r = renewal.value
  if (!r) return
  if (!cfm.trigger('confirm-renewal')) return
  const n = Math.max(1, Math.round(Number(renewalDays.value) || 0))
  addHostingPeriod(r.candidate.id, {
    days: n,
    amount: Number(renewalAmount.value) || 0,
    paidAt: renewalPaidAt.value,
  })
  rememberService(r.form.service)
  renewal.value = null
  clearEdit()
  resetForms()
}
function cancelRenewal() {
  cfm.reset('confirm-renewal')
  renewal.value = null
}

function saveTask() {
  const data = { ...taskForm.value }
  if (editingId.value) {
    if (!cfm.trigger('save-task')) return
    updateProject(String(editingId.value), data)
    rememberService(data.service)
    clearEdit()
    resetForms()
    return
  }
  // 新增托管且同账号已有生效托管 → 询问是否作为「续费」，不静默沿用日期
  if (Number(data.status) === 2 && data.account) {
    const candidate = findRenewalCandidate({ account: data.account, game: data.game })
    if (candidate) { openRenewalPrompt(candidate, data); return }
  }
  if (!cfm.trigger('save-task')) return
  createProject(data)
  rememberService(data.service)
  clearEdit()
  resetForms()
}

function saveBlueprint() {
  if (!cfm.trigger('save-blueprint')) return
  const data = { ...blueprintForm.value }
  // 颜色落库前规范化：空值与非法值不会写进记录（字号已下线，不再写入该字段）
  data.color = normalizeHex(data.color)
  if (editingId.value) {
    const patch = { ...data }
    delete patch.id
    blueprintsRepo.update(String(editingId.value), patch)
  } else {
    blueprintsRepo.add({ ...data, id: newId('bp') })
  }
  rememberBlueprintGroup(data.group)
  clearEdit()
  resetForms()
}

// 表单复位：保存 / 取消 / 续费完成 三条路径共用。
// 之前只有保存路径复位，取消后表单仍留着上一条记录的内容（含旧 id），
// 再次「新增」就会带着它提交 —— 因此这里统一成一个入口。
function resetForms() {
  taskForm.value = defaultTask()
  taskForm.value.game = gameOptions.value[0]?.value || ''
  blueprintForm.value = defaultBlueprint()
  selectedTemplate.value = ''
  selectedBlueprint.value = ''
  showAccountInput.value = false
  showPasswordInput.value = false
  servicePanelOpen.value = false
  renewal.value = null
}

function cancelEdit() {
  clearEdit()
  resetForms()
}
function onKeydown(e) {
  if (e.key !== 'Escape') return
  if (servicePanelOpen.value) { servicePanelOpen.value = false; return }
  if (renewal.value) { cancelRenewal(); return }
  cancelEdit()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
onMounted(() => document.addEventListener('click', onSvcDocClick))
onUnmounted(() => document.removeEventListener('click', onSvcDocClick))
</script>

<style scoped>
.svc-drop-btn { padding: 0 16px; font-size: 16px; }
.record-page { display: flex; flex-direction: column; }
.record-page .view-tabs { flex: none; }
.record-page .inline-edit { padding: 0; min-height: 0; background: transparent; overflow: auto; scrollbar-width: thin; }
.record-page .edit-form { margin: 0 auto; width: min(100%, 1240px); padding: 18px var(--page-gutter) 0; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: stretch; }
.record-group { min-width: 0; background: var(--bg-primary); border: 1px solid var(--border-color); padding: 0 18px 16px; display: flex; flex-direction: column; gap: 10px; }
.record-group h3 { margin: 0 -18px 4px; padding: 10px 16px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid var(--border-color); font-size: 14px; background: var(--bg-secondary); }
.record-group h3 b { font: 700 12px var(--font-mono); padding: 2px 5px; color: var(--btn-hover-text); background: var(--btn-hover-bg); }
.record-group .form-row { min-width: 0; min-height: 32px; }
.record-group .form-row label { width: 76px; opacity: 1; font-weight: 500; font-size: 13px; font-family: inherit; }
.record-group .form-row input, .record-group .form-row :deep(.sb-trigger), .record-group .pwd-toggle { height: 32px; min-width: 0; font-size: 13px; }
.record-group .form-row input { padding-inline: 9px; scroll-margin-block: 70px; }
.record-group .form-row:focus-within label { font-weight: 800; }
.record-group .form-row input:focus { outline: 2px solid var(--text-primary); outline-offset: 1px; }
.record-group .form-hint { font-size: 12px; opacity: .75; }
.record-wide { grid-column: 1 / -1; }
.record-fees { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); column-gap: 24px; }
.record-fees h3 { grid-column: 1/-1; }
.record-fees input { font-variant-numeric: tabular-nums; }
.record-page .edit-actions { position: sticky; bottom: 0; z-index: 3; margin: 0; padding: 12px 0 16px; justify-content: flex-end; align-items: center; background: var(--bg-primary); border-top: 1px solid var(--border-color); }
.record-page .edit-actions button { flex: 0 0 128px; min-height: 36px; }
.record-page .edit-actions small { margin-right: auto; font-size: 12px; }
@media (max-width: 990px) {
  .record-page .edit-form { grid-template-columns: minmax(0,1fr); }
  .record-fees { display: flex; }
}
@media (max-height: 860px) {
  .record-page .edit-form { gap: 14px; padding-top: 16px; }
  .record-group { row-gap: 8px; padding-bottom: 12px; }
  .record-group h3 { padding-block: 7px; margin-bottom: 2px; }
}
</style>
