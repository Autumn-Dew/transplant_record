<template>
  <section v-if="data" :class="{ locked: data.locked }" :data-family="data.theme?.family"
    :style="{ '--panel-alpha': data.opacity / 100, '--signal':data.theme?.accent }"
    :title="data.name" @mouseleave="menu=false" @keydown.esc="menu=false">
    <RollingCues :data="data" :time="time" :wrapped="wrapped"/>
    <button v-if="!data.locked" class="handle" :aria-expanded="menu" aria-label="播放控制"
      title="展开控制，拖动卡片可对齐屏幕中线" @click="menu=!menu">{{ menu?'×':'⋮' }}</button>
    <header v-if="!data.locked && menu">
      <button @click="control('toggle')">{{ data.clock.playing && time < data.total ? '暂停' : '播放' }}</button>
      <button @click="control('reset')">复位</button>
      <button @click="control('lock')" title="锁定后鼠标穿透，可在技能排轴解锁">锁定</button>
      <button @click="control('close')">关闭</button>
    </header>
  </section>
</template>
<script setup>
import { onMounted, onUnmounted, ref, shallowRef } from 'vue'
import RollingCues from './RollingCues.vue'
import { useRotationClock } from '@/composables/useRotationClock.js'
const data = shallowRef(null)
const menu = ref(false)
const wrapped = ref(false)
const time = useRotationClock(() => data.value?.clock || { at:0 }, () => data.value?.total || 0, undefined, wrapped)
function control(action) {
  menu.value = false
  window.rotation.control(action)
}
window.rotation?.listen(snapshot => {
  data.value = snapshot
  if (snapshot.locked || snapshot.hidden) menu.value = false
})
const observer = new ResizeObserver(([entry]) => window.rotation?.fit(Math.ceil(entry.contentRect.height)))
onMounted(() => observer.observe(document.querySelector('#overlay')))
onUnmounted(() => observer.disconnect())
</script>
<style>
body{margin:0;background:transparent;overflow:hidden;color:#fff;font:13px 'Microsoft YaHei UI',sans-serif}
section{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 26px;user-select:none;-webkit-app-region:drag}
/* 与 rhizome 桌面歌词相同的 10 × 2 px 取景框，沿整个窗口内沿绘制。 */
section::after{
  content:'';position:absolute;inset:0;z-index:4;pointer-events:none;
  --corner:linear-gradient(var(--signal,#b8ff3d) 0 0);
  background:
    var(--corner) left top, var(--corner) left top,
    var(--corner) right top, var(--corner) right top,
    var(--corner) left bottom, var(--corner) left bottom,
    var(--corner) right bottom, var(--corner) right bottom;
  background-size:10px 2px,2px 10px;
  background-repeat:no-repeat;
}
.locked{grid-template-columns:minmax(0,1fr);-webkit-app-region:no-drag}
[data-family="endfield"]{--cue-shape:polygon(0 0,100% 0,100% calc(100% - 5px),calc(100% - 5px) 100%,0 100%)}
[data-family="p3r"]{--cue-shape:polygon(0 0,calc(100% - 7px) 0,100% 7px,100% 100%,0 100%)}
header{position:absolute;inset:0 26px auto auto;height:40px;display:flex;background:#191e2a;-webkit-app-region:no-drag;z-index:3}
button{font:inherit;border:0;color:inherit;cursor:pointer;background:transparent;padding:0 9px;-webkit-app-region:no-drag}
button:hover{background:#394360}
.handle{background:rgba(18,22,32,var(--panel-alpha));font-size:20px;padding:0}
.handle:hover{background:#394360}
</style>
