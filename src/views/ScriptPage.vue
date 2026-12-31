<template>
  <div class="local-music script-page" :class="{ entered: entered }">
    <div class="local-header">
      <div>
        <h2>话术速查</h2>
        <p class="desc">选择项目后，模板中的变量会自动替换为项目内容</p>
      </div>
      <div class="sc-head-tools">
        <button class="sc-btn-sm" title="信誉链接与联系方式" @click="settingsOpen = true">设置</button>
      </div>
    </div>

    <div class="sc-layout">
      <!-- ══ 左栏：项目（游戏按钮切换，按类别分行） ══ -->
      <aside class="sc-side">
        <div class="sc-side-head">
          <span class="sc-step">01</span>
          <span class="sc-side-title">项目</span>
          <span class="sc-side-count">{{ projectCount }}</span>
        </div>

        <div class="sc-game-tabs">
          <button
            v-for="g in gameGroups"
            :key="g.id"
            class="sc-game-btn"
            :class="{ active: activeGameId === g.id }"
            :title="g.name + ' · ' + g.services.length + ' 个项目'"
            @click="activeGameId = g.id"
          >{{ g.name }}<em>{{ g.services.length }}</em></button>
        </div>

        <input class="sc-project-search" type="search" v-model="projectFilter" placeholder="搜索当前游戏的分类或项目" aria-label="搜索当前游戏的分类或项目" @keydown.esc.stop="projectFilter = ''" />
        <div class="sc-side-body">
          <div v-for="c in visibleCats" :key="c.cat" class="sc-cat-row">
            <div class="sc-cat-label">
              <span>{{ c.cat }}</span>
              <span class="sc-cat-count">{{ c.items.length }}</span>
            </div>
            <div class="sc-cat-items">
              <button
                v-for="s in c.items"
                :key="s.id"
                class="sc-proj-btn"
                :class="{ active: isActive(s), 'is-off': s.enabled === false }"
                :title="projectSnippet(s) + (s.enabled === false ? '（数据管理里已停用，不计入文案的价目段）' : '')"
                @click="pickProject(activeGroup, s)"
              >{{ s.name }}<em v-if="s.price !== '' && s.price != null">{{ s.price }}r</em></button>
            </div>
          </div>
          <p v-if="projectFilter && !visibleCats.length" class="sc-empty-hint">没有匹配的项目</p>
          <p v-else-if="!visibleProjects.length" class="sc-empty-hint">
            {{ projectCount ? '这个游戏还没有项目。' : '数据管理里还没有项目 —— 先去加一条。' }}
          </p>
        </div>
      </aside>

      <!-- ══ 右栏：模板 + 预览 ══ -->
      <section class="sc-main">
        <!-- 预览在上：填好变量后的成品，写完就能直接复制 -->
        <div class="sc-block-head">
          <span class="sc-step">02</span>
          <span class="sc-block-title" title="模板填好变量后的成品">预览</span>
          <button class="sc-btn-sm is-primary sc-copy" title="复制预览内容" @click="copyPreview">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12" rx="0"/><path d="M5 15V5a2 2 0 012-2h10"/></svg>
            <span>复制</span>
          </button>
        </div>

        <pre class="sc-preview" tabindex="0" aria-label="话术预览" :class="{ 'is-empty': !previewText.trim() }">{{ previewText || '在下方编写模板，或点「插入变量」' }}</pre>

        <!-- 模板在下：用 {变量} 决定内容与顺序 -->
        <div class="sc-block-head is-template">
          <span class="sc-step">03</span>
          <span class="sc-block-title" title="用 {变量} 决定内容与顺序">模板</span>
          <button class="sc-btn-sm sc-insert" title="把变量插到光标处" @click="openVarPicker">插入变量</button>
        </div>

        <!-- 快捷按钮：点一下把这段文本插进模板（保留 {}，之后点项目就会跟着变） -->
        <div class="sc-btn-row">
          <button
            v-for="b in buttons"
            :key="b.id"
            class="sc-qbtn"
            :title="b.body"
            @click="insertButton(b)"
          >{{ b.title }}</button>
          <button class="sc-qbtn is-add" title="新建 / 编辑 / 删除快捷按钮" @click="openBtnManager">按钮管理</button>
        </div>

        <div class="sc-editor">
          <textarea
            ref="tplRef"
            v-model="template"
            class="sc-textarea"
            aria-label="话术模板"
            spellcheck="false"
            placeholder="例如：{service}{price}r，板板好这里{sign}～可接{games}{price_list}"
            @input="scheduleSave"
          ></textarea>
          <div class="sc-editor-foot">
            <span class="sc-count">{{ template.length }} 字 · {{ pickedLabel || '未选项目' }}</span>
            <span class="sc-actions">
              <button class="sc-btn-sm" title="清空模板" @click="clearTemplate">清空</button>
            </span>
          </div>
        </div>

        <p class="sc-notice" v-if="notice">{{ notice }}</p>
      </section>
    </div>

    <!-- ══ 设置抽屉：只有信誉链接与联系方式 ══ -->
    <div class="modal-mask" v-if="settingsOpen" @click.self="settingsOpen = false">
      <div class="edit-popup pd-popup sc-drawer" @keydown.esc="closeSettings">
        <h4>话术设置</h4>
        <div class="drawer-content">
          <p class="detail-section">基础信息</p>
          <div class="sc-form">
            <div class="sc-field is-wide">
              <label>信誉链接</label>
              <input ref="linkRef" v-model="link" class="sc-link-inp" placeholder="http://t.cn/…" title="模板里的 {link} 会填这个" @change="saveLink" />
            </div>
            <div class="sc-field">
              <label>QQ</label>
              <input v-model="contact.qq" class="sc-input" placeholder="123456" title="模板里的 {qq}" @change="saveContact" />
            </div>
            <div class="sc-field">
              <label>微信</label>
              <input v-model="contact.wechat" class="sc-input" placeholder="your_wechat" title="模板里的 {wechat}" @change="saveContact" />
            </div>
          </div>
        </div>
        <div class="edit-actions">
          <button class="cancel-btn" @click="settingsOpen = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 变量选择：点一下插到模板光标处 -->
    <div class="modal-mask" v-if="varPickerOpen" @click.self="varPickerOpen = false">
      <div class="edit-popup pd-popup sc-var-popup" @keydown.esc="!$event.isComposing && (varPickerOpen = false)">
        <h4>插入变量</h4>
        <div class="drawer-content">
          <DrawerSearch ref="varSearch" v-model="varQuery" label="搜索变量名或用途" @submit="matchedVars.length && insertVar(matchedVars[0])" />
          <p class="sc-var-title">{{ matchedVars.length ? '点击插入到光标处，回车插入首项' : '没有匹配的变量' }}</p>
          <div class="sc-var-grid">
            <button
              v-for="v in matchedVars"
              :key="v.key"
              class="sc-var-cell"
              :title="'例：' + v.sample"
              @click="insertVar(v)"
            >
              <code class="sc-var-code">{{ '{' + v.key + '}' }}</code>
              <span class="sc-var-label">{{ v.label }}</span>
            </button>
          </div>
        </div>
        <div class="edit-actions">
          <button class="cancel-btn" @click="varPickerOpen = false">关闭</button>
        </div>
      </div>
    </div>

    <!-- 按钮管理：列表（编辑 / 删除）+ 下方新建或编辑当前按钮 -->
    <div class="modal-mask" v-if="btnManagerOpen" @click.self="closeBtnManager">
      <div class="edit-popup pd-popup sc-btn-popup" @keydown.esc="!$event.isComposing && closeBtnManager()"
        @keydown.ctrl.enter="!$event.isComposing && !$event.repeat && saveButton($event)">
        <h4>按钮管理</h4>
        <div class="drawer-content">

          <div class="sc-manage-tools" v-if="buttons.length">
            <DrawerSearch v-model="btnQuery" label="搜索按钮名称或文本" @submit="matchedButtons.length && editButton(matchedButtons[0])" />
            <button class="sc-btn-sm" @click="editButton()">＋ 新建</button>
          </div>
          <div class="sc-btn-manage-list" v-if="matchedButtons.length">
            <div
              v-for="b in matchedButtons"
              :key="b.id"
              class="sc-btn-manage-item"
              :class="{ active: btnDraft.id === b.id }"
            >
              <button class="sc-manage-name" :title="b.body" @click="editButton(b)">{{ b.title }}</button>
              <span class="sc-manage-actions">
                <button class="sc-btn-sm" @click="editButton(b)">编辑</button>
                <button class="sc-btn-sm" @click="editButton(b, true)">建副本</button>
                <button class="sc-btn-sm is-danger" @click="removeButton(b)">删除</button>
              </span>
            </div>
          </div>
          <p class="sc-empty-hint" v-else-if="buttons.length">没有匹配的按钮</p>

          <p class="detail-section">{{ btnDraft.id ? '编辑按钮' : '新建按钮' }}</p>

          <div class="sc-field">
            <label>名称</label>
            <input ref="btnNameRef" v-model="btnDraft.title" class="sc-input" maxlength="40" placeholder="按钮上显示的字，例如：开场" />
          </div>

          <div class="sc-field is-body">
            <label>文本</label>
            <textarea ref="btnTextRef" v-model="btnDraft.body" class="sc-textarea sc-btn-textarea"
              spellcheck="false" placeholder="可插入下方变量，例如「你好，我是{sign}」"></textarea>
          </div>
          <p class="sc-var-title">插入变量</p>
          <div class="sc-var-grid">
            <button
              v-for="v in SCRIPT_VARS"
              :key="'b-' + v.key"
              class="sc-var-cell"
              :title="'例：' + v.sample"
              @click="appendVarToButton(v)"
            >
              <code class="sc-var-code">{{ '{' + v.key + '}' }}</code>
              <span class="sc-var-label">{{ v.label }}</span>
            </button>
          </div>

        </div>
        <div class="edit-actions">
          <button class="cancel-btn" @click="closeBtnManager">关闭</button>
          <button class="save-btn" title="Ctrl + Enter" :disabled="!btnDraft.title.trim() && !btnDraft.body.trim()" @click="saveButton">{{ btnDraft.id ? '保存修改' : '新建按钮' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import DrawerSearch from '@/components/DrawerSearch.vue'
import { gamesRepo } from '@/data/repos.js'
import { priceKeyOf } from '@/domain/games.js'
import { usePrices } from '@/composables/usePrices.js'
import { copyText } from '@/utils/clipboard.js'
import { APP_SIGN } from '@/data/app-info.js'
import { usePageEnter } from '@/composables/usePageEnter.js'
import {
  SCRIPT_VARS, projectSnippet, buildPriceBlock, fillScript, scriptContext,
  readTemplate, writeTemplate, readScriptLink, writeScriptLink, readContact, writeContact,
  readButtons, writeButtons, normalizeButton,
} from '@/data/scripts.js'

const { entered } = usePageEnter()
const { getGame } = usePrices()

// ── 左栏：数据管理里的全部游戏与项目 ──
//   · 游戏与服务（games[].services）
//   · 价格表里的条目（prices[key].categories[].items）
// 两边合并、按「名称 + 价格」去重；停用的也列出来（弱化显示）。
const gameGroups = computed(() => (gamesRepo.state.value || [])
  .filter(g => g && !g.archived)
  .map(g => {
    const priceKey = priceKeyOf(gamesRepo.state.value, g.id)
    const cats = ((getGame(priceKey) || {}).categories || [])
      // 与价格一览一致：数据管理里隐藏的分类 / 项目在展示、导出、文案里都跳过，
      // 数据本身完整保留（hidden 标记只在展示层生效）
      .filter(c => c && !c.hidden)
      .map(c => ({ ...c, items: (c.items || []).filter(it => it && !it.hidden) }))
    const fromPrice = cats.flatMap(c => (c.items || []).map(it => ({
      id: 'p:' + String(it.name || '') + '|' + String(it.price ?? ''),
      name: it.name,
      price: it.price,
      note: it.note || '',
      cat: c.name || '未分类',
      enabled: it.enabled !== false,
    })))
    const fromServices = (g.services || []).map(s => ({
      id: 's:' + s.id,
      name: s.name,
      price: s.price,
      note: s.note || '',
      cat: '游戏与服务',
      enabled: s.enabled !== false,
    }))
    const seen = new Set()
    const services = []
    for (const it of [...fromServices, ...fromPrice]) {
      const name = String(it.name || '').trim()
      if (!name) continue
      const key = name + '|' + String(it.price ?? '')
      if (seen.has(key)) continue
      seen.add(key)
      services.push({ ...it, name })
    }
    // 文案用的分类：按名称继承停用状态 —— 服务目录里停用的项目，
    // 价目段里的同名条目同样不出现（价格表和游戏目录是两份数据）
    const disabledNames = new Set(
      services.filter(sv => sv.enabled === false).map(sv => sv.name),
    )
    const catsForText = cats.map(c => ({
      ...c,
      items: (c.items || []).map(it => ({
        ...it,
        enabled: it.enabled !== false && !disabledNames.has(String(it.name || '').trim()),
      })),
    }))
    return { id: g.id, name: g.name, services, cats: catsForText }
  })
  .filter(g => g.services.length))

const projectCount = computed(() => gameGroups.value.reduce((n, g) => n + g.services.length, 0))
const activeGameId = ref('')
watch(gameGroups, (list) => {
  if (!list.some(g => g.id === activeGameId.value)) {
    activeGameId.value = list.length ? list[0].id : ''
  }
}, { immediate: true })
const activeGroup = computed(() => gameGroups.value.find(g => g.id === activeGameId.value) || null)
const visibleProjects = computed(() => (activeGroup.value && activeGroup.value.services) || [])
const projectFilter = ref('')
watch(activeGameId, () => { projectFilter.value = '' })
const visibleCats = computed(() => {
  const needle = projectFilter.value.trim().toLowerCase()
  const order = []
  const map = new Map()
  for (const s of visibleProjects.value) {
    const cat = s.cat || '未分类'
    if (needle && ![cat, s.name].some(text => String(text).toLowerCase().includes(needle))) continue
    if (!map.has(cat)) { map.set(cat, []); order.push(cat) }
    map.get(cat).push(s)
  }
  return order.map(cat => ({ cat, items: map.get(cat) }))
})

const selected = ref({ gameId: '', serviceId: '' })
const selectedGame = computed(() => gameGroups.value.find(g => g.id === selected.value.gameId) || activeGroup.value)
const selectedService = computed(() => {
  const g = selectedGame.value
  if (!g) return null
  return g.services.find(s => s.id === selected.value.serviceId) || g.services[0] || null
})
function isActive(s) {
  return selected.value.gameId === activeGameId.value && selected.value.serviceId === s.id
}
function pickProject(g, s) {
  if (!g) return
  selected.value = { gameId: g.id, serviceId: s.id }
  flash('已选「' + projectSnippet(s) + '」')
}
const pickedLabel = computed(() => (selectedService.value ? projectSnippet(selectedService.value) : ''))

// ── 变量取值 ──
const link = ref(readScriptLink())
const contact = ref(readContact())

const allGamesText = computed(() => gameGroups.value.map(g => g.name).join(' | '))
const priceListCurrent = computed(() => {
  const g = selectedGame.value
  if (!g) return ''
  return buildPriceBlock(g.name, g.cats)
})
const priceListAll = computed(() => gameGroups.value
  .map(g => buildPriceBlock(g.name, g.cats))
  .filter(Boolean)
  .join('\n\n'))

const ctx = computed(() => scriptContext({
  gameName: selectedGame.value ? selectedGame.value.name : '',
  service: selectedService.value,
  sign: APP_SIGN,
  link: link.value,
  games: allGamesText.value,
  qq: contact.value.qq,
  wechat: contact.value.wechat,
  priceList: priceListCurrent.value,
  priceListAll: priceListAll.value,
}))

// ── 模板 + 预览 ──
const template = ref(readTemplate())
const previewText = computed(() => fillScript(template.value, ctx.value))
let saveTimer = null
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => { saveTimer = null; writeTemplate(template.value) }, 300)
}
function clearTemplate() {
  template.value = ''
  writeTemplate('')
  flash('模板已清空')
}

