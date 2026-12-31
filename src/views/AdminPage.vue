<template>
  <div class="local-music admin-page" :class="{ entered: entered }" @keydown.ctrl.s.prevent="section === 'prices' && dirty && saveToLocal()">
    <div class="local-header">
      <div><h2>数据管理</h2><p class="desc">{{ section === 'prices' ? '按游戏维护店铺信息和服务价格，切换游戏前请保存修改。' : '维护游戏目录、简称与启用状态。' }}</p></div>
      <span class="view-tabs" role="group" aria-label="管理内容">
        <button class="tl-entry-btn" :aria-pressed="section === 'prices'" :class="{ active: section === 'prices' }" @click="section = 'prices'">价格数据</button>
        <button class="tl-entry-btn" :aria-pressed="section === 'games'" :class="{ active: section === 'games' }" @click="section = 'games'">游戏与服务</button>
      </span>
    </div>

    <div class="local-toolbar" v-if="section === 'prices'">
      <SelectBox v-model="game" :options="gameOptions" width="174px" />
      <button class="rc-global-btn" @click="addCategory">+ 类别</button>
      <div class="toolbar-spacer"></div>
      <div class="ad-transfers">
        <button class="rc-global-btn" @click="exportCurrentJSON" title="导出当前选中游戏的价格表">导出当前</button>
        <button class="rc-global-btn" @click="downloadAllJSON" title="把全部游戏的价格表导出成一份 JSON（可用于导入）">导出全部</button>
        <button
          class="rc-global-btn"
          title="只导入到当前选中的游戏：可以选单游戏格式 { categories: [...] }，也可以选整份 JSON（只取当前游戏那部分）"
          @click="pickImport('current')"
        >导入当前</button>
        <button
          class="rc-global-btn"
          title="导入整份 JSON：文件里有哪些游戏，就替换哪些游戏的价格表"
          @click="pickImport('all')"
        >导入全部</button>
        <input ref="importRef" type="file" accept="application/json,.json" class="ad-import-file" @change="importJSON" />
      </div>
      <button
        class="rc-global-btn"
        :class="{ 'is-dirty': dirty }"
        :title="dirty ? '保存当前修改（Ctrl+S）' : '当前没有未保存的修改'"
        @click="saveToLocal"
      >{{ dirty ? '保存修改' : '保存' }}</button>
      <span class="ad-import-msg" role="status" v-if="importMsg">{{ importMsg }}</span>
    </div>

    <!-- 游戏与服务：原先的独立「游戏管理」页面已并入此处（不再有独立导航入口，游戏不使用图标） -->
    <GameSection v-if="section === 'games'" />

    <div v-else class="ad-work">
      <aside class="ad-directory">
        <strong>价格目录</strong>
        <input class="ad-inp" type="search" v-model="query" placeholder="搜索类别、项目或编号" aria-label="搜索类别、项目、编号或备注"
          @keydown.enter.prevent="!$event.isComposing && jump(navigation[0], true)" @keydown.esc="query = ''" />
        <nav aria-label="价格目录">
          <button v-for="entry in navigation" :key="entry.index + '-' + entry.item"
            :class="{ active: !query && activeIndex === entry.index }" @click="jump(entry)">
            <span>{{ entry.name }}<small v-if="entry.group">{{ entry.group }}</small></span>
            <small>{{ entry.hidden ? '隐藏' : entry.count }}</small>
          </button>
          <small v-if="!navigation.length">没有匹配项</small>
        </nav>
      </aside>
      <div ref="editor" class="ad-body" @scroll="trackSection">
        <div class="ad-shop">
          <div class="ad-cat-head">
            <span class="ad-cat-name">店铺信息</span>
            <button
              class="ad-add-item"
              :title="shopHidden ? '价格表当前不显示店铺信息，点此恢复显示' : '隐藏后价格表将不显示店铺信息'"
              @click="toggleShopHidden"
            >{{ shopHidden ? '已隐藏（点此显示）' : '在价格表中隐藏' }}</button>
          </div>
          <div class="ad-cat-items">
            <div class="ad-item-header">
              <span>排序</span>
              <span class="ad-col-pos">位置</span>
              <span class="ad-col-label">名称</span>
              <span class="ad-col-note">内容</span>
              <span style="width:28px"></span>
            </div>
            <div v-for="(info, si) in shopInfo" :key="info.id" class="ad-item">
              <span class="ad-sort ad-sort-sm">
                <button class="ad-sort-btn" title="上移" @click="moveShop(si, -1)" :disabled="si === 0">↑</button>
                <button class="ad-sort-btn" title="下移" @click="moveShop(si, 1)" :disabled="si === shopInfo.length - 1">↓</button>
              </span>
              <SelectBox v-model="info.position" :options="positionOptions" width="84px" />
              <input v-model="info.label" aria-label="信息名称" class="ad-inp ad-col-label" placeholder="名称" />
              <input v-model="info.value" aria-label="信息内容" class="ad-inp ad-col-note" placeholder="内容" />
              <button class="ad-btn-del" title="删除店铺信息" @click="shopInfo.splice(si, 1)">×</button>
            </div>
            <button class="ad-add-item" @click="addShopInfo">+ 信息</button>
          </div>
        </div>
        <div v-for="(cat, ci) in allCategories" :key="ci" class="ad-cat">
          <div class="ad-cat-head">
            <span class="ad-sort">
              <button class="ad-sort-btn" title="上移" @click="moveCat(cat, -1)" :disabled="catIndex(cat) === 0">↑</button>
              <button class="ad-sort-btn" title="下移" @click="moveCat(cat, 1)" :disabled="catIndex(cat) === allCategories.length - 1">↓</button>
            </span>
            <input v-model="cat.name" aria-label="类别名称" class="ad-inp ad-cat-name" :class="{ 'ad-inp-hidden': cat.hidden }" />
            <button class="ad-btn-hide" :class="{ 'is-hidden': cat.hidden }" @click="toggleHidden(cat)" :title="cat.hidden ? '当前状态：已隐藏（价格一览、导出图、文案里都不出现）。点一下改为显示' : '当前状态：显示中。点一下改为隐藏（数据保留，随时可恢复）'">{{ cat.hidden ? '隐藏' : '显示' }}</button>
            <button class="ad-btn-del" title="删除整个类别" @click="removeCat(cat)">×</button>
          </div>
          <div class="ad-cat-items">
            <div class="ad-item-header">
              <span>排序</span>
              <span class="ad-col-key">编号</span>
              <span class="ad-col-name">名称</span>
              <span class="ad-col-price">价格</span>
              <span class="ad-col-unit">单位</span>
              <span class="ad-col-note">备注</span>
              <span>可见性</span><span></span>
            </div>
            <div v-for="(item, ii) in cat.items" :key="ii" class="ad-item" :class="{ 'ad-item-hidden': item.hidden }">
              <span class="ad-sort ad-sort-sm">
                <button class="ad-sort-btn" title="上移" @click="moveItem(cat, ii, -1)" :disabled="ii === 0">↑</button>
                <button class="ad-sort-btn" title="下移" @click="moveItem(cat, ii, 1)" :disabled="ii === cat.items.length - 1">↓</button>
              </span>
              <input v-model.number="item.key" aria-label="编号" class="ad-inp ad-col-key" type="number" />
              <input v-model="item.name" aria-label="项目名称" class="ad-inp ad-col-name" />
              <input v-model.number="item.price" aria-label="价格" class="ad-inp ad-col-price" type="number" step="any" />
              <input v-model="item.unit" aria-label="单位" class="ad-inp ad-col-unit" placeholder="—" />
              <input v-model="item.note" aria-label="备注" class="ad-inp ad-col-note" placeholder="—" />
              <button class="ad-btn-hide ad-btn-hide-sm" :class="{ 'is-hidden': item.hidden }" @click="toggleHidden(item)" :title="item.hidden ? '当前状态：已隐藏（价格一览、导出图、文案里都不出现）。点一下改为显示' : '当前状态：显示中。点一下改为隐藏（数据保留，随时可恢复）'">{{ item.hidden ? '隐藏' : '显示' }}</button>
              <button class="ad-btn-del" title="删除项目" @click="cat.items.splice(ii, 1)">×</button>
            </div>
            <button class="ad-add-item" @click="addItem(cat)">+ 项目</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { usePrices } from '@/composables/usePrices.js'
