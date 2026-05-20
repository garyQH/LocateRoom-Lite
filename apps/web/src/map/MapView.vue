<script setup lang="ts">
import L from 'leaflet'
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { Position } from '@/rtc/RtcMesh'
import {
  borderColorFor,
  createAvatarIcon,
  pickAvatarUrl,
} from '@/utils/avatars'

import 'leaflet/dist/leaflet.css'

const props = defineProps<{
  selfId: string
  selfName: string
  positions: Record<string, Position>
  peerNames: Record<string, string>
  /** 当前信令在线 peer（不含自己），用于过滤幽灵标记 */
  onlinePeerIds: string[]
}>()

const container = ref<HTMLElement | null>(null)
let map: L.Map | null = null
let selfMarker: L.Marker | null = null
const peerMarkers = new Map<string, L.Marker>()
let rafId = 0
let pending: Record<string, Position> = {}
let centeredOnSelf = false

const DEFAULT_CENTER: L.LatLngExpression = [39.9, 116.41]
const DEFAULT_ZOOM = 14
const SELF_ZOOM = 16

function ensureMap(el: HTMLElement) {
  if (map) return
  map = L.map(el, {
    zoomControl: false,
    attributionControl: true,
  }).setView(DEFAULT_CENTER, DEFAULT_ZOOM)

  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    subdomains: 'abcd',
    maxZoom: 20,
  }).addTo(map)

  L.control.zoom({ position: 'bottomright' }).addTo(map)
}

function makeMarker(
  uid: string,
  latlng: L.LatLngExpression,
  index: number,
): L.Marker {
  const isSelf = uid === props.selfId
  const name = isSelf
    ? props.selfName
    : (props.peerNames[uid] ?? uid.slice(0, 6))
  const icon = createAvatarIcon({
    url: pickAvatarUrl(uid),
    name,
    borderColor: borderColorFor(uid, props.selfId, index),
    isSelf,
  })
  return L.marker(latlng, { icon, zIndexOffset: isSelf ? 1000 : 500 })
}

function centerOnSelfIfNeeded(all: Record<string, Position>) {
  const self = all[props.selfId]
  if (!map || !self || centeredOnSelf) return
  map.setView([self.lat, self.lng], SELF_ZOOM, { animate: true })
  centeredOnSelf = true
}

function paint() {
  if (!map) return

  const all = { ...pending }
  pending = {}

  centerOnSelfIfNeeded(all)

  const allowed = new Set([props.selfId, ...props.onlinePeerIds])

  let index = 0
  for (const [uid, pos] of Object.entries(all)) {
    if (!allowed.has(uid)) continue
    const latlng: L.LatLngExpression = [pos.lat, pos.lng]
    const isSelf = uid === props.selfId
    const idx = index++

    if (isSelf) {
      if (!selfMarker) {
        selfMarker = makeMarker(uid, latlng, idx).addTo(map)
      } else {
        selfMarker.setLatLng(latlng)
      }
    } else {
      let m = peerMarkers.get(uid)
      if (!m) {
        m = makeMarker(uid, latlng, idx).addTo(map)
        peerMarkers.set(uid, m)
      } else {
        m.setLatLng(latlng)
      }
    }
  }

  const active = new Set<string>()
  for (const uid of Object.keys(all)) {
    if (uid !== props.selfId && allowed.has(uid)) active.add(uid)
  }
  for (const [uid, m] of peerMarkers) {
    if (!active.has(uid)) {
      map.removeLayer(m)
      peerMarkers.delete(uid)
    }
  }
}

function schedulePaint(positions: Record<string, Position>) {
  pending = { ...pending, ...positions }
  if (rafId) return
  rafId = requestAnimationFrame(() => {
    rafId = 0
    paint()
  })
}

watch(
  () => props.positions,
  v => schedulePaint(v),
  { deep: true, immediate: true },
)

onMounted(() => {
  if (container.value) {
    ensureMap(container.value)
    schedulePaint(props.positions)
    setTimeout(() => map?.invalidateSize(), 100)
  }
})

onUnmounted(() => {
  if (rafId) cancelAnimationFrame(rafId)
  map?.remove()
  map = null
  selfMarker = null
  peerMarkers.clear()
  centeredOnSelf = false
})
</script>

<template>
  <div ref="container" class="absolute inset-0 z-0" />
</template>