const notice = ref('')
let noticeTimer = null
function flash(msg) {
  notice.value = msg
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => { notice.value = ''; noticeTimer = null }, 5000)
}

async function copyPreview() {
  const text = previewText.value
  if (!text.trim()) { flash('预览是空的'); return }
  try {
    await copyText(text)
    flash('已复制 ' + text.length + ' 字')
  } catch (e) {
    flash('复制失败：' + (e && e.message ? e.message : e))
  }
}

// ── 快捷按钮：点一下把文本插进模板（**不填变量**，这样之后点项目才会跟着变） ──
const buttons = ref(readButtons())
const btnManagerOpen = ref(false)
const btnDraft = ref({ id: '', title: '', body: '' })
const btnTextRef = ref(null)
const btnNameRef = ref(null)
const btnQuery = ref('')
const matchedButtons = computed(() => buttons.value.filter(b =>
  [b.title, b.body].join(' ').toLowerCase().includes(btnQuery.value.trim().toLowerCase())
))

function openBtnManager() {
  btnQuery.value = ''
  btnDraft.value = { id: '', title: '', body: '' }
  btnManagerOpen.value = true
  nextTick(() => btnNameRef.value?.focus())
}
function canDiscardButton() {
  const { id, title, body } = btnDraft.value
  const saved = buttons.value.find(b => b.id === id)
  return (title === (saved?.title || '') && body === (saved?.body || ''))
    || window.confirm('按钮内容尚未保存，放弃本次修改？')
}
function closeBtnManager() {
  if (canDiscardButton()) btnManagerOpen.value = false
}
function editButton(b, duplicate = false) {
  if (!b || duplicate || b.id !== btnDraft.value.id) {
    if (!canDiscardButton()) return
    btnDraft.value = {
      id: duplicate ? '' : b?.id || '',
      title: duplicate ? b.title.slice(0, 37) + ' 副本' : b?.title || '',
      body: b?.body || '',
    }
  }
  nextTick(() => {
    btnNameRef.value?.focus()
    btnNameRef.value?.select()
  })
}
function saveButton(event) {
  event.preventDefault()
  const next = normalizeButton(btnDraft.value)
  if (!next) { flash('名称和文本至少填一个'); return }
  const list = buttons.value.slice()
  const i = list.findIndex(x => x.id === next.id)
  if (i >= 0) list[i] = next
  else list.push(next)
  buttons.value = writeButtons(list)
  btnQuery.value = ''
  // 留在管理窗口里，表单回到「新建」状态
  btnDraft.value = { id: '', title: '', body: '' }
  flash((i >= 0 ? '已更新按钮「' : '已新建按钮「') + next.title + '」')
}
function removeButton(b) {
  if (!b || !window.confirm('确定删除快捷按钮「' + b.title + '」？')) return
  buttons.value = writeButtons(buttons.value.filter(x => x.id !== b.id))
  if (btnDraft.value.id === b.id) btnDraft.value = { id: '', title: '', body: '' }
  flash('已删除按钮「' + b.title + '」')
}
function appendVarToButton(v) {
  const token = '{' + v.key + '}'
  const body = btnDraft.value.body || ''
  const el = btnTextRef.value
  if (!el) { btnDraft.value.body = body + token; return }
  // 插到光标处；没有焦点就追加到末尾
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : body.length
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start
  btnDraft.value.body = body.slice(0, start) + token + body.slice(end)
  nextTick(() => {
    const pos = start + token.length
    try { el.focus(); el.setSelectionRange(pos, pos) } catch { /* 忽略 */ }
  })
}
/** 点快捷按钮：把这段原文插到模板末尾（变量原样保留） */
function insertButton(b) {
  if (!b || !b.body) return
  const body = template.value
  const glued = !body.trim() || /[\s，,。.！!？?～~]$/.test(body)
    ? b.body
    : '\n' + b.body
  template.value = body + glued
  writeTemplate(template.value)
  flash('已插入「' + b.title + '」')
}