import SelectBox from '@/components/SelectBox.vue'
import GameSection from '@/components/GameSection.vue'
import { gamesRepo } from '@/data/repos.js'
import { priceGameOptions as buildGameOptions } from '@/domain/games.js'
import { readShopForGame, writeShopForGame, readShopHidden, writeShopHidden } from '@/data/shop-info.js'
import { usePageEnter } from '@/composables/usePageEnter.js'

const { prices, save: persist } = usePrices()
// 数据管理分为两个分类：价格数据 / 游戏与服务（原「游戏管理」页面已并入）
const section = ref('prices')
const game = ref('')
// 游戏列表来自「游戏管理」目录
const gameOptions = computed(() => buildGameOptions(gamesRepo.state.value))

// 入场动画（统一节奏见 composables/usePageEnter）；数据补齐统一在 src/main.js 的 hydrateAll() 里做
const { entered } = usePageEnter()

// 游戏目录可能在挂载后才补齐：数据到了再决定当前游戏（不再硬编码回退到某个游戏）
watch(gameOptions, (opts) => {
  if (!opts.length) return
  if (!opts.some(o => o.value === game.value)) game.value = opts[0].value
}, { immediate: true })

// ══════ 店铺信息（数组：位置/名称/内容，供价格一览头/尾展示） ══════
const positionOptions = [{ value: 'head', label: '头部' }, { value: 'tail', label: '尾部' }]
function defaultShopInfo() {
  return [
    { id: 'c1', label: '代肝联系方式', value: '', position: 'head' },
    { id: 'c2', label: '代肝游戏名称', value: '', position: 'head' },
  ]
}
const shopInfo = ref(defaultShopInfo())
// 是否在价格表中隐藏店铺信息（独立开关，不影响店铺数据本身）
const shopHidden = ref(readShopHidden())
function toggleShopHidden() {
  shopHidden.value = !shopHidden.value
  writeShopHidden(shopHidden.value)
}
function normalizeShop(list) {
  return list.map((s, i) => ({
    id: s.id || ('s' + i + Date.now().toString(36)),
    label: s.label || '',
    value: s.value || '',
    position: s.position === 'tail' ? 'tail' : 'head',
  }))
}
function loadShopInfo() {
  const { list: saved } = readShopForGame(game.value, gameOptions.value.map(o => o.value))
  if (Array.isArray(saved)) {
    if (saved.length) shopInfo.value = normalizeShop(saved)
  } else if (saved && typeof saved === 'object') {
    // 兼容旧结构 { contact, gameName }
    shopInfo.value = [
      { id: 'c1', label: '代肝联系方式', value: saved.contact || '', position: 'head' },
      { id: 'c2', label: '代肝游戏名称', value: saved.gameName || '', position: 'head' },
    ]
  }
}
onMounted(loadShopInfo)
// 切换游戏时加载该游戏的店铺信息（避免把 A 的店铺信息写到 B）
// —— 复位未保存标记的逻辑与它合并写在下方的 watch(game) 里
function addShopInfo() {
  shopInfo.value.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), label: '', value: '', position: 'head' })
  nextTick(() => jump({ index: -1, item: shopInfo.value.length - 1 }, true))
}
function moveShop(i, dir) {
  const t = i + dir
  if (t < 0 || t >= shopInfo.value.length) return
  const [x] = shopInfo.value.splice(i, 1)
  shopInfo.value.splice(t, 0, x)
}

