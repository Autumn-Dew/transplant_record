import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import { gamesRepo } from '@/data/repos.js'
import { usableGames } from '@/domain/games.js'
import { rotations, rotationReset, saveWorkspace, saveRotations, workspaceFor } from '@/data/rotations.js'
import { advanceStep, lengthOf, newWorkspace, positionAt, resolveSteps, stepAt, stepFeedback } from '@/domain/rotation.js'
import { buildRelay, relayPosition } from '@/domain/rotationRelay.js'
import { actions, rates } from '../../electron/rotation-shortcuts.mjs'
import { playbackPosition, skillBinding } from '../../electron/rotation-input.mjs'
import { clockNow, useRotationClock } from './useRotationClock.js'
import { useGlobalTheme } from './useGlobalTheme.js'

export function useRotation(visible, editing) {
  const games = computed(() => usableGames(gamesRepo.state.value))
  const game = computed(() => games.value.find(g => g.id === rotations.value.gameId) || games.value[0])
  const gameId = computed(() => game.value?.id)
  const empty = computed(() => newWorkspace(gameId.value))
  const doc = computed(() => workspaceFor(gameId.value) || empty.value)
  const plan = computed(() => doc.value.plans.find(p => p.id === doc.value.active))
  const relay = shallowRef(null)
  let singleLoop = false
  const selectedId = ref('')
  const rows = computed(() => relay.value?.rows ?? resolveSteps(doc.value, plan.value))
  const selected = computed(() => rows.value.find(s => s.id === selectedId.value))
  const total = computed(() => relay.value?.total ?? lengthOf(rows.value))
  const past = shallowRef([])
  const future = shallowRef([])
  const message = ref('')
  let timer
  function notify(value) {
    message.value = value
    clearTimeout(timer)
    timer = setTimeout(() => { message.value = '' }, 4000)
  }

  // 仅动作变化时向另一个窗口发送时间基准，后台播放无需持续 IPC。
  const clock = shallowRef({ at: 0, playing: false, stamp: 0, rate: 1, loop: false, loopFrom:0, input:'off' })
  const byKey = computed(()=>clock.value.input==='step')
  const feedback = shallowRef({})
  const stepTimes = computed(()=>[...new Set(rows.value.map(row=>row.at))])
  const time = useRotationClock(() => clock.value, () => total.value, () => visible.value)
  const currentLeg = computed(()=>relay.value && relayPosition(relay.value,time.value))
  const stepNumber = computed(()=>time.value>=total.value ? stepTimes.value.length : stepTimes.value.indexOf(time.value)+1)
  const playing = computed(() => clock.value.playing && time.value < total.value)
  watch(time, at => {
    if (clock.value.playing && !clock.value.loop && at>=total.value) transport({ at:total.value, playing:false })
  })
  function transport(action) {
    const stamp = clockNow()
    const {at,round} = playbackPosition(clock.value, total.value, stamp)
    const wrapped = action.at == null && !!(clock.value.wrapped || round)
    clock.value = { ...clock.value, at, stamp, wrapped, advancedFrom:null, ...action }
  }
  function toggle() {
    if (!total.value) return notify('先把技能加入时间轴')
    const at = positionAt(clock.value, total.value, clockNow())
    if (byKey.value && !clock.value.playing) {
      const issue = stepProblem()
      if (issue) return notify(issue)
      return transport({at:stepAt(rows.value,at>=total.value ? 0 : at), playing:true, wrapped:at<total.value && clock.value.wrapped})
    }
    if (at >= total.value) transport({ at: 0, playing: true })
    else transport({ playing: !clock.value.playing })
  }
  function seek(at) {
    feedback.value = {}
    transport({at:byKey.value ? stepAt(rows.value,at) : Math.min(total.value, Math.max(0, at))})
  }
  function stop() {
    feedback.value = {}
    transport({at:byKey.value ? stepAt(rows.value,0) : 0, playing:false})
  }
  function restart() {
    if (!total.value) return
    const problem = byKey.value && stepProblem()
    if (problem) return notify(problem)
    feedback.value = {}
    transport({at:byKey.value ? stepTimes.value[0] : 0, playing:true})
  }
  function jump(direction) {
    const steps = stepTimes.value
    if (!steps.length) return
    const at = positionAt(clock.value,total.value,clockNow())
    const index = at>=total.value ? steps.length : steps.findLastIndex(start=>start<=at)
    const target = index+direction
    if (target>=0 && target<steps.length) return seek(steps[target])
    if (clock.value.loop) seek(direction<0 ? steps.at(-1) : steps.find(t=>t>=clock.value.loopFrom))
    else if (direction<0) seek(steps[0])
  }
  function changeRate(direction) {
    if (byKey.value) return notify('按键推进模式不使用播放速度')
    const rate = rates[rates.indexOf(clock.value.rate)+direction]
    if (rate) transport({rate})
  }
  function pause() { if (clock.value.playing) transport({ playing: false }) }

  function attempt(fn) {
    try { fn(); return true } catch (e) { notify(e.message); return false }
  }
  function replace(next) {
    pause()
    const changed = next.active !== plan.value.id
    saveWorkspace(next)
    if (changed) resetSelection()
    else if (time.value > total.value) seek(total.value)
  }
  // 每次只提交一次编辑。拖动过程中使用临时预览，不产生中间快照。
  function edit(fn) {
    if (relay.value) return false
    return attempt(() => {
      const before = doc.value
      const copy = structuredClone(before)
      const next = fn(copy, copy.plans.find(p => p.id === copy.active))
      replace(next || copy)
      past.value = [...past.value.slice(-39), before]
      future.value = []
    })
  }
  function travel(from, to) {
    if (relay.value || !from.value.length) return
    attempt(() => {
      const before = doc.value
      // 排轴编辑的撤销记录不回退单独保存的接力设置。
      replace({...from.value.at(-1), relay:before.relay})
      to.value = [...to.value, before]
      from.value = from.value.slice(0, -1)
    })
  }
  function resetSelection() {
    selectedId.value = ''
    stop()
  }
  const undo = () => travel(past, future)
  const redo = () => travel(future, past)
  // 接力是只读播放视图。进入和退出都不改变上次编辑的排轴或它的循环开关。
  function switchRelay(next) {
    if (!relay.value) singleLoop = clock.value.loop
    relay.value = next
    selectedId.value = ''
    feedback.value = {}
    const input = byKey.value && stepProblem() ? 'off' : clock.value.input
    transport({at:input==='step' ? stepTimes.value[0] ?? 0 : 0, playing:false, input,
      loop:next ? next.loopTo!==null : singleLoop, loopFrom:next?.loopFrom ?? 0})
  }
  function applyRelay(config) {
    return attempt(() => {
      const next = buildRelay(doc.value, config)
      const issue = byKey.value && stepProblem(next.rows)
      if (issue) throw new Error(issue)
      saveWorkspace({...doc.value, relay:config})
      switchRelay(next)
    })
  }
  function exitRelay() {
    if (relay.value) switchRelay(null)
  }
  function choosePlan(id) {
    exitRelay()
    if (id === plan.value.id || !doc.value.plans.some(p => p.id === id)) return
    if (attempt(() => replace({ ...doc.value, active: id }))) {
      // 历史快照包含整套角色库及所有排轴，手动切换后不能撤销到另一套。
      past.value = []
      future.value = []
    }
  }
  const settings = value => attempt(() => saveRotations(value))
  const chooseGame = id => settings({ gameId: id })

  const api = window.electron
  const floating = ref(false)
  const hidden = ref(false)
  const busy = ref(false)
  const unavailable = ref([])
  const keysEnabled = computed(() => !!total.value && (visible.value || floating.value) && !editing.value)
  watch([keysEnabled, () => rotations.value.keys], async ([enabled,keys],_,cleanup) => {
    if (!api?.bindRotationKeys) return
    let current = true
    cleanup(() => { current = false })
    let bound = []
    try { bound = await api.bindRotationKeys(enabled ? keys : null) } catch { /* 下方显示冲突 */ }
    if (current && enabled) unavailable.value = actions.filter(name => keys[name] && !bound.includes(name))
  }, { immediate:true })

  // 需本次主动开启。暂停、切换排轴或离开页面且没有悬浮窗时停止检查。
  const matchable = computed(() => rows.value.filter(row => skillBinding(row.key)))
  function stepProblem(steps=rows.value) {
    const reserved = [...actions.map(name=>rotations.value.keys[name]),'Alt+P'].map(skillBinding).filter(Boolean)
    for (const row of steps) {
      const key = skillBinding(row.key)
      if (!key) return '请先为「'+row.actor+' · '+row.skill+'」填写可检测的按键'
      if (reserved.some(b=>b.vk===key.vk && b.mask===key.mask)) return row.key+' 与全局快捷键冲突，请修改快捷键或技能按键'
    }
  }
  function setInput(input) {
    if (input!=='off' && !api?.checkRotation) return notify('按键检测需要 Windows 桌面端')
    if (input==='feedback' && !matchable.value.length) return notify('请先为技能填写按键，例如 E、Shift+Q 或 左键×3')
    const issue = input==='step' && stepProblem()
    if (issue) return notify(issue)
    if (input==='feedback' && matchable.value.length!==rows.value.length) notify('部分动作没有可识别的按键，仅显示提示')
    feedback.value = {}
    const at = positionAt(clock.value,total.value,clockNow())
    transport({input,at:input==='step' ? stepAt(rows.value,at>=total.value ? 0 : at) : at})
  }
  const offMatch = api?.onRotationMatch?.((stamp,incoming) => {
    const c = clock.value
    if (c.input==='off' || !c.playing || stamp!==c.stamp) return
    if (!byKey.value) { feedback.value = incoming; return }
    const {results, rearm} = stepFeedback(rows.value,c,feedback.value,incoming)
    const next = advanceStep(rows.value,c,results,total.value)
    feedback.value = next ? {} : results
    if (next) transport({...next, advancedFrom:c.stamp, wrapped:next.playing && (c.wrapped || next.at<=c.at)})
    else if (rearm) transport({})
  })
  watch([clock, matchable, keysEnabled], async ([c,steps,active],_,cleanup) => {
    if (!api?.checkRotation) return
    if (!byKey.value && Object.keys(feedback.value).length) feedback.value = {}
    const state = c.input!=='off' && active && c.playing && steps.length ? {
      completed:Object.keys(feedback.value).filter(id=>feedback.value[id]===true),
      progress:Object.fromEntries(Object.entries(feedback.value).filter(([,v])=>v?.hits).map(([id,v])=>[id,v.hits])),
      clock:c, total:total.value, rows:steps.map(({id,key,presses,at,end,order}) => ({id,key,presses,at,end,order})),
    } : null
    let current = true
    cleanup(() => { current = false })
    const ok = await api.checkRotation(state).catch(()=>false)
    if (current && state && !ok) {
      if (byKey.value) pause()
      setInput('off')
      notify('按键检测不可用，请确认已在 Windows 桌面端安装依赖')
    }
  })
  const { themeId, familyId } = useGlobalTheme()
  const overlayTheme = shallowRef(null)
  watch(themeId, () => {
    const css = getComputedStyle(document.documentElement)
    overlayTheme.value = { family:familyId.value, accent:css.getPropertyValue('--accent').trim() }
  }, { immediate:true, flush:'post' })
  const snapshot = computed(() => ({
    theme:overlayTheme.value,
    name: game.value?.name + ' / ' + (relay.value ? '接力' : plan.value.name), rows: rows.value,
    total: total.value, clock: clock.value, opacity: rotations.value.opacity, scale:rotations.value.scale, snap:rotations.value.snap,
    locked: rotations.value.locked, mode: rotations.value.mode, hidden:hidden.value, feedback:feedback.value,
  }))
  watch(snapshot, value => {
    if (floating.value) api.updateRotation(value)
  })
  const lock = () => settings({ locked: !rotations.value.locked })
  function closeOverlay() {
    if (floating.value || busy.value) api?.closeRotation?.()
    floating.value = false
    hidden.value = false
  }
  function toggleVisibility() {
    if (busy.value) return
    if (!floating.value) return toggleOverlay()
    hidden.value = !hidden.value
  }
  async function toggleOverlay() {
    if (floating.value) return closeOverlay()
    if (!api?.openRotation) return notify('请在桌面客户端打开悬浮窗')
    if (!total.value) return notify('先把技能加入时间轴')
    busy.value = true
    try {
      await api.openRotation(snapshot.value)
      floating.value = true
      api.updateRotation(snapshot.value)
    } catch { notify('悬浮窗打开失败，请重启桌面客户端后再试') }
    finally { busy.value = false }
  }
  const modes = ['single','compact','detail']
  const playActions = {
    toggle, restart, reset:stop, previous:()=>jump(-1), next:()=>jump(1),
    loop:()=>transport({loop:!clock.value.loop}),
    slower:()=>changeRate(-1), faster:()=>changeRate(1), visibility:toggleVisibility,
  }
  const panelActions = {
    lock, closeOverlay,
    layout:()=>settings({mode:modes[(modes.indexOf(rotations.value.mode)+1)%modes.length]}),
    lighter:()=>settings({opacity:Math.max(30,rotations.value.opacity-5)}),
    darker:()=>settings({opacity:Math.min(100,rotations.value.opacity+5)}),
  }
  const unsubscribe = api?.onRotationAction?.(action => {
    if (action === 'closed') { floating.value = false; hidden.value = false }
    else if (!editing.value && Object.hasOwn(playActions,action)) playActions[action]()
    else if (!editing.value && floating.value && Object.hasOwn(panelActions,action)) panelActions[action]()
  })
  watch([gameId,rotationReset], () => {
    exitRelay()
    setInput('off')
    past.value = []
    future.value = []
    resetSelection()
    closeOverlay()
  }, { flush: 'sync' })
  watch(() => plan.value.id, () => { setInput('off'); stop() })
  watch(rows, () => { if (byKey.value) seek(clock.value.at) })
  watch(floating, open => { if (!open && !visible.value) pause() })
  watch(total, duration => {
    if (!duration) { setInput('off'); stop(); closeOverlay() }
  })
  onUnmounted(() => {
    clearTimeout(timer)
    unsubscribe?.()
    offMatch?.()
    api?.checkRotation?.(null)
    api?.bindRotationKeys?.(null)
    closeOverlay()
  })
  return { games, game, gameId, chooseGame, doc, plan, choosePlan, rows, total, time, clock, playing,
    seek, pause, toggle, stop, transport, selectedId, selected, edit, past, future, undo, redo, notify,
    message, settings, lock, floating, busy, unavailable, toggleOverlay, hidden, toggleVisibility,
    setInput, byKey, stepNumber, stepTimes, feedback, relay, currentLeg, applyRelay, exitRelay }
}