// ── 插入变量 ──
const varPickerOpen = ref(false)
const tplRef = ref(null)
const varQuery = ref('')
const varSearch = ref(null)
const matchedVars = computed(() => SCRIPT_VARS.filter(v =>
  ('{' + v.key + '} ' + v.label).toLowerCase().includes(varQuery.value.trim().toLowerCase())
))
function openVarPicker() {
  varQuery.value = ''
  varPickerOpen.value = true
  nextTick(() => varSearch.value?.focus())
}
async function insertVar(v) {
  varPickerOpen.value = false
  const token = '{' + v.key + '}'
  const el = tplRef.value
  if (!el) { template.value += token; writeTemplate(template.value); return }
  // 插到光标处；没有焦点就追加到末尾
  const start = typeof el.selectionStart === 'number' ? el.selectionStart : template.value.length
  const end = typeof el.selectionEnd === 'number' ? el.selectionEnd : start
  const next = template.value.slice(0, start) + token + template.value.slice(end)
  template.value = next
  writeTemplate(next)
  await nextTick()
  const pos = start + token.length
  try { el.focus(); el.setSelectionRange(pos, pos) } catch { /* 忽略 */ }
}

// ── 设置（只有两项） ──
const settingsOpen = ref(false)
const linkRef = ref(null)
watch(settingsOpen, open => { if (open) nextTick(() => linkRef.value?.focus()) })
function closeSettings(event) {
  if (event.isComposing) return
  event.target.blur()
  settingsOpen.value = false
}
function saveLink() {
  link.value = writeScriptLink(link.value)
  flash('信誉链接已保存')
}
function saveContact() {
  contact.value = writeContact(contact.value)
  flash('联系方式已保存')
}
</script>