const allCategories = computed(() => prices.value[game.value]?.categories || [])

// 有些游戏根本没有价格表（异环、以及后来新增的游戏）：
// 之前 allCategories 在这种情况下返回的是一个「临时空数组」，新增的类别 push 进去就丢，
// 表现为「能点新增、但保存后什么都没有」。这里先给该游戏建一张空表。
watch(game, (g) => {
  if (!g) return
  if (!prices.value[g]) prices.value[g] = { categories: [] }
}, { immediate: true })
const editor = ref(null)
const query = ref('')
const activeIndex = ref(-1)
const navigation = computed(() => {
  const q = query.value.trim().toLowerCase()
  const entries = [{ index: -1, name: '店铺信息', rows: shopInfo.value },
    ...allCategories.value.map((cat, index) => ({
      index, name: cat.name || '未命名类别', rows: cat.items, hidden: cat.hidden,
    }))]
  return entries.flatMap(({ index, name, rows, hidden }) => {
    const entry = { index, name, hidden, count: rows.length }
    if (!q) return [entry]
    const results = name.toLowerCase().includes(q) ? [entry] : []
    rows.forEach((row, item) => {
      const label = row.name || row.label || '未命名'
      if ([label, row.key, row.note, row.value].some(v => String(v ?? '').toLowerCase().includes(q))) {
        results.push({ index, item, name: label, group: name, hidden: hidden || row.hidden })
      }
    })
    return results
  })
})

