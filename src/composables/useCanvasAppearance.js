import { computed, reactive, ref, watchEffect, onBeforeUnmount } from 'vue'
import { readJSON, writeJSON, removeKey } from '@/data/storage.js'
import { lookCss, normalizeLook } from '@/domain/canvas-appearance.js'

// 同一套皮肤在多份日报中共用修改，样式本身只命中所属画布。
const overrides = reactive({})
let serial = 0

export function useCanvasAppearance(kind, themeId, importedTheme) {
  const className = 'canvas-look-' + (++serial)
  const prefix = 'tr-look-' + kind + '-'
  const key = computed(() => prefix + themeId.value)
  const failed = ref(false)
  const settings = computed(() => {
    const saved = overrides[key.value] ?? readJSON(key.value, null)
    return normalizeLook(kind, saved ?? importedTheme.value?.appearance)
  })
  const style = document.createElement('style')
  document.head.append(style)
  watchEffect(() => {
    // 全局直角规则含 #app。仅在画布内提高优先级，允许用户自定义圆角。
    const root = ':is(#app, .' + className + ')' + ('.' + className).repeat(5)
    style.textContent = lookCss(kind, settings.value, root)
  }, { flush: 'sync' })
  onBeforeUnmount(() => style.remove())

  function update(next) {
    overrides[key.value] = normalizeLook(kind, next)
    failed.value = !writeJSON(key.value, overrides[key.value])
  }
  function label(name, fallback) {
    return settings.value['text/' + name] ?? fallback
  }
  function forget(id) {
    removeKey(prefix + id)
    delete overrides[prefix + id]
  }
  // 基础 CSS 和可编辑的覆盖值分开导出，导入后单项重置才能回到原始配色。
  function withoutOverrides(fn) {
    style.disabled = true
    try { return fn() } finally { style.disabled = false }
  }
  return reactive({ kind, key, className, settings, failed, update, label, forget, withoutOverrides })
}