<style scoped>
.sc-head-tools { display: flex; align-items: center; gap: 8px; }

.script-page { display: flex; flex-direction: column; overflow: hidden; }
.sc-layout {
  flex: 1; min-height: 0; display: grid;
  grid-template-columns: clamp(300px, 32%, 460px) minmax(0, 1fr);
  gap: 18px;
  align-items: stretch;
  padding: 16px var(--page-gutter);
  box-sizing: border-box;
}

/* ══ 左栏 ══ */
.sc-side {
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.16));
  background: var(--surface-raised);
  display: flex; flex-direction: column;
  min-height: 0;
}
.sc-side-head {
  display: flex; align-items: baseline; gap: 8px;
  padding: 9px 12px;
  border-bottom: 1px solid var(--border-color, rgba(0, 0, 0, 0.14));
}
.sc-side-title { font-size: 13px; font-weight: 800; letter-spacing: 1.6px; }
.sc-side-count { margin-left: auto; font-family: var(--font-mono); font-size: 11px; opacity: 0.6; }

.sc-game-tabs { display: flex; flex-wrap: wrap; gap: 6px; padding: 9px 12px 0; }
.sc-game-btn {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 5px 10px;
  font-family: inherit; font-size: 12px; font-weight: 700;
  cursor: pointer;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: transparent; color: inherit;
}
.sc-game-btn em { font-style: normal; font-family: var(--font-mono); font-size: 10.5px; opacity: 0.6; }
.sc-game-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg); }
.sc-game-btn.active { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.sc-game-btn.active em { opacity: 0.85; }

.sc-project-search {
  margin: 10px 12px 0; flex: none; min-width: 0; height: 32px; padding: 0 10px; color: var(--text-primary);
  background: var(--bg-secondary); border: 1px solid var(--border-color); font-size: 13px;
}
.sc-side .sc-game-tabs { max-height: 128px; overflow-y: auto; scrollbar-width: thin; }
.sc-side .sc-side-body { scrollbar-width: thin; min-height: 0; }
.sc-side .sc-cat-label { font-size: 13px; opacity: 1; position: sticky; top: 0; z-index: 1; background: var(--surface-raised); }
.sc-side .sc-proj-btn { min-height: 32px; max-width: 100%; overflow-wrap: anywhere; }
.sc-side-body { padding: 10px 12px 12px; overflow-y: auto; flex: 1; }
.sc-cat-row { margin-bottom: 12px; }
.sc-cat-row:last-child { margin-bottom: 0; }
.sc-cat-label {
  display: flex; align-items: baseline; gap: 6px;
  margin-bottom: 6px;
  font-size: 11px; font-weight: 800; letter-spacing: 0.08em; opacity: 0.72;
}
.sc-cat-count { font-family: var(--font-mono); font-size: 10px; opacity: 0.7; }
.sc-cat-items { display: flex; flex-wrap: wrap; gap: 6px; }

.sc-proj-btn {
  display: inline-flex; align-items: baseline;
  padding: 5px 10px;
  font-family: inherit; font-size: 12.5px; font-weight: 700;
  cursor: pointer;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: transparent; color: inherit;
  max-width: 100%;
}
.sc-proj-btn em { font-style: normal; margin-left: 2px; font-family: var(--font-mono); font-weight: 900; }
.sc-proj-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg); }
.sc-proj-btn.active { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.sc-proj-btn.is-off { opacity: 0.52; }
.sc-proj-btn.is-off:hover { opacity: 1; }

/* ══ 右栏 ══ */
.sc-main {
  min-width: 0; min-height: 0;
  display: grid; grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(172px, 1fr) auto auto auto;
  overflow-y: auto;
}
.sc-block-head {
  display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap;
  margin-bottom: 10px; padding-bottom: 7px;
  border-bottom: 1px solid var(--border-color, rgba(0, 0, 0, 0.14));
}
.sc-block-head.is-template { margin-top: 20px; }
.sc-step {
  font-family: var(--font-mono); font-size: 11px; font-weight: 700;
  letter-spacing: 0.06em; opacity: 0.5;
}
.sc-block-title { font-size: 13px; font-weight: 800; letter-spacing: 1.6px; }
.sc-insert, .sc-copy { margin-left: auto; }

/* 保留模板编辑空间，余下高度优先给成品预览。 */
.sc-editor {
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: var(--surface-raised);
}
.sc-editor .sc-textarea {
  display: block; width: 100%; box-sizing: border-box;
  height: clamp(124px, 18vh, 224px); min-height: 110px; max-height: 38vh;
  padding: 12px 14px;
  font-family: inherit; font-size: 13.5px; line-height: 1.9;
  border: none; outline: none; resize: vertical;
  background: transparent; color: inherit;
}
.sc-editor-foot {
  display: flex; align-items: center; gap: 10px;
  padding: 8px 12px;
  border-top: 1px solid var(--border-color, rgba(0, 0, 0, 0.12));
}
.sc-count { font-family: var(--font-mono); font-size: 11px; opacity: 0.62; }
.sc-actions { margin-left: auto; display: flex; gap: 8px; }

.sc-preview {
  margin: 0;
  padding: 12px 14px;
  min-height: 0;
  overflow: auto;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: inherit; font-size: 13px; line-height: 1.85;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: var(--surface-sunken);
  color: var(--text-primary);
}
.sc-preview.is-empty { opacity: 0.55; font-style: italic; }

/* 通用小按钮 */
.sc-btn-sm {
  display: inline-flex; align-items: center; gap: 5px;
  padding: 4px 11px;
  font-family: inherit; font-size: 12px;
  cursor: pointer;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.22));
  background: transparent; color: inherit;
}
.sc-btn-sm svg { width: 13px; height: 13px; }
.sc-btn-sm:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg); }
.sc-btn-sm.is-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
.sc-btn-sm.is-primary:hover { opacity: 0.88; }