function jump(entry, focus = false) {
  if (!entry || !editor.value) return
  const section = editor.value.children[entry.index + 1]
  if (!section) return
  const row = entry.item == null ? null : section.querySelectorAll('.ad-item')[entry.item]
  const target = row || section
  target.scrollIntoView({ block: row ? 'center' : 'start' })
  jumpTop = editor.value.scrollTop
  activeIndex.value = entry.index
  const input = row ? row.querySelector('.ad-col-name, .ad-col-label') : section.querySelector('input.ad-cat-name')
  if (input && (focus || row)) {
    input.focus({ preventScroll: true })
    input.select()
  }
}

// 跳到靠近底部的类别时，它可能无法滚动到容器顶端。保留刚选中的类别直到再次滚动。
let jumpTop = null
function trackSection() {
  const el = editor.value
  if (!el || jumpTop === el.scrollTop) return
  jumpTop = null
  const top = el.getBoundingClientRect().top + 32
  let i = -2
  for (const section of el.children) {
    if (section.getBoundingClientRect().top > top) break
    i++
  }
  activeIndex.value = Math.max(-1, i)
}

watch([game, section], () => {
  query.value = ''
  jumpTop = null
  activeIndex.value = -1
  if (editor.value) editor.value.scrollTop = 0
})

function catIndex(cat) { return allCategories.value.indexOf(cat) }

// ── 未保存标记 ──
// 价格与店铺信息是「改动直接进内存单例、点『保存』才落盘」：模板里的 v-model 绑的就是
// usePrices 的 prices 对象。若不提示，切页 / 关窗口时这些改动会静默丢失。
// 这里只在「用户改动了数据」时亮标记，装载与切换游戏阶段的变化不算。
const dirty = ref(false)
let dirtyReady = false
onMounted(() => { nextTick(() => { dirtyReady = true }) })
watch([allCategories, shopInfo], () => { if (dirtyReady) dirty.value = true }, { deep: true })
// 切游戏 = 换了一份数据：先复位标记，装载完成（下一次 flush 之后）再清一次，
// 避免 loadShopInfo 写入的新数据把标记又点亮。
watch(game, async () => {
  dirty.value = false
  loadShopInfo()
  await nextTick()
  dirty.value = false
})

function nextKey() {
  let max = 0
  allCategories.value.forEach(c => c.items.forEach(it => {
    const n = Number(it.key)
    if (Number.isFinite(n) && n > max) max = n
  }))
  return max + 1
}
// 类别 / 项目级隐藏：与每日汇报的卡片隐藏同一套做法 ——
// 只影响展示（价格一览、导出图、文案），数据完整保留，点一下就恢复。
function toggleHidden(obj) {
  if (!obj) return
  if (obj.hidden) delete obj.hidden
  else obj.hidden = true
  dirty.value = true
}

function addCategory() {
  const g = game.value
  if (!g) return
  // 兜底：该游戏还没有价格表时先建（与上面 watch 同样的原因）
  if (!prices.value[g]) prices.value[g] = { categories: [] }
  const cats = prices.value[g].categories
  // 名字必须唯一：保存时会按名称去重，连点两次「新增类别」会只剩一个
  const names = new Set(cats.map(c => String(c && c.name)))
  let name = '新类别'
  let n = 2
  while (names.has(name)) name = `新类别 ${n++}`
  cats.push({ name, items: [] })
  nextTick(() => jump({ index: cats.length - 1 }, true))
}
function addItem(cat) {
  cat.items.push({ key: nextKey(), name: '', price: 0, unit: '', note: '' })
  nextTick(() => jump({ index: catIndex(cat), item: cat.items.length - 1 }, true))
}
function removeCat(cat) {
  const all = allCategories.value
  const i = all.indexOf(cat)
  if (i >= 0) all.splice(i, 1)
}
function moveCat(cat, dir) {
  const all = allCategories.value
  const i = all.indexOf(cat)
  const t = i + dir
  if (i < 0 || t < 0 || t >= all.length) return
  const [x] = all.splice(i, 1)
  all.splice(t, 0, x)
}
function moveItem(cat, i, dir) {
  const t = i + dir
  if (t < 0 || t >= cat.items.length) return
  const [x] = cat.items.splice(i, 1)
  cat.items.splice(t, 0, x)
}

