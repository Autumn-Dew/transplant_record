<template>
  <div class="local-music price-page" :class="{ entered: entered }">
    <div class="local-header">
      <div><h2>价格一览</h2><p class="desc">代肝服务价目表（本地数据）</p></div>
    </div>

    <div class="local-toolbar">
      <SelectBox v-model="game" :options="gameOptions" width="174px" />
      <button class="rc-global-btn" @click="exportImage(false)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>
        <span>导出图片</span>
      </button>
      <!-- 与每日汇报同款：直接把当前画布写成 PNG 放进系统剪贴板 -->
      <button class="rc-global-btn" @click="exportImage(true)" title="把价目表图片复制到剪贴板">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="12" height="12"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>
        <span>复制到剪切板</span>
      </button>
      <!-- 价目文案：把当前价格表拼成一段可直接发出去的文本 -->
      <button class="rc-global-btn" @click="openCopyText" title="按当前价格表生成一段可以直接发出去的价目文案">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h10M4 17h7"/></svg>
        <span>文案</span>
      </button>
      <div class="toolbar-spacer"></div>
      <!-- 画布外观：原版 / 终末地 / 导入的皮肤统一在「皮肤」面板里选（内置项固定保留） -->
      <button class="rc-global-btn skin-picker" :disabled="!appearanceGameId" :title="skinBtnTitle" @click="openSkinPanel">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 20h16"/><path d="M4 4h6v6H4z"/><path d="M14 4h6v6h-6z"/><path d="M4 14h6v6H4z"/><path d="M14 14h6v6h-6z"/></svg>
        <span>皮肤{{ lookLabel ? ' · ' + lookLabel : '' }}</span>
      </button>
      <label class="rc-global-btn" style="cursor:pointer" title="选择画布背景图（会压缩后保存，重启仍在）">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>
        <span>背景</span>
        <input type="file" accept="image/*" hidden @change="onBgFile">
      </label>
      <button v-if="bgUrl" class="rc-global-btn" @click="clearBg">✕ 清除</button>
    </div>

    <div class="pr-body">
      <div class="pr-wrap" :class="canvasSkinClasses" ref="wrapRef" :style="bgUrl ? { backgroundImage: `url(${bgUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}">
        <div class="pr-overlay" v-if="bgUrl"></div>
        <!-- 终末地画布装饰：真实元素 + 绝对定位。
             不用多层 background-image 定位实心色块 —— html2canvas 会忽略
             background-size / position 列表，把整层色块铺满画布（导出全黑）。 -->
        <div class="pr-ef-deco" v-if="isEf" aria-hidden="true">
          <i class="pr-ef-rail"></i>
          <i class="pr-ef-cross"></i>
          <i class="pr-ef-corner pr-ef-corner-lime"></i>
          <i class="pr-ef-corner pr-ef-corner-ink"></i>
          <i class="pr-ef-corner pr-ef-corner-foot"></i>
        </div>
        <div class="pr-content">
          <div class="pr-shop-info" v-if="shopHead.length && !shopHidden">
            <div class="pr-shop-item" v-for="info in shopHead" :key="info.id">
              <span class="pr-shop-label">{{ info.label }}</span>
              <span class="pr-shop-val">{{ info.value || '—' }}</span>
            </div>
          </div>
          <!-- 原版：每个分类一块表格 -->
          <template v-if="!isEf">
            <div v-for="cat in allCats" :key="cat.name" class="pr-cat">
              <div class="pr-cat-head">
                <span class="pr-cat-name">{{ cat.name }}</span>
              </div>
              <table class="pr-table">
                <thead>
                  <tr>
                    <th class="pr-col-name">{{ priceText('name', '项目') }}</th>
                    <th class="pr-col-price">{{ priceText('price', '价格') }}</th>
                    <th class="pr-col-note">{{ priceText('note', '备注') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="item in cat.items" :key="item.key">
                    <td class="pr-col-name">{{ item.name }}</td>
                    <td class="pr-col-price">
                      <span class="pr-price">{{ item.price }}{{ priceText('currency', 'r') }}</span>
                      <span v-if="item.priceMax" class="pr-range"> {{ priceText('range', '~') }} {{ item.priceMax }}{{ priceText('currency', 'r') }}</span>
                      <span v-if="item.unit" class="pr-unit"> {{ priceText('unit', '/') }} {{ item.unit }}</span>
                    </td>
                    <td class="pr-col-note">{{ item.note || priceText('empty', '—') }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
          <!-- 终末地风格：分类是卡片（第一张占满、其余并排两列），每个单项一行 -->
          <div class="pr-ef-cards" v-else-if="isEf">
            <div
              v-for="(cat, ci) in allCats"
              :key="cat.name"
              class="pr-ef-card"
              :class="{ wide: ci === 0 }"
              :style="{ '--pr-ef-nm-w': cardNameWidths[ci] ? cardNameWidths[ci] + 'px' : '22%' }"
            >
              <i class="pr-ef-card-deco" aria-hidden="true"></i>
              <div class="pr-ef-card-head">
                <span class="pr-ef-cat">{{ priceText('prefix', '//') }} {{ String(ci + 1).padStart(2, '0') }}</span>
                <span class="pr-ef-cat-name">{{ cat.name }}</span>
              </div>
              <div class="pr-ef-items">
                <div v-for="(item, idx) in cat.items" :key="item.key" class="pr-ef-item">
                  <span class="pr-ef-no">{{ String(idx + 1).padStart(2, '0') }}</span>
                  <span class="pr-ef-nm">{{ item.name }}</span>
                  <span class="pr-ef-note" :class="{ 'is-empty': !item.note }"><span class="pr-ef-note-text">{{ item.note || priceText('empty', '') }}</span></span>
                  <span class="pr-ef-pr"><span class="pr-ef-amount">{{ item.price }}{{ priceText('currency', 'r') }}</span><span v-if="item.priceMax" class="pr-ef-range">{{ priceText('range', '~') }}{{ item.priceMax }}{{ priceText('currency', 'r') }}</span><span v-if="item.unit" class="pr-ef-unit">{{ priceText('unit', '/') }}{{ item.unit }}</span></span>
                </div>
              </div>
            </div>
          </div>
          <div class="pr-shop-info pr-shop-tail" v-if="shopTail.length && !shopHidden">
            <div class="pr-shop-item" v-for="info in shopTail" :key="info.id">
              <span class="pr-shop-label">{{ info.label }}</span>
              <span class="pr-shop-val">{{ info.value || '—' }}</span>
            </div>
          </div>
          <!-- 个人标签：画布右下角的署名（导出图里也保留） -->
          <div class="pr-sign" :class="{ 'pr-sign-ef': isEf }">
            <span class="pr-sign-mark"></span>
            <span class="pr-sign-name">{{ priceText('signature', SIGNATURE) }}</span>
          </div>
        </div>
      </div>
    </div>
    <!-- 名称列的测量尺：按「最长的单项名称」定列宽，放在画布外，不影响导出尺寸 -->
    <span class="pr-ef-measure" ref="measureRef" aria-hidden="true"></span>

    <!-- 画布皮肤：内置原版 / 终末地固定，导入的皮肤可删 -->
    <AppearancePanel v-if="skinPanelOpen" title="价格一览 · 外观" panel-class="pr-skin-popup"
      :canvas="wrapRef" :editor="look" :notice="skinNotice"
      @import="importSkin" @export="exportLook" @download="downloadExample"
      @apply-poster="applyPackage(buildPricePoster(), true)" @file="importFile"
      :caption="currentGameName + ' · ' + lookLabel" @close="skinPanelOpen = false">
      <div class="look-scroll">
        <h4>{{ currentGameName }} · 价格表皮肤</h4>
        <p class="pr-skin-hint">皮肤选择和背景图按游戏保存。编辑或删除同一款皮肤会影响所有使用它的游戏。</p>
        <div class="pr-skin-search">
          <DrawerSearch v-model="skinQuery" label="搜索皮肤名称" />
          <button v-for="tone in ['全部','浅色','暗色','已导入']" :key="tone" :aria-pressed="skinFilter === tone"
            @click="skinFilter = tone">{{ tone }}</button>
        </div>
        <p v-if="!filteredLooks.length" class="pr-skin-hint">没有符合条件的皮肤</p>
        <div class="pr-skin-list">
          <div v-for="o in filteredLooks" :key="o.id" class="pr-skin-cell">
            <button class="pr-skin-item" :class="{ active: priceTheme === o.id }"
              :aria-pressed="priceTheme === o.id" @click="setTheme(o.id)">
              <span class="pr-sample" :class="{ cards: o.base === 'endfield' }" aria-hidden="true">
                <i v-for="i in 3" :key="i"></i>
              </span>
              <span class="pr-skin-name">{{ o.label }}</span>
              <span class="pr-skin-hint">{{ o.builtin ? o.hint : '导入的皮肤 · ' + (o.base === 'endfield' ? '卡片' : '表格') }}</span>
            </button>
            <button v-if="!o.builtin" class="pr-skin-del" :title="'删除皮肤「' + o.label + '」'"
              @click="removeSkin(o.skinId)">×</button>
          </div>
        </div>
        <h4>画布背景图</h4>
        <div class="pr-image-tools">
          <img v-if="bgUrl" :src="bgUrl" alt="当前背景图">
          <button @click="$refs.bgPicker.click()">{{ bgUrl ? '替换图片' : '选择图片' }}</button>
          <input type="file" ref="bgPicker" hidden accept="image/*" @change="onBgFile">
          <button v-if="bgUrl" @click="clearBg">恢复皮肤背景</button>
        </div>
        <p class="pr-skin-hint">图片仅保存在本机，导出皮肤包时不包含图片。</p>
        <p v-if="skinNotice" class="pr-skin-notice" role="status">{{ skinNotice }}</p>
      </div>
      <div class="look-actions">
        <button @click="importSkin">导入皮肤</button>
        <button @click="exportLook">导出外观</button>
        <button @click="downloadExample" title="将此 JSON 和参考图一同交给 Agent，生成价格皮肤包">下载示例 · Agent</button>
        <BatchGuideButton />
      </div>
    </AppearancePanel>

    <!-- 价目文案：按当前价格表生成，可直接改，改完复制 -->
    <div class="modal-mask" v-if="textPanelOpen" @click.self="closeCopyText" @keydown.esc.stop="!$event.isComposing && closeCopyText()">
      <div class="edit-popup pd-popup ct-popup">
        <h4>价目文案</h4>
        <div class="drawer-content">
          <p class="ct-hint">{{ currentGameName || '当前游戏' }} · {{ copyDraft.length }} 字　编辑后按 Ctrl + Enter 复制</p>
          <textarea ref="copyInput" class="ct-text" v-model="copyDraft" aria-label="价目文案" spellcheck="false"
            @input="copied = false" @keydown.ctrl.enter.prevent="!$event.isComposing && !$event.repeat && doCopyText()"></textarea>
        </div>
        <div class="edit-actions">
          <button class="cancel-btn" @click="closeCopyText">关闭</button>
          <button v-if="copyUndo !== null" class="cancel-btn" @click="copyDraft = copyUndo; copyUndo = null; copied = false">撤销重新生成</button>
          <button class="cancel-btn" @click="rebuildCopyText">重新生成</button>
          <button class="save-btn" @click="doCopyText">{{ copied ? '已复制' : '复制' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useCanvasAppearance } from '@/composables/useCanvasAppearance.js'
import AppearancePanel from '@/components/AppearancePanel.vue'
import DrawerSearch from '@/components/DrawerSearch.vue'
import BatchGuideButton from '@/components/BatchGuideButton.vue'
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import html2canvas from 'html2canvas'
import { domToCanvas } from 'modern-screenshot'
import { keepSingleLines } from '@/utils/posterExport.js'
import { usePrices } from '@/composables/usePrices.js'
import { gamesRepo } from '@/data/repos.js'
import { priceGameOptions as buildGameOptions, usableGames } from '@/domain/games.js'
import SelectBox from '@/components/SelectBox.vue'
import { readShopForGame, readShopHidden } from '@/data/shop-info.js'
import { readPriceTheme, writePriceTheme, forgetPriceSkin, priceThemeBase } from '@/data/price-theme.js'
import {
  BUILTIN_PRICE_SKINS, PRICE_SKIN_GUIDE, PRICE_SKIN_SOFT_LIMITS, PRICE_SKIN_CSS_VARS,
  parsePriceSkinPackage, readPriceSkins, writePriceSkins, priceSkinThemeClass, priceSkinBgClass,
  priceSkinStyleText, buildPriceSkinExample, buildPricePoster,
} from '@/data/price-skins.js'
import { readPriceBg, writePriceBg, fileToBgDataUrl } from '@/data/price-bg.js'
import { APP_SIGN } from '@/data/app-info.js'
import { usePageEnter } from '@/composables/usePageEnter.js'
import { copyPngBlob, copyText as copyToClipboard, downloadBlob, timestampName } from '@/utils/clipboard.js'

// 个人标签：价格表画布右下角的署名（导出图里也保留）。唯一来源是 data/app-info.js 的 APP_SIGN
const SIGNATURE = APP_SIGN

// ── 画布外观：原版 / 终末地风格 / 导入的皮肤 ──
// 与每日汇报同一套思路：外观独立持久化，不动任何业务数据（价格仍在 tr-prices 里）。
// 读写全部经过 data/price-theme.js 与 data/price-skins.js，组件不直接碰存储键。
const priceTheme = ref(readPriceTheme())
const customSkins = ref(readPriceSkins())
// 骨架（原版表格 / 终末地卡片）由外观决定：内置按 id，导入的皮肤用它自带的 base
const priceBase = computed(() => priceThemeBase(priceTheme.value, customSkins.value))
const isEf = computed(() => priceBase.value === 'endfield')
const skinIdOf = computed(() => (String(priceTheme.value).startsWith('skin-') ? String(priceTheme.value).slice(5) : ''))
const activeSkin = computed(() => customSkins.value.find(k => k.id === skinIdOf.value) || null)
// 画布上要挂哪些类：骨架 + （导入皮肤的）主题/背景作用域类
const look = useCanvasAppearance('price', priceTheme, computed(() => activeSkin.value?.theme))
const priceText = look.label
const canvasSkinClasses = computed(() => {
  const out = { 'pr-ef': isEf.value, [look.className]: true }
  if (activeSkin.value) {
    if (activeSkin.value.theme) out[priceSkinThemeClass(activeSkin.value.id)] = true
    if (activeSkin.value.background) out[priceSkinBgClass(activeSkin.value.id)] = true
  }
  return out
})
async function setTheme(id) {
  if (!appearanceGameId.value) return false
  const saved = writePriceTheme(id, appearanceGameId.value)
  if (!saved) {
    flashSkin('皮肤选择未保存，请检查本机存储空间')
    return false
  }
  priceTheme.value = saved
  await nextTick()
  mountSkinStyles()
  return true
}
// 注入导入皮肤的 <style>：内容主题挂在画布类上，背景皮肤压到最底层（不挡内容）
const skinStyles = new Map()
function mountSkinStyles() {
  for (const [id, el] of skinStyles) {
    if (!activeSkin.value || activeSkin.value.id !== id) { el.remove(); skinStyles.delete(id) }
  }
  const k = activeSkin.value
  if (!k) return
  const key = k.id + '|' + (k.theme ? k.theme.css.length : 0) + '|' + (k.background ? k.background.css.length : 0)
  if (skinStyles.has(key)) return
  const el = document.createElement('style')
  el.setAttribute('data-price-skin', key)
  // 软保护：背景皮肤的伪元素默认压在正文之下（正文 .pr-content 层级更高）。
  // 这里故意不用 !important —— 皮肤作者确实要把背景压到正文上，自己写 z-index 也能做到。
  const bgCls = priceSkinBgClass(k.id)
  const bgSel = '.' + bgCls + '.' + bgCls + '.' + bgCls
  const guard = (k.background && k.background.css)
    ? '\n' + bgSel + '::before, ' + bgSel + '::after { z-index: 0; }'
    : ''
  el.textContent = priceSkinStyleText(k) + guard
  document.head.appendChild(el)
  skinStyles.set(key, el)
}
watch(activeSkin, () => mountSkinStyles(), { immediate: true })
onUnmounted(() => {
  for (const [, el] of skinStyles) el.remove()
  skinStyles.clear()
})

// ── 外观面板（内置原版 / 终末地 + 导入的皮肤）──
const skinPanelOpen = ref(false)
const skinNotice = ref('')
let skinNoticeTimer = null
function flashSkin(msg) {
  skinNotice.value = msg
  if (skinNoticeTimer) clearTimeout(skinNoticeTimer)
  skinNoticeTimer = setTimeout(() => { skinNotice.value = ''; skinNoticeTimer = null }, 5000)
}
const skinBtnTitle = computed(() => (activeSkin.value
  ? `当前皮肤「${activeSkin.value.name}」 · 点开管理价格一览的外观包`
  : '价格一览外观包：导入 / 导出皮肤'))
// 工具栏上显示当前用的是哪一套（原版 / 终末地 / 导入的皮肤名）
const lookLabel = computed(() => {
  if (activeSkin.value) return activeSkin.value.name
  return priceTheme.value === 'endfield' ? '终末地风格' : '原版'
})
const skinQuery = ref('')
const skinFilter = ref('全部')
function openSkinPanel() {
  skinQuery.value = ''
  skinFilter.value = '全部'
  skinPanelOpen.value = true
}

// 内置项固定（原版 / 终末地），只有导入的皮肤能删
const lookOptions = computed(() => [
  { id: 'classic', label: '原版', base: 'classic', hint: '白底表格 / 分类排列 / 三列对照', builtin: true },
  ...BUILTIN_PRICE_SKINS.map(k => ({
    id: k.id, label: k.name, base: k.base, tone: k.tone, hint: k.hint || '', builtin: true,
  })),
  ...customSkins.value.map(k => ({
    id: 'skin-' + k.id, label: k.name, base: k.base, tone: k.tone, hint: '导入的皮肤', builtin: false, skinId: k.id,
  })),
])
const filteredLooks = computed(() => lookOptions.value.filter(item => {
  if (!item.label.toLowerCase().includes(skinQuery.value.trim().toLowerCase())) return false
  if (skinFilter.value === '已导入') return !item.builtin
  return skinFilter.value === '全部' || skinFilter.value === (item.tone === 'dark' ? '暗色' : '浅色')
}))

function importSkin() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json,application/json'
  input.onchange = () => importFile(input.files?.[0])
  input.click()
}

async function importFile(file) {
  if (!file) return
  const target = appearanceGameId.value
  try {
    const text = await file.text()
    if (!target || target !== appearanceGameId.value) return
    await applyPackage(JSON.parse(text.replace(/^\uFEFF/, '')))
  } catch (error) {
    flashSkin(error instanceof SyntaxError ? '这个文件不是合法 JSON' : '导入失败：' + error.message)
  }
}

async function applyPackage(raw, example = false) {
  const res = parsePriceSkinPackage(raw)
  if (!res.ok) { flashSkin('皮肤包有问题：' + res.error); return }
  skinQuery.value = ''
  skinFilter.value = '全部'
  const existing = example && customSkins.value.find(k =>
    k.theme?.css === res.skin.theme?.css && k.background?.css === res.skin.background?.css)
  const skin = existing || res.skin
  if (!existing) {
    if (customSkins.value.length >= 40) { flashSkin('已保存 40 套皮肤，请先移除不用的皮肤'); return }
    const saved = writePriceSkins([...customSkins.value, skin])
    if (!saved) { flashSkin('保存失败，请检查本机存储空间'); return }
    customSkins.value = saved
  }
  if (!await setTheme('skin-' + skin.id)) return
  flashSkin('已套用「' + skin.name + '」' + (bgUrl.value ? '，清除自定义图片后显示皮肤背景' : ''))
}

function removeSkin(skinId) {
  const k = customSkins.value.find(x => x.id === skinId)
  if (!k) return
  const saved = writePriceSkins(customSkins.value.filter(x => x.id !== skinId))
  if (!saved) { flashSkin('未能保存皮肤列表，删除已取消'); return }
  const cleared = forgetPriceSkin(skinId)
  if (priceTheme.value === 'skin-' + skinId) priceTheme.value = 'endfield'
  customSkins.value = saved
  look.forget('skin-' + skinId)
  flashSkin(cleared ? '已删除皮肤「' + k.name + '」' : '已删除皮肤，未能清除游戏绑定')
}

/** 导出当前外观：导入的皮肤原样导出；内置的从计算样式反推变量，改完能再导入 */
function exportLook() {
  look.withoutOverrides(exportBaseLook)
}
function exportBaseLook() {
  const wrap = wrapRef.value
  if (!wrap) { flashSkin('找不到画布，无法导出外观'); return }
  const own = activeSkin.value
  let themeCss = ''
  let bgCss = ''
  let name = ''
  let base = priceBase.value
  if (own) {
    themeCss = (own.theme && own.theme.css) || ''
    bgCss = (own.background && own.background.css) || ''
    name = own.name
    base = own.base
  } else {
    const cs = getComputedStyle(wrap)
    const lines = PRICE_SKIN_CSS_VARS
      .map(n => { const v = cs.getPropertyValue(n).trim(); return v ? '  ' + n + ': ' + v + ';' : '' })
      .filter(Boolean)
    themeCss = ':scope {\n' + lines.join('\n') + '\n}'
    bgCss = ':scope {\n  background-color: ' + (cs.backgroundColor || '#ffffff') + ';\n}'
    name = (priceTheme.value === 'endfield' ? '终末地风格' : '原版') + ' · 导出'
  }
  const pkg = {
    type: 'transplant-price-skin',
    version: 1,
    name,
    __说明: '价格一览皮肤包。theme.base 选骨架（classic 表格 / endfield 卡片），theme.css 改配色，background.css 改画布底色。',
    __画布结构: PRICE_SKIN_GUIDE.structure,
    __变量: PRICE_SKIN_GUIDE.vars,
    __软限制: PRICE_SKIN_SOFT_LIMITS,
    __安全边界: PRICE_SKIN_GUIDE.limits,
    theme: { label: name, base, tone: own?.theme?.tone || 'light', css: themeCss || ':scope {}', appearance: look.settings },
    background: bgCss ? { label: name, tone: 'light', css: bgCss } : null,
  }
  downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }), name + '-价格皮肤.json')
}