.sc-empty-hint { margin: 6px 0 0; font-size: 12.5px; opacity: 0.72; }
.sc-notice { margin-top: 10px; font-size: 12px; color: var(--warn); }

/* ── 快捷按钮行 ── */
.sc-btn-row {
  display: flex; flex-wrap: wrap; align-items: stretch; gap: 6px;
  margin-bottom: 12px;
}
.sc-qbtn-cell { display: inline-flex; align-items: stretch; }
.sc-qbtn {
  padding: 5px 11px;
  font-family: inherit; font-size: 12.5px;
  cursor: pointer;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.22));
  background: transparent; color: inherit;
  max-width: 240px;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.sc-qbtn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg); }
.sc-qbtn.is-add { border-style: dashed; opacity: 0.85; }

/* ── 按钮管理列表 ── */
.sc-manage-tools { display: flex; gap: 8px; margin-bottom: 10px; }
.sc-btn-popup .sc-field.is-body { margin-top: 12px; }
.sc-btn-manage-list {
  display: flex; flex-direction: column; gap: 4px;
  max-height: 26vh; overflow-y: auto;
  margin-bottom: 10px;
  padding-right: 2px;
}
.sc-btn-manage-item {
  display: flex; align-items: center; gap: 8px;
  padding: 4px 6px 4px 9px;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.16));
}
.sc-btn-manage-item.active { border-color: var(--accent); background: var(--surface-sunken); }
.sc-manage-name {
  flex: 1 1 auto; min-width: 0;
  text-align: left; font-family: inherit; font-size: 12.5px;
  padding: 2px 0;
  border: none; background: transparent; color: inherit; cursor: pointer;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.sc-manage-name:hover { color: var(--accent); }
.sc-manage-actions { display: flex; gap: 5px; flex: 0 0 auto; }
.sc-manage-actions .sc-btn-sm.is-danger:hover { color: var(--warn); border-color: var(--warn); }

/* ── 快捷按钮编辑弹窗 ── */
.sc-btn-textarea {
  flex: 1; min-width: 0;                /* 撑满标签右侧的宽度（之前没写 flex，被压成 153px） */
  min-height: 160px; max-height: 30vh; resize: vertical; line-height: 1.8;
  font-family: var(--font-mono); font-size: 12.5px; padding: 10px;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: var(--surface-raised); color: inherit;
}
/* 快捷按钮弹窗 */
.sc-btn-popup .sc-var-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.sc-btn-popup .sc-var-cell { padding: 5px 8px; }
.sc-btn-popup .edit-actions { display: flex; gap: 10px; }
.sc-btn-popup .edit-actions .cancel-btn,
.sc-btn-popup .edit-actions .save-btn { flex: 0 0 auto; min-width: 96px; }

/* ── 设置抽屉（只剩基础信息，两列） ── */
.sc-form {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 14px;
  margin: 6px 0 4px;
}
.sc-form .is-wide { grid-column: 1 / -1; }
.sc-field { display: flex; align-items: center; gap: 8px; margin: 0; }
.sc-field > label { flex: 0 0 52px; font-size: 12px; opacity: 0.8; white-space: nowrap; }
.sc-input, .sc-link-inp {
  flex: 1; min-width: 0; padding: 6px 8px;
  font-family: var(--font-mono); font-size: 12.5px;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.2));
  background: var(--surface-raised); color: inherit;
}
.sc-input { font-family: inherit; font-size: 13px; }

