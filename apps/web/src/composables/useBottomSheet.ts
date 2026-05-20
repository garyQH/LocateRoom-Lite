import { computed, onMounted, onUnmounted, ref, type Ref } from 'vue'

export type SheetSnap = 'collapsed' | 'half' | 'expanded'

const PEEK_PX = 92
const HALF_VH = 0.38
const EXPANDED_VH = 0.7

export function useBottomSheet(sheetRef: Ref<HTMLElement | null>) {
  const snap = ref<SheetSnap>('collapsed')
  const translateY = ref(0)
  const fullHeight = ref(320)
  const dragging = ref(false)

  function snapVisibleHeight(s: SheetSnap): number {
    const max = fullHeight.value
    if (s === 'collapsed') return Math.min(PEEK_PX, max)
    if (s === 'expanded') {
      return Math.min(max, Math.round(window.innerHeight * EXPANDED_VH))
    }
    return Math.min(max, Math.round(window.innerHeight * HALF_VH))
  }

  function applySnap(s: SheetSnap, animate = true) {
    snap.value = s
    translateY.value = Math.max(0, fullHeight.value - snapVisibleHeight(s))
    if (!animate) return
  }

  function measure() {
    const el = sheetRef.value
    if (!el) return
    fullHeight.value = el.offsetHeight
    applySnap(snap.value, false)
  }

  let dragStartY = 0
  let dragStartTranslate = 0
  let dragMoved = false

  function onPointerDown(e: PointerEvent) {
    dragging.value = true
    dragMoved = false
    dragStartY = e.clientY
    dragStartTranslate = translateY.value
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: PointerEvent) {
    if (!dragging.value) return
    const dy = e.clientY - dragStartY
    if (Math.abs(dy) > 6) dragMoved = true
    const max = Math.max(0, fullHeight.value - PEEK_PX)
    translateY.value = Math.min(max, Math.max(0, dragStartTranslate + dy))
  }

  function onPointerUp() {
    if (!dragging.value) return
    dragging.value = false
    const visible = fullHeight.value - translateY.value
    const order: SheetSnap[] = ['collapsed', 'half', 'expanded']
    let best: SheetSnap = 'collapsed'
    let bestDist = Infinity
    for (const s of order) {
      const d = Math.abs(snapVisibleHeight(s) - visible)
      if (d < bestDist) {
        bestDist = d
        best = s
      }
    }
    applySnap(best)
  }

  function onHandleClick() {
    if (dragMoved) return
    const order: SheetSnap[] = ['collapsed', 'half', 'expanded']
    const idx = order.indexOf(snap.value)
    applySnap(order[(idx + 1) % order.length]!)
  }

  const sheetStyle = computed(() => ({
    transform: `translateY(${translateY.value}px)`,
    transition: dragging.value ? 'none' : 'transform 0.32s cubic-bezier(0.4, 0, 0.2, 1)',
  }))

  const contentScrollable = computed(
    () => snap.value !== 'collapsed' && !dragging.value,
  )

  let ro: ResizeObserver | undefined

  onMounted(() => {
    requestAnimationFrame(measure)
    ro = new ResizeObserver(() => measure())
    if (sheetRef.value) ro.observe(sheetRef.value)
    window.addEventListener('resize', measure)
  })

  onUnmounted(() => {
    ro?.disconnect()
    window.removeEventListener('resize', measure)
  })

  return {
    snap,
    sheetStyle,
    contentScrollable,
    dragging,
    measure,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onHandleClick,
  }
}
