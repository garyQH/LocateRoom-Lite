<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useBottomSheet } from '@/composables/useBottomSheet'
import { useLocationStore } from '@/composables/useLocationStore'
import { useToast } from '@/composables/useToast'
import MapView from '@/map/MapView.vue'
import { useFpsMonitor } from '@/perf/fps'
import { markFirstRemoteLoc, markJoin, resetPerfMarks } from '@/perf/metrics'
import { LocationPublisher } from '@/rtc/LocationPublisher'
import { RtcMesh } from '@/rtc/RtcMesh'
import { SignalClient } from '@/signal/SignalClient'
import type { PeerInfo } from '@/signal/types'
import { borderColorFor, pickAvatarUrl } from '@/utils/avatars'

const props = defineProps<{
  roomId: string
  displayName: string
  signalUrl: string
  shareUrl: string
}>()

const emit = defineEmits<{ leave: [] }>()

const userId = crypto.randomUUID()
const peers = ref<PeerInfo[]>([])
const status = ref<'connecting' | 'connected' | 'error'>('connecting')
const errorMsg = ref('')
const weakNetwork = ref(false)
const copyDone = ref(false)
const canNativeShare = typeof navigator !== 'undefined' && !!navigator.share
const p2pChannels = ref(0)
const rtcLivePeers = ref<Set<string>>(new Set())
const isDev = import.meta.env.DEV
const { fps } = useFpsMonitor(isDev)

const { push: pushToast } = useToast()
const {
  positions,
  peerNames,
  setPosition,
  removePosition,
  setPeerName,
  removePeerName,
  clear: clearLocations,
  pruneExcept,
} = useLocationStore()

let client: SignalClient | null = null
let mesh: RtcMesh | null = null
let publisher: LocationPublisher | null = null
let snapshotRequested = false

function onBeforeUnload() {
  client?.disconnect()
}

const onlineCount = computed(() => peers.value.length + 1)

const statusLabel = computed(() => {
  if (status.value === 'connecting') return '连接中'
  if (status.value === 'connected') return '已连接'
  return '连接失败'
})

const statusColor = computed(() => {
  if (status.value === 'connecting') return 'text-tertiary'
  if (status.value === 'connected') return 'text-secondary'
  return 'text-error'
})

const statusDot = computed(() => statusColor.value)

const isAlone = computed(() => peers.value.length === 0 && status.value === 'connected')

const sheetRef = ref<HTMLElement | null>(null)
const {
  snap: sheetSnap,
  sheetStyle,
  contentScrollable,
  measure: measureSheet,
  onPointerDown: onSheetPointerDown,
  onPointerMove: onSheetPointerMove,
  onPointerUp: onSheetPointerUp,
  onHandleClick: onSheetHandleClick,
} = useBottomSheet(sheetRef)

function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLng = ((b.lng - a.lng) * Math.PI) / 180
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) *
      Math.cos((b.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x))
}

function formatDistance(m: number) {
  if (m < 1000) return `${Math.round(m)}米外`
  return `${(m / 1000).toFixed(1)}公里外`
}

const memberRows = computed(() => {
  const selfPos = positions.value[userId]
  const me = {
    id: userId,
    name: props.displayName,
    initial: props.displayName.slice(0, 1) || '我',
    avatarUrl: pickAvatarUrl(userId),
    borderColor: borderColorFor(userId, userId, 0),
    subtitle: '正在共享位置',
    isMe: true,
    offline: false,
    live: true,
  }
  const others = peers.value.map(p => {
    const live = rtcLivePeers.value.has(p.userId)
    const pos = positions.value[p.userId]
    let subtitle = live ? '位置已同步' : 'P2P 连接中…'
    if (live && selfPos && pos) {
      subtitle = formatDistance(distanceMeters(selfPos, pos))
    } else if (!live) {
      subtitle = 'P2P 连接中…'
    }
    const idx = peers.value.findIndex(x => x.userId === p.userId)
    return {
      id: p.userId,
      name: p.displayName ?? p.userId.slice(0, 8),
      initial: (p.displayName ?? p.userId).slice(0, 1),
      avatarUrl: pickAvatarUrl(p.userId),
      borderColor: borderColorFor(p.userId, userId, idx + 1),
      subtitle,
      isMe: false,
      offline: !live && status.value === 'connected',
      live,
    }
  })
  return [me, ...others]
})

