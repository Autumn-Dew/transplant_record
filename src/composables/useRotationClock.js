import { ref, watch } from 'vue'
import { positionAt } from '../domain/rotation.js'

// 两个渲染进程只在操作时同步锚点，各自计算帧时间。拖动、切页和最小化均不累积计时误差。
export const clockNow = () => performance.timeOrigin + performance.now()

export function useRotationClock(getClock, getDuration, enabled = () => true) {
  const time = ref(0)
  watch([getClock, getDuration, enabled], ([clock, duration, visible], _, onCleanup) => {
    let frame
    function update() {
      time.value = positionAt(clock, duration, clockNow())
      if (visible && clock.playing && clock.input!=='step' && time.value < duration) frame = requestAnimationFrame(update)
    }
    update()
    onCleanup(() => cancelAnimationFrame(frame))
  }, { immediate: true })
  return time
}