/* ── 变量选择弹窗（两个弹窗共用变量网格） ── */
.sc-var-title { margin: 10px 0 6px; font-size: 12px; font-weight: 800; letter-spacing: 0.06em; opacity: 0.8; }
.sc-var-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 4px;
}
.sc-var-cell {
  display: flex; align-items: baseline; gap: 8px;
  padding: 6px 9px;
  text-align: left;
  font-family: inherit; font-size: 12px;
  cursor: pointer;
  border: 1px solid var(--border-color, rgba(0, 0, 0, 0.18));
  background: transparent; color: inherit;
}
.sc-var-cell:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); border-color: var(--btn-hover-bg); }
.sc-var-code { font-family: var(--font-mono); font-size: 11.5px; font-weight: 700; }
.sc-var-label { font-size: 11.5px; opacity: 0.68; }

/* ── 两个侧边窗口：字段标题放在输入框上面（不再左右并排） ── */
.sc-drawer .sc-field,
.sc-btn-popup .sc-field {
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  margin: 0 0 8px;
}
.sc-drawer .sc-field > label,
.sc-btn-popup .sc-field > label {
  flex: 0 0 auto;
  padding-top: 0;
  font-size: 11.5px;
  opacity: 0.75;
}

/* 窄屏：左栏收到上面 */
@media (max-width: 900px) {
  .sc-layout { grid-template-columns: minmax(0, 1fr); }
  .sc-side { max-height: 320px; }
}
</style>