/** 下载示例：一份「整个画布能改什么」的完整示范（含软限制说明），改完可直接导入 */
function downloadExample() {
  const pkg = buildPriceSkinExample()
  downloadBlob(new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' }), pkg.name + '.json')
}

const { getGame } = usePrices()

// ── 价目文案：把当前价格表拼成一段可以直接发出去的文本 ──
const textPanelOpen = ref(false)
const copyDraft = ref('')
const copyInput = ref(null)
const copyUndo = ref(null)
// 只在本次会话内按游戏暂存，价格源数据变化时重新生成。
const editedCopies = new Map()
let copySource = ''
let copyGame = ''
function closeCopyText() {
  if (copyDraft.value !== copySource) editedCopies.set(copyGame, { source: copySource, text: copyDraft.value })
  else editedCopies.delete(copyGame)
  textPanelOpen.value = false
}
const copied = ref(false)
let copiedTimer = null

const currentGameName = computed(() => {
  const o = gameOptions.value.find(x => x.value === game.value)
  return o ? o.label : ''
})

function buildPriceText() {
  const lines = []
  const head = shopHead.value.filter(s => s.value)
  lines.push(`【${currentGameName.value || '价目表'}】`)
  if (head.length) lines.push(head.map(s => `${s.label}：${s.value}`).join('　'))
  lines.push('')
  for (const c of allCats.value) {
    const items = (c.items || []).filter(it => it && it.name)
    if (!items.length) continue
    lines.push(`◆ ${c.name}`)
    for (const it of items) {
      const price = it.price === '' || it.price == null ? '面议' : String(it.price)
      const unit = it.unit ? `/${it.unit}` : ''
      const note = it.note ? `（${it.note}）` : ''
      lines.push(`· ${it.name} ${price}${unit}${note}`)
    }
    lines.push('')
  }
  const tail = shopTail.value.filter(s => s.value)
  if (tail.length) lines.push(tail.map(s => `${s.label}：${s.value}`).join('　'))
  lines.push(`—— ${SIGNATURE}`)
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

function openCopyText() {
  copyGame = game.value
  copySource = buildPriceText()
  const saved = editedCopies.get(copyGame)
  copyDraft.value = saved?.source === copySource ? saved.text : copySource
  copyUndo.value = null
  copied.value = false
  textPanelOpen.value = true
  nextTick(() => copyInput.value?.focus())
}
function rebuildCopyText() {
  copySource = buildPriceText()
  if (copyDraft.value !== copySource) copyUndo.value = copyDraft.value
  copyDraft.value = copySource
  copied.value = false
}
async function doCopyText() {
  const ok = await copyToClipboard(copyDraft.value)
  copied.value = Boolean(ok)
  if (copiedTimer) clearTimeout(copiedTimer)
  copiedTimer = setTimeout(() => { copied.value = false }, 2500)
}
// 当前游戏：留空，由 watch(gameOptions) 在数据就绪后选中第一个可用游戏（不再硬编码某个游戏 id）
const game = ref('')
const wrapRef = ref(null)
// 画布背景图：压缩后存 dataURL（`tr-price-bg`），重启后仍在；清除即写空串。
// 压缩规则见 data/price-bg.js（最长边 1600px / JPEG 0.78 / 上限 2MB）。
const bgUrl = ref(readPriceBg() || null)
const shopList = ref([])
// 店铺信息是否在价格表里隐藏（「数据管理」里的开关）
const shopHidden = ref(readShopHidden())
function onShopHiddenChanged() { shopHidden.value = readShopHidden() }
onMounted(() => window.addEventListener('tr-shop-hidden-changed', onShopHiddenChanged))
onUnmounted(() => window.removeEventListener('tr-shop-hidden-changed', onShopHiddenChanged))
const shopHead = computed(() => shopList.value.filter(s => s.position !== 'tail'))
const shopTail = computed(() => shopList.value.filter(s => s.position === 'tail'))
// 游戏列表与「数据管理」共用同一份数据（游戏与服务），不再写死
const gameOptions = computed(() => buildGameOptions(gamesRepo.state.value))
// 查价沿用简称，外观绑定稳定 ID，改名或修改简称不会丢失外观。
const appearanceGameId = computed(() => usableGames(gamesRepo.state.value)
  .find(g => (g.short?.trim() || g.id) === game.value)?.id || '')
watch(appearanceGameId, id => {
  const theme = readPriceTheme(id)
  priceTheme.value = theme.startsWith('skin-') && !customSkins.value.some(k => 'skin-' + k.id === theme)
    ? 'endfield' : theme
  bgUrl.value = readPriceBg(id) || null
  skinNotice.value = ''
  if (!id) skinPanelOpen.value = false
}, { immediate: true })

function loadShopInfo() {
  // 店铺信息每个游戏独立（旧的全游戏共用数据会自动迁移：原内容复制给每个游戏）
  try {
    const { list } = readShopForGame(game.value, gameOptions.value.map(o => o.value))
    shopList.value = Array.isArray(list) ? list : []
  } catch { /* ignore */ }
}
onMounted(() => {
  // 数据补齐统一在 src/main.js 的 hydrateAll() 里做
  loadShopInfo()
})
// 切换游戏时加载该游戏的店铺信息
watch(game, loadShopInfo)

// 游戏目录可能在挂载后才补齐：数据到了再校正当前游戏（否则会停在硬编码的默认值上）
watch(gameOptions, (opts) => {
  const usable = opts.filter(o => o.value && o.value !== 'all')
  if (usable.length && !usable.some(o => o.value === game.value)) game.value = usable[0].value
  loadShopInfo()
}, { immediate: true })

// 入场动画（统一节奏见 composables/usePageEnter）
const { entered } = usePageEnter()

// 只做筛选，绝不往共享单例（usePrices 的 prices）里写字段：
// 之前给每个分类注入 _cid 当 :key，等于在 computed 内部修改全局状态（computed 必须纯净）。
// 分类名经 dedupeCats 保证唯一，可以直接作为 key。
// 「预设 / 自定义」分类已取消：直接展示该游戏的全部类别
// 隐藏的类别 / 项目只影响展示：价格一览、导出图、文案都会跳过它们，
// 数据完整保留（数据管理里点「隐藏 / 已隐藏」切换，与每日汇报的卡片隐藏同一套做法）。
const allCats = computed(() =>
  (getGame(game.value).categories || [])
    .filter(c => c && !c.hidden)
    .map(c => ({ ...c, items: (c.items || []).filter(it => it && !it.hidden) })),
)

/* ── 名称列宽度：按「每张卡片自己的最长名称」算 ──
   不写死百分比（22% 会让短名称那几行留一大片空白、长名称又换行）。
   也不能全局取一个最大值：单独占满一整行的类别（第一张卡片）名称都很短
   （普托 / 精托 / 全托），用全局最大值会把名称列撑到 140px 宽，
   名称与备注之间空出一大截 —— 所以**每张卡片各自取自己最长的名称**。
   用画布外的一把「尺子」逐条量宽度，取该卡片的最大值 + 名称列右内边距，
   写到卡片的 CSS 变量 --pr-ef-nm-w 上，交给 .pr-ef-nm 做 flex-basis；
   备注列 flex: 1 1 auto，自然吃掉剩下的全部宽度。
   尺子放在画布外：不影响画布尺寸，也不会被导出。 */
const measureRef = ref(null)
const cardNameWidths = ref([])   // 与 allCats 一一对应的名称列宽（px）
const NAME_COL_PAD = 12          // 名称列 padding-right(10) + 2px 余量

function measureNameColumn() {
  const el = measureRef.value
  if (!el || !isEf.value) { cardNameWidths.value = []; return }
  // 量尺在画布外（pos: fixed），拿不到画布上的 --pr-* 变量 —— 皮肤换字体会让它量歪。
  // 这里把名称列「计算后的」排版参数搬到量尺上，量到的宽度才与真实渲染一致。
  const sample = wrapRef.value && wrapRef.value.querySelector('.pr-ef-nm')
  if (sample) {
    const cs = getComputedStyle(sample)
    el.style.fontFamily = cs.fontFamily
    el.style.fontSize = cs.fontSize
    el.style.fontWeight = cs.fontWeight
    el.style.fontStyle = cs.fontStyle
    el.style.textTransform = cs.textTransform
    el.style.letterSpacing = cs.letterSpacing
  }
  const widths = allCats.value.map((cat) => {
    let max = 0
    for (const item of cat.items || []) {
      el.textContent = String(item.name || '')
      const w = el.getBoundingClientRect().width
      if (w > max) max = w
    }
    return max > 0 ? Math.ceil(max) + NAME_COL_PAD : 0
  })
  el.textContent = ''
  cardNameWidths.value = widths
}
onMounted(() => nextTick(measureNameColumn))
watch([allCats, isEf, game, priceTheme, () => look.settings], () => nextTick(measureNameColumn), { deep: true })

async function onBgFile(e) {
  const file = e.target.files?.[0]
  const target = appearanceGameId.value
  if (!file || !target) return
  e.target.value = ''
  const dataUrl = await fileToBgDataUrl(file)
  if (target !== appearanceGameId.value) return
  if (!dataUrl) {
    alert('这张图片没法用作背景（格式不支持或压缩失败）')
    return
  }
  const saved = writePriceBg(dataUrl, target)
  if (saved === null) return alert('背景图未保存，请检查本机存储空间')
  if (!saved) {
    alert('图片压缩后仍然太大，换一张小一些的图吧（上限约 2MB）')
    return
  }
  bgUrl.value = saved
}
function clearBg() {
  if (!appearanceGameId.value) return
  if (writePriceBg('', appearanceGameId.value) === null) return alert('清除背景图失败')
  bgUrl.value = null
}

// toClipboard=true：只写系统剪贴板（与每日汇报「复制到剪切板」同款）
async function exportImage(toClipboard = false) {
  if (!wrapRef.value) return
  const ts = timestampName()
  try {
    const options = {
      backgroundColor: getComputedStyle(wrapRef.value).getPropertyValue('--pr-canvas').trim() || '#ffffff',
      scale: 2,
    }
    // 优先使用浏览器渲染，保留内嵌 SVG、渐变和阴影。
    const canvas = await domToCanvas(wrapRef.value, {
      ...options,
      onCloneNode: keepSingleLines(wrapRef.value, '.pr-ef-cat-name, .pr-ef-cat, .pr-shop-label, .pr-shop-val, .pr-cat-name, .pr-ef-nm, .pr-sign-name'),
    })
      .catch(() => html2canvas(wrapRef.value, options))
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'))
    if (!blob) return
    if (toClipboard) {
      await copyPngBlob(blob)
      return
    }
    downloadBlob(blob, `价格一览_${game.value}_${ts}.png`)
    // 下载的同时也放一份到剪贴板，方便直接粘贴到聊天窗口
    await copyPngBlob(blob)
  } catch { /* 导出失败不影响页面 */ }
}
</script>

<style scoped>
/* ── 价目文案弹窗 ── */
.ct-popup .drawer-content { display: flex; flex-direction: column; }
.pr-skin-search { display: flex; align-items: center; gap: 6px; margin: 12px 0; }
.pr-skin-search button {
  height: 34px; padding: 0 11px; border: 1px solid var(--drawer-rule);
  background: var(--bg-secondary); color: inherit; cursor: pointer; font-size: 12px;
}
.pr-skin-search button[aria-pressed=true], .pr-skin-search button:hover { color: var(--btn-hover-text); background: var(--btn-hover-bg); }
.ct-hint { font-size: 13px; opacity: .8; line-height: 1.6; margin: 0 0 12px; }
.ct-text {
  flex: 1; min-height: 180px; resize: none; scrollbar-width: thin;
  border: 1px solid var(--drawer-rule); background: var(--bg-secondary);
  color: var(--text-primary); font-family: var(--pr-font-mono, var(--font-mono)); font-size: 14px;
  line-height: 1.8; padding: 12px 14px;
}
.ct-text:focus { outline: none; border-color: var(--btn-hover-bg); }
/* 导出区域：完全按原站布局与样式（白色系） */
.price-page { display: flex; flex-direction: column; overflow: hidden; }
.price-page > .local-toolbar { flex-wrap: wrap; }
.skin-picker { max-width: clamp(180px, 20vw, 360px); }
.skin-picker svg { flex: none; }
.skin-picker span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pr-body { flex: 1; min-height: 0; overflow: auto; padding: 16px 0 24px; }
/* 画布颜色全部走变量：内置两套只是两组默认值，导入的皮肤覆盖这些变量即可。
   变量定义写在 .pr-wrap 上，皮肤的作用域类也挂在同一个元素上（双类提高权重）。 */
.pr-wrap {
  --pr-canvas: #ffffff;
  --pr-card-bg: #ffffff;
  --pr-ink: #0d0d0d;
  --pr-ink-2: #454545;
  --pr-ink-dim: #6e6e68;
  --pr-ink-soft: #b0b0ab;
  --pr-rule: #d9d9d6;
  --pr-rule-soft: #e0e0dc;
  --pr-lime: #b8ff3d;
  --pr-accent: #ff00f0;
  --pr-accent-2: #00ffa2;
  /* 字体：默认用全局那两套，皮肤可以在 :scope 里覆盖（量尺跟着一起变） */
  --pr-font-ui: var(--font-ui);
  --pr-font-mono: var(--font-mono);
  /* 色块专用变量：这些以前是写死的 rgba / 没有背景，皮肤改不动 */
  --pr-head-bg: transparent;
  --pr-head-fg: #0d0d0d;
  --pr-no-bg: transparent;
  --pr-no-fg: #6e6e68;
  --pr-price-bg: transparent;
  --pr-price-fg: #0d0d0d;
  --pr-meta-bg: rgba(0, 0, 0, 0.02);
  --pr-meta-fg: #0d0d0d;
  --pr-meta-edge: rgba(0, 0, 0, 0.12);
  --pr-overlay: rgba(255, 255, 255, 0.72);
  --pr-texture: rgba(22, 22, 22, 0.032);
  position: relative; max-width: 900px; margin: 0 auto; padding: 80px 24px 24px; background: var(--pr-canvas); color: var(--pr-ink);
  /* 画布级字体：没显式声明字体的元素（名称、说明等）都继承它 —— 皮肤改 --pr-font-ui 才对全局生效 */
  font-family: var(--pr-font-ui, var(--font-ui)); }
.pr-overlay { position: absolute; inset: 0; background: var(--pr-overlay); z-index: 0; pointer-events: none; }
.pr-content { position: relative; z-index: 1; }
.pr-shop-info {
  display: flex; flex-wrap: wrap; gap: 8px 32px;
  margin-bottom: 16px; padding: 8px 14px;
  border: 1px solid var(--pr-meta-edge); background: var(--pr-meta-bg); color: var(--pr-meta-fg);
}
.pr-shop-tail { margin-top: 16px; margin-bottom: 0; }
.pr-shop-item { display: flex; align-items: baseline; gap: 10px; }
/* 字体与页面内容一致：名称 ← 表格「项目」列，内容 ← 表格「价格」列(.pr-price) */
.pr-shop-label { font-size: 13px; font-weight: 600; }
.pr-shop-val { font-family: var(--pr-font-mono, var(--font-mono)); font-weight: 800; font-size: 14px; word-break: break-all; }
.pr-cat { margin-bottom: 16px; border: 1px solid rgba(0,0,0,0.12); }
.pr-cat-head { display: flex; align-items: baseline; gap: 10px; padding: 8px 14px; border-bottom: 1px solid rgba(0,0,0,0.08); background: var(--pr-head-bg); color: var(--pr-head-fg); }
.pr-cat-name { font-size: 13px; font-weight: 800; letter-spacing: 2px; }
.pr-table { width: 100%; border-collapse: collapse; }
.pr-table th { text-align: left; font-size: 10px; font-family: var(--pr-font-mono, var(--font-mono)); font-weight: 700; letter-spacing: 2px; opacity: 0.6; padding: 5px 14px; border-bottom: 1px solid rgba(0,0,0,0.1); }
.pr-table td { padding: 5px 14px; border-bottom: 1px solid rgba(0,0,0,0.1); font-size: 13px; font-weight: 600; }
.pr-table tr:last-child td { border-bottom: none; }
.pr-col-name { width: 32%; }
.pr-col-price { width: 20%; white-space: nowrap; }
.pr-col-note { width: 48%; opacity: 0.65; font-size: 12px; font-weight: 400; }
.pr-price { font-family: var(--pr-font-mono, var(--font-mono)); font-weight: 800; font-size: 14px; }
.pr-range { font-family: var(--pr-font-mono, var(--font-mono)); opacity: 0.7; font-weight: 700; }
.pr-unit { font-family: var(--pr-font-mono, var(--font-mono)); opacity: 0.55; font-size: 11px; font-weight: 600; }
/* 换成正文字体后，金额靠等宽数字对齐（原来靠等宽字体本身） */
.pr-shop-val,
.pr-price,
.pr-range,
.pr-unit,
.pr-ef-no,
.pr-ef-pr { font-variant-numeric: tabular-nums; }

/* ══════════════════════════════════════════════════════════════════
   终末地风格 · 价目工单
     · 版式：分类是卡片，第一张占满一行，其余并排两列（flex-wrap）
     · 卡片内**每个单项一行**：编号 | 项目 | 说明 | 价格（右对齐）
     · 长文字显示不全就换行，不截断、不省略
     · 装饰：顶边三色条、`//` 眉标、右缘条码、右下斜线纹、卡片角块与刻度、
             卡片底纹斜线、行间虚线、尾部细线
   导出走 html2canvas：纯色 / 边框 / 渐变 / 绝对定位伪元素，不用 grid、不用 clip-path。
   ══════════════════════════════════════════════════════════════════ */
.pr-wrap.pr-ef {
  /* 终末地风格的默认值 = 内置第一套皮肤（data/price-skins.js 里的 endfield） */
  --pr-canvas: #f4f4f2;
  --pr-card-bg: #ffffff;
  --pr-ink: #161616;
  --pr-ink-2: #454545;
  --pr-ink-dim: #6e6e68;
  --pr-ink-soft: #b0b0ab;
  --pr-rule: #d9d9d6;
  --pr-rule-soft: #e0e0dc;
  --pr-lime: #b8ff3d;
  --pr-accent: #ff00f0;
  --pr-accent-2: #00ffa2;
  --pr-font-ui: var(--font-ui);
  --pr-font-mono: var(--font-mono);
  --pr-head-bg: transparent;
  --pr-head-fg: #161616;
  --pr-no-bg: transparent;
  --pr-no-fg: #6e6e68;
  --pr-price-bg: transparent;
  --pr-price-fg: #161616;
  --pr-meta-bg: transparent;
  --pr-meta-fg: #161616;
  --pr-meta-edge: rgba(0, 0, 0, 0.12);
  --pr-overlay: rgba(255, 255, 255, 0.72);
  --pr-texture: rgba(22, 22, 22, 0.032);
  /* 装饰文字：值是带引号的字符串，皮肤改文案就改这里 */
  --pr-deco-head: '// PRICE LIST / 价目工单　·　TR-PRICE 001';
  --pr-deco-tag: '// TR-PRICE / NO.001';
  max-width: 1080px;
  padding: 50px 30px 28px;
  background: var(--pr-canvas);
  color: var(--pr-ink);
}
.pr-wrap.pr-ef::before {
  content: '';
  position: absolute;
  left: 0; right: 0; top: 0;
  height: 3px;
  background: linear-gradient(90deg, var(--pr-accent) 0%, var(--pr-accent) 33.33%, var(--pr-lime) 33.33%, var(--pr-lime) 66.66%, var(--pr-accent-2) 66.66%, var(--pr-accent-2) 100%);
}
.pr-wrap.pr-ef::after {
  content: var(--pr-deco-head);
  position: absolute;
  left: 30px; top: 20px;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 10px;
  letter-spacing: 2.4px;
  color: var(--pr-ink-dim);
}
/* 画布装饰：右缘条码 + 右下斜线纹（绝对定位，不参与布局） */
.pr-ef .pr-content { position: relative; font-size: 13px; }
.pr-ef .pr-content::before {
  content: '';
  position: absolute;
  right: 0; top: 4px; bottom: 4px;
  width: 5px;
  background: repeating-linear-gradient(180deg,
    rgba(22, 22, 22, 0.26) 0, rgba(22, 22, 22, 0.26) 1px,
    transparent 1px, transparent 5px);
  pointer-events: none;
}
.pr-ef .pr-content::after {
  content: '';
  position: absolute;
  right: 12px; bottom: 0;
  width: 104px; height: 104px;
  background: repeating-linear-gradient(-45deg,
    rgba(22, 22, 22, 0.1) 0, rgba(22, 22, 22, 0.1) 1px,
    transparent 1px, transparent 7px);
  pointer-events: none;
}
/* 抬头：一行小字 + 细线（底色/文字色走变量，--pr-meta-bg 在终末地下默认透明） */
.pr-ef .pr-shop-info {
  border: none;
  border-bottom: 1px solid var(--pr-rule);
  background: var(--pr-meta-bg);
  color: var(--pr-meta-fg);
  padding: 0 0 8px;
  margin-bottom: 10px;
  gap: 4px 20px;
}
.pr-ef .pr-shop-label {
  color: var(--pr-meta-fg);
  opacity: 0.72;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.04em;
}
.pr-ef .pr-shop-val { color: var(--pr-ink); font-size: 13px; font-weight: 800; }
/* 卡片：flex 两列，第一张占满 */
.pr-ef .pr-ef-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.pr-ef .pr-ef-card {
  position: relative;
  flex: 1 1 calc(50% - 5px);
  min-width: 0;
  padding: 9px 12px 9px 11px;
  background-color: var(--pr-card-bg);
  background-image: repeating-linear-gradient(-45deg,
    rgba(22, 22, 22, 0.024) 0, rgba(22, 22, 22, 0.024) 1px,
    transparent 1px, transparent 8px);
  border: 1px solid var(--pr-ink);
  box-shadow: inset 3px 0 0 var(--pr-lime);
}
.pr-ef .pr-ef-card.wide { flex: 1 1 100%; }
/* 卡片装饰：右上角 lime 角块 + 右下刻度 */
.pr-ef .pr-ef-card::before {
  content: '';
  position: absolute;
  right: 0; top: 0;
  width: 12px; height: 12px;
  background: var(--pr-lime);
  pointer-events: none;
}
.pr-ef .pr-ef-card::after {
  content: '';
  position: absolute;
  right: 14px; bottom: 7px;
  width: 46px; height: 4px;
  background: repeating-linear-gradient(90deg,
    rgba(22, 22, 22, 0.32) 0, rgba(22, 22, 22, 0.32) 1px,
    transparent 1px, transparent 4px);
  pointer-events: none;
}
/* 卡片头：编号 + 名称 + 右侧 lime 刻度 */
.pr-ef .pr-ef-card-head {
  position: relative;
  display: flex;
  align-items: baseline;
  gap: 6px;
  padding: 0 18px 4px 0;
  margin-bottom: 1px;
  border-bottom: 2px solid var(--pr-ink);
  background: var(--pr-head-bg);
  color: var(--pr-head-fg);
}
.pr-ef .pr-ef-card-head::after {
  content: '';
  position: absolute;
  right: 0; bottom: 5px;
  width: 22px; height: 2px;
  background: var(--pr-lime);
  pointer-events: none;
}
.pr-ef .pr-ef-cat {
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.4px;
  color: var(--pr-ink-dim);
}
.pr-ef .pr-ef-cat-name {
  font-size: 13px;
  font-weight: 900;
  letter-spacing: 0.8px;
}
/* 条目：每个单项一行 —— 编号 | 项目 | 说明 | 价格（右对齐） */
.pr-ef .pr-ef-items { margin: 0; }
.pr-ef .pr-ef-item {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px dashed var(--pr-rule-soft);
  font-size: 12.5px;
  line-height: 1.45;
}
.pr-ef .pr-ef-item:last-child { border-bottom: none; }
.pr-ef .pr-ef-no {
  flex: 0 0 auto;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 10px;
  font-weight: 800;
  color: var(--pr-no-fg);
  background: var(--pr-no-bg);
  font-variant-numeric: tabular-nums;
}
.pr-ef .pr-ef-nm {
  flex: 0 1 auto;
  min-width: 0;
  /* 名称过长同样换行，不挤掉说明 */
  white-space: normal;
  overflow-wrap: anywhere;
  font-weight: 800;
  letter-spacing: 0.2px;
}
.pr-ef .pr-ef-note {
  flex: 1 1 auto;
  min-width: 0;
  /* 显示不全就换行，不截断也不省略 */
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
  line-height: 1.55;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 11.5px;
  color: var(--pr-ink-2);
}
.pr-ef .pr-ef-pr {
  flex: 0 0 auto;
  margin-left: auto;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
/* ══════════════════════════════════════════════════════════════════
   追加装饰（全部是背景图层 / inset 阴影 / 绝对定位伪元素，导出安全）
     · 画布：24px 工程网格 + 左上坐标十字 + 底部墨线
     · 抬头：下方一条刻度带
     · 卡片：底缘墨线；卡片头的编号前一枚 lime 小方块
     · 条目：行首一条刻度线；有说明的行在名称与价格之间拉一条点线引导
     · 卡片区左下角：工单编号（// TR-PRICE / NO.001）
   ══════════════════════════════════════════════════════════════════ */
/* 画布底纹：只有平铺网格（坐标十字改用真实元素 .pr-ef-cross，见文件后半段的装饰块） */
.pr-wrap.pr-ef {
  background-color: var(--pr-canvas);
  background-image:
    linear-gradient(90deg, var(--pr-texture) 0, var(--pr-texture) 1px, transparent 1px),
    linear-gradient(180deg, var(--pr-texture) 0, var(--pr-texture) 1px, transparent 1px);
  background-size: 24px 24px, 24px 24px;
  background-position: 0 0, 0 0;
  background-repeat: repeat, repeat;
  border-bottom: 3px solid var(--pr-ink);
}
/* 抬头下的刻度带 */
.pr-ef .pr-shop-info { position: relative; }
.pr-ef .pr-shop-info::after {
  content: '';
  position: absolute;
  left: 0; right: 0; bottom: -5px;
  height: 3px;
  background: repeating-linear-gradient(90deg,
    rgba(22, 22, 22, 0.24) 0, rgba(22, 22, 22, 0.24) 1px,
    transparent 1px, transparent 6px);
  pointer-events: none;
}
/* 卡片底缘墨线（与左缘 lime 条同一套 inset 语言） */
.pr-ef .pr-ef-card {
  box-shadow: inset 3px 0 0 var(--pr-lime), inset 0 -2px 0 var(--pr-ink);
}
/* 卡片头编号前的 lime 小方块 */
.pr-ef .pr-ef-cat::before {
  content: '';
  display: inline-block;
  width: 5px; height: 5px;
  margin-right: 5px;
  vertical-align: middle;
  background: var(--pr-lime);
}
/* 条目行首刻度线：已随「四列对齐」一节停用（装饰改放在编号列与价格列上） */
.pr-ef .pr-ef-item { position: relative; }
/* 名称与价格之间的点线引导：见文件末尾「四列对齐」一节 */
/* 卡片区左下角的工单编号 */
.pr-ef .pr-ef-cards { position: relative; }
.pr-ef .pr-ef-cards::before {
  content: var(--pr-deco-tag);
  position: absolute;
  left: 0; bottom: -16px;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 9px;
  letter-spacing: 2px;
  color: var(--pr-ink-soft);
  pointer-events: none;
}
/* ══════════════════════════════════════════════════════════════════
   画布 / 卡片装饰（真实元素 + 伪元素）

   ⚠ 这里的坑：**不要用多层 background-image 定位实心色块**。
   html2canvas 不认 `background-size` / `background-position` 的列表写法，
   层数一多就整层回落到 auto —— `linear-gradient(90deg, var(--pr-ink) 0, var(--pr-ink) 100%)`
   于是铺满整张画布，导出的 PNG 变成一整块黑（卡片、空白全都 var(--pr-ink)）。
   所以：平铺纹理（网格 / 斜线）才用 background-image，
   需要定位的色块一律用绝对定位的真实元素或伪元素。
   ══════════════════════════════════════════════════════════════════ */
/* 画布网格在上述「画布底纹」块里定义，这里不再重复 */
.pr-wrap.pr-ef::after {
  content: var(--pr-deco-head);
}
/* 装饰层：绝对定位，不占布局、不拦鼠标 */
.pr-ef .pr-ef-deco { position: absolute; inset: 0; pointer-events: none; }
.pr-ef .pr-ef-deco i { position: absolute; display: block; }
/* 左缘竖向刻度带 */
.pr-ef .pr-ef-rail {
  left: 0; top: 50px; bottom: 22px; width: 4px;
  background: repeating-linear-gradient(180deg,
    rgba(22, 22, 22, 0.22) 0, rgba(22, 22, 22, 0.22) 1px,
    transparent 1px, transparent 10px);
}
/* 左上坐标十字 */
.pr-ef .pr-ef-cross { left: 20px; top: 20px; width: 13px; height: 13px; }
.pr-ef .pr-ef-cross::before,
.pr-ef .pr-ef-cross::after {
  content: ''; position: absolute; background: rgba(22, 22, 22, 0.34);
}
.pr-ef .pr-ef-cross::before { left: 0; right: 0; top: 6px; height: 1px; }
.pr-ef .pr-ef-cross::after { top: 0; bottom: 0; left: 6px; width: 1px; }
/* 三枚角块：右上 lime + 墨色、左下 lime */
.pr-ef .pr-ef-corner-lime { right: 0; top: 0; width: 10px; height: 10px; background: var(--pr-lime); }
.pr-ef .pr-ef-corner-ink { right: 0; top: 10px; width: 6px; height: 6px; background: var(--pr-ink); }
.pr-ef .pr-ef-corner-foot { left: 0; bottom: 0; width: 10px; height: 10px; background: var(--pr-lime); }
/* 卡片：底纹斜线沿用上面 `.pr-ef-card` 的那层（平铺，导出安全）；
   右侧竖向刻度 + 左下角墨块用装饰元素画 */
.pr-ef .pr-ef-card-deco { position: absolute; inset: 0; pointer-events: none; }
.pr-ef .pr-ef-card-deco::before {
  content: '';
  position: absolute;
  right: 6px; top: 0; bottom: 0; width: 4px;
  background: repeating-linear-gradient(180deg,
    rgba(22, 22, 22, 0.18) 0, rgba(22, 22, 22, 0.18) 1px,
    transparent 1px, transparent 12px);
}
.pr-ef .pr-ef-card-deco::after {
  content: '';
  position: absolute;
  left: 0; bottom: 0; width: 8px; height: 8px;
  background: var(--pr-ink);
}
/* 卡片头：名称右侧的一小段条码（单层渐变 + 元素自身尺寸，导出安全） */
.pr-ef .pr-ef-card-head::before {
  content: '';
  position: absolute;
  right: 20px; top: 2px;
  width: 34px; height: 7px;
  background: repeating-linear-gradient(90deg,
    rgba(22, 22, 22, 0.34) 0, rgba(22, 22, 22, 0.34) 1px,
    transparent 1px, transparent 3px);
  pointer-events: none;
}
/* 条目：行尾 lime 标记已停用（同项的行首/行尾装饰改到编号列与价格列上） */
/* 尾部备注：上方一枚墨色小条 */
.pr-ef .pr-shop-tail { position: relative; }
.pr-ef .pr-shop-tail::before {
  content: '';
  position: absolute;
  left: 0; top: -7px;
  width: 12px; height: 3px;
  background: var(--pr-ink);
  pointer-events: none;
}
/* 尾部备注：单独一行 */
.pr-ef .pr-shop-tail {
  margin-top: 10px;
  margin-bottom: 0;
  padding-top: 7px;
  border-top: 1px solid var(--pr-rule);
  border-bottom: none;
}
/* ══════════════════════════════════════════════════════════════════
   条目列对齐：编号 / 名称 / 说明 / 价格 四列
   用 flex + 固定 flex-basis（不用 table —— table 自动布局会把名称列挤没）：
     · 编号列 30px、名称列 30%（同一张卡片里每行等宽）→ 说明起点对齐
     · 价格列固定 96px、右对齐 → 右缘对齐
     · 说明列占剩余宽度，过长就在自己列内换行
   ══════════════════════════════════════════════════════════════════ */
.pr-ef .pr-ef-items { margin: 0; }
.pr-ef .pr-ef-item {
  display: flex;
  align-items: baseline;
  gap: 0;
  padding: 6px 0;
  border-bottom: 1px dashed var(--pr-rule-soft);
  position: relative;
}
.pr-ef .pr-ef-item:last-child { border-bottom: none; }
/* 编号列 */
.pr-ef .pr-ef-no {
  flex: 0 0 26px;
  padding: 0;
}
/* 名称列：宽度 = 最长的单项名称（JS 量出来写到 --pr-ef-nm-w），
   不再写死百分比 —— 短名称那几行不会白留一大片，长名称也不用每行都换行 */
.pr-ef .pr-ef-nm {
  flex: 0 0 var(--pr-ef-nm-w, 22%);
  max-width: 45%;
  min-width: 0;
  padding-right: 10px;
  white-space: normal;
  overflow-wrap: anywhere;
  font-weight: 800;
  letter-spacing: 0.2px;
}
/* 量名称宽度用的尺子：画布外、不可见，但字体字号与 .pr-ef-nm 完全一致。
   用 fixed 放在视口外 —— 不参与文档流，也不会撑出滚动条。 */
.pr-ef-measure {
  position: fixed;
  left: -9999px; top: 0;
  visibility: hidden;
  white-space: nowrap;
  font-family: var(--pr-font-ui, var(--font-ui));
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 0.2px;
  pointer-events: none;
}
/* 说明列：占剩余（备注是四列里最宽的），长文字换行不截断 */
.pr-ef .pr-ef-note {
  display: flex;
  align-items: baseline;
  flex: 1 1 auto;
  min-width: 0;
  padding: 0 4px 0 0;
  white-space: normal;
  overflow-wrap: anywhere;
  word-break: break-word;
  line-height: 1.4;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 12px;
  color: var(--pr-ink-2);
}
.pr-ef .pr-ef-note-text { flex: 0 1 auto; min-width: 0; }
/* 备注文字到价格之间拉一条点线引导：把备注和价格连成一行，
   不然备注短的时候右半边全空，看起来「孤零零挂在左边」。
   点线用 border 画（html2canvas 认），不用 background-size 平铺。 */
.pr-ef .pr-ef-note::after {
  content: '';
  flex: 1 1 auto;
  min-width: 10px;
  margin: 0 8px;
  border-bottom: 1px dotted rgba(22, 22, 22, 0.26);
  transform: translateY(-2px);
}
/* 没有备注的行不画点线（避免空行出现一条无来由的虚线） */
.pr-ef .pr-ef-note.is-empty::after { content: none; }
/* 价格列：固定宽 + 右对齐（右缘与上一行对齐） */
.pr-ef .pr-ef-pr {
  flex: 0 0 84px;
  position: relative;
  padding-left: 8px;
  margin-left: 0;
  text-align: right;
  white-space: nowrap;
  font-family: var(--pr-font-mono, var(--font-mono));
  font-weight: 900;
  font-variant-numeric: tabular-nums;
  color: var(--pr-price-fg);
  background: var(--pr-price-bg);
}
.pr-ef .pr-ef-pr::after {
  content: '';
  position: absolute;
  right: -8px; top: 4px; bottom: 4px;
  width: 2px;
  background: var(--pr-lime);
}
/* 行级伪元素保持关闭（装饰已放在编号列 / 价格列上） */
.pr-ef .pr-ef-item::before,
.pr-ef .pr-ef-item::after { content: none; }

/* ══════════════════════════════════════════════════════════════════
   个人标签（署名）—— 画布底部右侧，导出图里也保留
     原版：灰色小字 + 一条细短线
     终末地：等宽小字 + lime 竖条（与工单编号同一套语言）
   ══════════════════════════════════════════════════════════════════ */
.pr-sign {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 14px;
  padding-top: 8px;
  border-top: 1px solid var(--pr-rule);
}
.pr-sign .pr-sign-mark {
  display: block;
  width: 18px;
  height: 1px;
  background: currentColor;
  opacity: 0.5;
}
.pr-sign .pr-sign-name {
  font-size: 11px;
  letter-spacing: 0.22em;
  opacity: 0.72;
}
/* 终末地风格：等宽小字 + lime 竖条 */
.pr-sign.pr-sign-ef {
  border-top: none;
  margin-top: 16px;
  padding-top: 0;
}
.pr-sign.pr-sign-ef .pr-sign-mark {
  width: 2px;
  height: 11px;
  background: var(--pr-lime);
  opacity: 1;
}
.pr-sign.pr-sign-ef .pr-sign-name {
  font-family: var(--pr-font-mono, var(--font-mono));
  font-size: 10px;
  letter-spacing: 0.18em;
  color: var(--pr-ink-dim);
  opacity: 1;
}

/* ── 外观包面板 ─────────────────────────────────────────────── */
.pr-skin-list { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 28px; }
.pr-skin-cell { position: relative; width: calc(50% - 6px); }
.pr-skin-item, .pr-image-tools button, .look-actions button, .pr-skin-del {
  background: var(--bg-primary); color: var(--text-primary); cursor: pointer;
  border: 1px solid var(--border-color); font-size: 12px; padding: 7px 12px;
}
.pr-skin-item { width: 100%; height: 100%; display: flex; flex-direction: column; text-align: left; gap: 6px; padding: 10px; }
.pr-skin-item.active { outline: 2px solid var(--text-primary); outline-offset: -2px; }
.pr-skin-item.active .pr-skin-name::before { content: '✓'; background: var(--accent); color: var(--accent-ink); margin-right: 6px; padding: 0 3px; }
.pr-skin-name { font-size: 14px; font-weight: 700; overflow-wrap: anywhere; }
.pr-skin-hint { font-size: 12px; opacity: .75; line-height: 1.6; }
.pr-skin-del { position: absolute; top: 6px; right: 6px; padding: 3px 7px; }
.pr-sample { background: #eee; padding: 14px; display: flex; flex-wrap: wrap; gap: 5px; height: 110px; }
.pr-sample i { width: 100%; background: linear-gradient(90deg,#555 20%,transparent 20% 40%,#222 40% 48%,transparent 48% 58%,#bbb 58%) left center / 90% 4px no-repeat; border-bottom: 1px solid #ccc; }
.pr-sample.cards { background: #deded8; }
.cards i { flex: 1; background-color: white; background-position: center; border-left: 4px solid #bbfa18; border-top: 7px solid #181818; }
.cards i:first-child { flex-basis: 100%; }
.pr-image-tools { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.pr-image-tools img { width: 84px; height: 54px; object-fit: cover; }
.pr-skin-item:hover { border-color: var(--text-primary); }
.pr-image-tools button:hover, .look-actions button:hover, .pr-skin-del:hover { background: var(--btn-hover-bg); color: var(--btn-hover-text); }
.pr-skin-notice { margin-top: 10px; font-size: 12px; color: #c0392b; }
</style>