watch(
  () => peers.value.length,
  () => requestAnimationFrame(measureSheet),
)

async function copyLink() {
  if (!props.shareUrl) return
  try {
    await navigator.clipboard.writeText(props.shareUrl)
    copyDone.value = true
    pushToast('链接已复制到剪贴板', 'success')
    setTimeout(() => {
      copyDone.value = false
    }, 2000)
  } catch {
    pushToast('复制失败，请手动分享链接', 'info')
  }
}

async function shareLink() {
  if (!props.shareUrl || !navigator.share) return
  try {
    await navigator.share({
      title: 'LocateRoom Lite',
      text: `加入房间 ${props.roomId}`,
      url: props.shareUrl,
    })
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') return
    await copyLink()
  }
}

function syncPeerNames(list: PeerInfo[]) {
  for (const p of list) {
    setPeerName(p.userId, p.displayName ?? p.userId.slice(0, 8))
  }
}

function pruneStalePresence(list: PeerInfo[]) {
  pruneExcept([userId, ...list.map(p => p.userId)])
}

onMounted(async () => {
  markJoin()
  setPeerName(userId, props.displayName)

  client = new SignalClient(props.signalUrl, {
    onPeerList: list => {
      peers.value = list
      syncPeerNames(list)
      pruneStalePresence(list)
      mesh?.syncPeers(list)
      if (status.value !== 'error') status.value = 'connected'
      weakNetwork.value = false
      p2pChannels.value = mesh?.getOpenChannelCount() ?? 0
      if (!snapshotRequested && list.length > 0) {
        snapshotRequested = true
        mesh?.requestSnapshotsFromPeers(list)
      }
    },
    onDisconnected: () => {
      weakNetwork.value = true
      status.value = 'connecting'
    },
    onReconnected: () => {
      weakNetwork.value = false
      status.value = 'connected'
      mesh?.resetForReconnect()
      pruneStalePresence(peers.value)
      mesh?.syncPeers(peers.value)
      pushToast('信令已重连', 'success')
    },
    onPeerJoined: peer => {
      setPeerName(peer.userId, peer.displayName ?? peer.userId.slice(0, 8))
      pushToast(
        `${peer.displayName ?? peer.userId.slice(0, 8)} 加入了房间`,
        'join',
      )
    },
    onPeerLeft: peer => {
      removePosition(peer.userId)
      removePeerName(peer.userId)
      rtcLivePeers.value.delete(peer.userId)
      rtcLivePeers.value = new Set(rtcLivePeers.value)
      pushToast(
        `${peer.displayName ?? peer.userId.slice(0, 8)} 离开了房间`,
        'info',
      )
    },
    onError: err => {
      status.value = 'error'
      errorMsg.value = err.message
      weakNetwork.value = true
    },
  })

  mesh = new RtcMesh(props.roomId, userId, client, {
    onPosition: (uid, pos) => {
      setPosition(uid, pos)
    },
    onChannelOpen: peerId => {
      rtcLivePeers.value.add(peerId)
      rtcLivePeers.value = new Set(rtcLivePeers.value)
      p2pChannels.value = mesh?.getOpenChannelCount() ?? 0
    },
    onChannelClose: peerId => {
      rtcLivePeers.value.delete(peerId)
      rtcLivePeers.value = new Set(rtcLivePeers.value)
      removePosition(peerId)
      p2pChannels.value = mesh?.getOpenChannelCount() ?? 0
    },
    onFirstRemoteLocation: () => {
      markFirstRemoteLoc()
    },
  })

  publisher = new LocationPublisher(msg => {
    setPosition(userId, { lat: msg.lat, lng: msg.lng, ts: msg.ts, acc: msg.acc })
    mesh?.broadcastLocation(msg)
  })

  window.addEventListener('beforeunload', onBeforeUnload)

  if (import.meta.env.DEV) {
    console.info('[signal] 信令地址', props.signalUrl)
  }

  try {
    await client.connect()
    await client.join(props.roomId, userId, props.displayName)
    publisher.start(userId)
  } catch (e) {
    status.value = 'error'
    errorMsg.value = e instanceof Error ? e.message : '连接失败'
    weakNetwork.value = true
  }
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', onBeforeUnload)
  publisher?.stop()
  mesh?.close()
  client?.disconnect()
  clearLocations()
  resetPerfMarks()
})

