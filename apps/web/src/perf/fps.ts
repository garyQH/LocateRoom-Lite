import { ref, onUnmounted } from 'vue'

export function useFpsMonitor(enabled = true) {
  const fps = ref(0)
  let rafId = 0
  let frames = 0
  let last = performance.now()

  function tick(now: number) {
    frames += 1
    if (now - last >= 1000) {
      fps.value = Math.round((frames * 1000) / (now - last))
      frames = 0
      last = now
    }
    rafId = requestAnimationFrame(tick)
  }

  if (enabled) {
    rafId = requestAnimationFrame(tick)
  }

  onUnmounted(() => {
    if (rafId) cancelAnimationFrame(rafId)
  })

  return { fps }
}