function saveToLocal() {
  writeShopForGame(game.value, shopInfo.value, gameOptions.value.map(o => o.value))
  try { persist() } catch { /* ignore */ }
  dirty.value = false
}
function exportCurrentJSON() {
  const clean = allCategories.value.map(c => ({ name: c.name, items: c.items }))
  const json = JSON.stringify({ categories: clean }, null, 2)
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${game.value}.json`
  a.click()
  URL.revokeObjectURL(url)
}

// 导出全部游戏：{"endfield": {"categories": [...]}, "ak": {...}} —— 与导入的整份格式对称
function downloadAllJSON() {
  const out = {}
  for (const [g, v] of Object.entries(prices.value)) {
    if (g === '__version' || !v || !Array.isArray(v.categories)) continue
    out[g] = { categories: v.categories.map(c => ({ name: c.name, items: c.items })) }
  }
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'prices-all.json'
  a.click()
  URL.revokeObjectURL(url)
}

// ── 导入 JSON ──
// 两种文件都吃：
//   1. 本页「下载」导出的单游戏格式 { categories: [...] }（或直接是数组）
//   2. 含多个游戏的整份 JSON { endfield: { categories }, ak: { categories }, ... }
// 导入即落盘（不用再点「保存」），同名游戏的价格表会被替换。
const importRef = ref(null)
const importMsg = ref('')
let importTimer = null

let importScope = 'all'
function pickImport(scope = 'all') {
  importScope = scope
  if (importRef.value) importRef.value.click()
}

function normalizeImportedCats(list) {
  return (Array.isArray(list) ? list : [])
    // 自定义类别已取消：导入时一并丢弃，也不再写 mode
    .filter(c => !c || c.mode !== 'custom')
    .map(c => ({
      name: String((c && c.name) != null ? c.name : '').trim() || '未命名类别',
      items: (Array.isArray(c && c.items) ? c.items : [])
        .map((it, i) => {
          const n = Number(it && it.key)
          return {
            key: Number.isInteger(n) && n > 0 ? n : i + 1,
            name: String((it && it.name) != null ? it.name : '').trim(),
            price: Number(it && it.price) || 0,
            unit: String((it && it.unit) != null ? it.unit : ''),
            note: String((it && it.note) != null ? it.note : ''),
          }
        }),
    }))
    .filter(c => c.items.length || c.name)
}

function flashImport(msg) {
  importMsg.value = msg
  if (importTimer) clearTimeout(importTimer)
  importTimer = setTimeout(() => { importMsg.value = '' }, 6000)
}

async function importJSON(e) {
  const file = e && e.target && e.target.files ? e.target.files[0] : null
  if (e && e.target) e.target.value = ''   // 允许连续选同一个文件
  if (!file) return
  try {
    const raw = JSON.parse(await file.text())
    const list = Array.isArray(raw) ? raw : null
    const single = list || (raw && Array.isArray(raw.categories) ? raw.categories : null)
    const multi = !single && raw && typeof raw === 'object'
      ? Object.entries(raw).filter(([k, v]) => k !== '__version' && v && Array.isArray(v.categories))
      : []

    // 「导入当前」：不管文件是单游戏还是整份，都只改当前选中的游戏
    if (importScope === 'current') {
      const g = game.value
      if (!g) throw new Error('先在左上角选一个游戏')
      let list = single
      if (!list && raw && raw[g] && Array.isArray(raw[g].categories)) list = raw[g].categories
      if (!list) throw new Error(`文件里没有「${g}」的价格数据`)
      const cats = normalizeImportedCats(list)
      if (!cats.length) throw new Error('文件里没有可用的类别')
      if (!prices.value[g]) prices.value[g] = { categories: [] }
      prices.value[g].categories = cats
      persist()
      dirty.value = false
      flashImport(`已导入 ${g}：${cats.length} 个类别 / ${cats.reduce((n, c) => n + c.items.length, 0)} 项`)
      return
    }

    if (single) {
      const cats = normalizeImportedCats(single)
      if (!cats.length) throw new Error('文件里没有可用的类别')
      const g = game.value
      if (!g) throw new Error('先在左上角选一个游戏')
      if (!prices.value[g]) prices.value[g] = { categories: [] }
      prices.value[g].categories = cats
      persist()
      dirty.value = false
      flashImport(`已导入 ${g}：${cats.length} 个类别 / ${cats.reduce((n, c) => n + c.items.length, 0)} 项`)
      return
    }

    if (multi.length) {
      let catsTotal = 0, gamesTotal = 0
      for (const [g, v] of multi) {
        const cats = normalizeImportedCats(v.categories)
        if (!cats.length) continue
        prices.value[g] = { categories: cats }
        catsTotal += cats.length
        gamesTotal++
      }
      if (!gamesTotal) throw new Error('文件里没有可用的类别')
      persist()
      dirty.value = false
      flashImport(`已导入 ${gamesTotal} 个游戏 / ${catsTotal} 个类别`)
      return
    }

    throw new Error('认不出来：需要 { categories: [...] } 或 { 游戏id: { categories } }')
  } catch (err) {
    flashImport('导入失败：' + (err && err.message ? err.message : err))
  }
}
</script>

<style scoped>
/* ── 隐藏开关（参考每日汇报的隐藏/已隐藏）── */
.ad-btn-hide {
  flex: 0 0 auto; height: 24px; padding: 0 10px;
  border: 1px solid var(--border-color); font-size: 11px; cursor: pointer; white-space: nowrap;
}
/* 显示中：主题主色实心（开）——文字写的是当前状态，颜色也对应状态 */
.ad-btn-hide {
  background: var(--accent); border-color: var(--accent); color: var(--accent-ink, #fff);
  font-weight: 700; box-shadow: inset 0 0 0 2px var(--bg-secondary);
}
.ad-btn-hide:hover { filter: brightness(1.12); }
/* 已隐藏：素色（关），点一下恢复 */
.ad-btn-hide.is-hidden {
  background: var(--bg-secondary); border-color: var(--border-color); color: var(--text-secondary);
  font-weight: 600; box-shadow: none;
}
.ad-btn-hide.is-hidden:hover { background: var(--btn-hover-bg, var(--border-color)); color: var(--btn-hover-text, #fff); filter: none; }
.ad-btn-hide-sm { width: 44px; padding: 0; }
.ad-inp-hidden { opacity: 0.45; text-decoration: line-through; }
.ad-item-hidden { opacity: 0.5; }
/* 导入：文件选择器藏起来，由「导入」按钮触发 */
.ad-import-file { display: none; }
.ad-import-msg {
  font-size: 12px; font-family: var(--font-mono); opacity: .85;
  flex-basis: 100%; text-align: right; overflow-wrap: anywhere;
}
.ad-shop { border: 2px solid var(--border-color); margin-bottom: 16px; background: var(--bg-primary); }
.ad-cat { border: 2px solid var(--border-color); margin-bottom: 16px; background: var(--bg-primary); }
.ad-cat-head { display: flex; align-items: center; gap: 8px; padding: 8px 12px; background: var(--bg-secondary); border-bottom: 1px solid var(--border-color); }
.ad-cat-name { flex: 1; font-weight: 700; font-size: 13px; }
.ad-cat-items { padding: 8px 12px; }
.ad-item-header { border-bottom: 1px solid var(--border-color); margin-bottom: 6px; }
.ad-item-header span { font-size: 10px; font-family: var(--font-mono); opacity: 0.4; }
.ad-item { padding: 3px 0; }
.ad-inp { border: 2px solid var(--border-color); padding: 3px 6px; font-size: 12px; font-family: inherit; background: var(--bg-primary); color: var(--text-primary); }
.ad-inp:focus { border-color: var(--btn-hover-bg); outline: none; }
.ad-sort { display: flex; gap: 2px; flex-shrink: 0; }
.ad-sort-btn { font-size: 9px; padding: 0 4px; border: 1px solid var(--border-color); background: var(--bg-secondary); cursor: pointer; font-family: var(--font-mono); line-height: 1.4; color: var(--text-primary); transition: background var(--motion-duration-normal), color var(--motion-duration-normal); }
.ad-sort-btn:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.ad-sort-btn:disabled { opacity: 0.15; cursor: default; }
.ad-sort-btn:disabled:hover { background: var(--bg-secondary); color: var(--text-primary); }
.ad-btn-del { font-size: 14px; padding: 2px 6px; border: 2px solid var(--border-color); background: var(--bg-secondary); cursor: pointer; font-family: var(--font-mono); color: var(--text-primary); flex-shrink: 0; transition: background var(--motion-duration-normal), color var(--motion-duration-normal), border-color var(--motion-duration-normal); }
.ad-btn-del:hover { background: #d00; color: #fff; border-color: #d00; }
.ad-add-item { font-size: 11px; padding: 4px 8px; border: 2px dashed var(--border-color); background: var(--bg-secondary); cursor: pointer; font-family: var(--font-mono); margin-top: 6px; width: 100%; color: var(--text-primary); transition: border-color var(--motion-duration-normal); }
.ad-add-item:hover { border-color: var(--btn-hover-bg); }
.admin-page { display: flex; flex-direction: column; overflow: hidden; }
.admin-page > .local-header, .admin-page > .local-toolbar { flex: none; }
.admin-page > .local-toolbar { flex-wrap: wrap; }
.ad-transfers { display: flex; align-items: center; gap: 6px; padding-right: 12px; margin-right: 4px; border-right: 1px solid var(--border-color); }
.ad-transfers .rc-global-btn { font-size: 12px; padding-inline: 12px; }
.admin-page .local-toolbar > .rc-global-btn:last-of-type { min-width: 104px; justify-content: center; }
.admin-page .rc-global-btn.is-dirty { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.ad-work { flex: 1; min-height: 0; display: grid; grid-template-columns: clamp(170px, 17vw, 244px) minmax(0,1fr); gap: 16px; padding: 16px var(--page-gutter); }
.ad-directory { min-height: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px; background: var(--bg-primary); border: 1px solid var(--border-color); }
.ad-directory strong { font-size: 14px; }
.ad-directory input { width: 100%; height: 32px; padding: 0 8px; flex: none; }
.ad-directory nav, .ad-body { min-height: 0; overflow: auto; scrollbar-width: thin; }
.ad-directory nav { flex: 1; }
.ad-directory nav > small { padding: 8px; }
.ad-directory button > small { flex: none; font-variant-numeric: tabular-nums; }
.ad-directory button.active { box-shadow: inset 3px 0 var(--accent); }
.ad-directory button { display: flex; align-items: center; justify-content: space-between; gap: 6px; width: 100%; background: transparent; color: inherit; padding: 10px 8px; text-align: left; font: inherit; font-size: 13px; border: none; border-bottom: 1px solid var(--border-color); cursor: pointer; }
.ad-directory button span { overflow-wrap: anywhere; }
.ad-directory small { font-size: 11px; display: block; opacity: .78; }
.ad-directory button.active, .ad-directory button:hover { color: var(--btn-hover-text); background: var(--btn-hover-bg); font-weight: bold; }
.ad-body { padding: 0 4px 0 0; scroll-padding-top: 1px; }
.ad-cat-head { min-height: 46px; }
.ad-cat-head .ad-add-item { width: auto; margin: 0; border-style: solid; }
.ad-cat-head .ad-cat-name { min-width: 0; font-size: 14px; }
.ad-item, .ad-item-header { display: grid; grid-template-columns: 46px 65px minmax(110px,1.2fr) 88px 66px minmax(130px,2fr) 48px 30px; gap: 8px; align-items: center; }
.ad-shop .ad-item, .ad-shop .ad-item-header { grid-template-columns: 46px 84px minmax(125px,1fr) minmax(160px,3fr) 30px; }
.ad-item > *, .ad-item-header > span { width: 100%; min-width: 0; }
.ad-item-header { padding: 4px 0 8px; }
.ad-item-header span { font-size: 12px; opacity: .84; font-weight: 600; }
.ad-item:focus-within { background: var(--bg-secondary); opacity: 1; }
.ad-inp { min-width: 0; font-size: 13px; height: 30px; }
.ad-inp:focus { outline: 2px solid var(--text-primary); outline-offset: 1px; }
.ad-sort-btn { height: 28px; width: 22px; font-size: 13px; padding: 0; }
.ad-item .ad-btn-hide, .ad-item .ad-btn-del { height: 28px; }
.ad-col-price, .ad-col-key { font-variant-numeric: tabular-nums; }
.ad-item .ad-col-price { text-align: right; font-weight: 600; }
.ad-add-item { height: 30px; font-size: 12px; }
@media (max-width: 1050px) {
  .ad-work { grid-template-columns: minmax(0,1fr); grid-template-rows: auto minmax(0,1fr); gap: 8px; padding: 8px; }
  .ad-directory { flex-direction: row; align-items: center; padding: 6px; }
  .ad-directory strong { display: none; }
  .ad-directory input { width: 160px; }
  .ad-directory nav { display: flex; }
  .ad-directory button { white-space: nowrap; padding: 6px; border: 0; }
}
</style>