function handleLeave() {
  publisher?.stop()
  mesh?.close()
  client?.disconnect()
  clearLocations()
  resetPerfMarks()
  emit('leave')
}
</script>

<template>
  <div class="relative flex-1 min-h-0 w-full overflow-hidden">
    <MapView
      :self-id="userId"
      :self-name="displayName"
      :positions="positions"
      :peer-names="peerNames"
      :online-peer-ids="peers.map(p => p.userId)"
    />

    <div
      v-if="weakNetwork"
      class="fixed top-[calc(env(safe-area-inset-top)+72px)] left-4 right-4 z-40 flex justify-center pointer-events-none"
    >
      <div
        class="bg-tertiary/20 border border-tertiary/40 text-tertiary px-4 py-2 rounded-xl text-sm font-medium glass-panel"
      >
        网络不稳定，正在尝试重连…
      </div>
    </div>

    <header class="fixed top-0 left-0 w-full z-40 safe-pt pointer-events-none">
      <div class="px-4 pt-4 pointer-events-auto">
        <div
          class="flex items-center justify-between bg-surface-container/80 glass-panel border border-outline-variant p-3 rounded-xl shadow-2xl"
        >
          <div class="flex items-center gap-3 min-w-0">
            <span class="material-symbols-outlined text-primary shrink-0"
              >room_service</span
            >
            <div class="min-w-0">
              <h2 class="text-base font-semibold truncate">房间: {{ roomId }}</h2>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[10px]" :class="statusDot">●</span>
                <span class="text-xs font-bold tracking-wide" :class="statusColor">
                  {{ statusLabel }}
                </span>
                <span
                  v-if="peers.length > 0"
                  class="text-[10px] text-on-surface-variant"
                >
                  · P2P {{ p2pChannels }}/{{ peers.length }}
                </span>
                <span
                  v-if="isDev"
                  class="text-[10px] text-on-surface-variant"
                >
                  · {{ fps }}fps
                </span>
              </div>
            </div>
          </div>
          <div
            class="flex items-center gap-2 bg-surface-variant/50 px-3 py-1.5 rounded-full shrink-0"
          >
            <span class="material-symbols-outlined text-sm">group</span>
            <span class="text-sm font-medium tabular-nums">{{ onlineCount }} 人在线</span>
          </div>
        </div>
      </div>
    </header>

    <section class="fixed inset-x-0 bottom-0 z-50 h-0 pointer-events-none">
      <div
        ref="sheetRef"
        class="pointer-events-auto absolute bottom-0 left-0 w-full max-h-[70vh] bg-surface-container border-t border-outline-variant rounded-t-[24px] shadow-[0_-8px_30px_rgb(0,0,0,0.4)] safe-pb flex flex-col will-change-transform"
        :style="sheetStyle"
      >
        <div
          class="flex flex-col items-center py-3 shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
          @pointerdown="onSheetPointerDown"
          @pointermove="onSheetPointerMove"
          @pointerup="onSheetPointerUp"
          @pointercancel="onSheetPointerUp"
          @click="onSheetHandleClick"
        >
          <div class="w-10 h-1.5 bg-outline-variant rounded-full" />
          <p
            v-if="sheetSnap === 'collapsed'"
            class="mt-2 text-xs text-on-surface-variant font-medium"
          >
            上拉查看成员 · {{ onlineCount }} 人
          </p>
        </div>

        <div
          class="px-4 pb-6 flex-1 min-h-0"
          :class="contentScrollable ? 'overflow-y-auto overscroll-contain' : 'overflow-hidden'"
        >
          <div class="flex items-center justify-between mb-4">
            <h3 class="text-lg font-semibold">成员列表</h3>
            <span
              class="text-xs font-bold tracking-widest text-on-surface-variant uppercase"
            >
              {{ onlineCount }} Members
            </span>
          </div>

          <p
            v-if="isAlone"
            class="text-sm text-on-surface-variant bg-surface-container-high/50 border border-outline-variant/50 rounded-xl px-4 py-3 mb-4 text-center"
          >
            邀请朋友加入：点击下方「复制分享链接」（位置经 P2P 传输）
          </p>

          <div class="space-y-1 mb-6">
            <div
              v-for="row in memberRows"
              :key="row.id"
              class="flex items-center justify-between px-4 py-3 rounded-xl hover:bg-surface-variant/10 transition-colors"
              :class="{ 'opacity-60': row.offline }"
            >
              <div class="flex items-center gap-4 min-w-0">
                <div
                  class="w-10 h-10 rounded-full flex items-center justify-center font-bold shrink-0 overflow-hidden border-2"
                  :class="
                    row.isMe
                      ? 'bg-primary-container text-on-primary-container'
                      : 'bg-surface-variant text-on-surface'
                  "
                  :style="{ borderColor: row.borderColor }"
                >
                  <img
                    v-if="row.avatarUrl"
                    :src="row.avatarUrl"
                    alt=""
                    class="w-full h-full object-cover"
                  />
                  <span v-else>{{ row.initial }}</span>
                </div>
                <div class="min-w-0">
                  <p class="text-base truncate">
                    {{ row.name }}
                    <span v-if="row.isMe" class="text-on-surface-variant text-sm"
                      >（你）</span
                    >
                  </p>
                  <p
                    class="text-xs font-medium"
                    :class="
                      row.isMe ? 'text-secondary' : 'text-on-surface-variant'
                    "
                  >
                    {{ row.subtitle }}
                  </p>
                </div>
              </div>
              <span
                v-if="row.isMe"
                class="material-symbols-outlined text-secondary material-symbols-filled"
                >sensors</span
              >
              <span
                v-else-if="row.live"
                class="bg-secondary/10 px-2 py-0.5 rounded text-[10px] text-secondary font-bold"
                >LIVE</span
              >
              <span v-else class="material-symbols-outlined text-on-surface-variant"
                >cloud_off</span
              >
            </div>
          </div>

          <p v-if="errorMsg" class="text-sm text-error mb-3">{{ errorMsg }}</p>

          <div class="grid grid-cols-1 gap-3">
            <button
              v-if="canNativeShare"
              type="button"
              class="w-full bg-secondary-container/30 text-secondary h-14 rounded-xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] border border-secondary/30 transition-transform"
              @click="shareLink"
            >
              <span class="material-symbols-outlined">ios_share</span>
              系统分享
            </button>
            <button
              type="button"
              class="w-full bg-primary-container text-on-primary-container h-14 rounded-xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              @click="copyLink"
            >
              <span class="material-symbols-outlined">content_copy</span>
              {{ copyDone ? '已复制' : '复制分享链接' }}
            </button>
            <button
              type="button"
              class="w-full bg-error-container/20 text-error h-14 rounded-xl font-bold flex items-center justify-center gap-2 active:scale-[0.98] border border-error/20 transition-transform"
              @click="handleLeave"
            >
              <span class="material-symbols-outlined">logout</span>
              退出房间
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
