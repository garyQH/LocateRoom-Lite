<script setup lang="ts">
import { computed, ref } from 'vue'
import AppToast from '@/components/ui/AppToast.vue'
import PermissionSheet from '@/components/ui/PermissionSheet.vue'
import RoomPanel from '@/room/RoomPanel.vue'

import { resolveSignalUrl } from '@/config/signalUrl'

const signalUrl = resolveSignalUrl()

const roomId = ref('')
const displayName = ref('')
const joined = ref(false)
const showPermission = ref(false)
const pendingAction = ref<'create' | 'join' | null>(null)

const shareUrl = computed(() => {
  if (!roomId.value) return ''
  const url = new URL(window.location.href)
  url.searchParams.set('room', roomId.value)
  return url.toString()
})

function requestJoin(action: 'create' | 'join') {
  if (action === 'join' && !roomId.value.trim()) return
  pendingAction.value = action
  showPermission.value = true
}

function createRoom() {
  roomId.value = crypto.randomUUID().slice(0, 8)
  requestJoin('create')
}

function tryJoin() {
  requestJoin('join')
}

async function onPermissionAllow() {
  showPermission.value = false
  if (pendingAction.value === 'create' && !roomId.value) {
    roomId.value = crypto.randomUUID().slice(0, 8)
  }
  joined.value = true
  pendingAction.value = null
}

function onPermissionCancel() {
  showPermission.value = false
  pendingAction.value = null
}

function joinFromUrl() {
  const id = new URLSearchParams(window.location.search).get('room')
  if (id) {
    roomId.value = id
    requestJoin('join')
  }
}

joinFromUrl()
</script>

<template>
  <div class="h-full flex flex-col bg-background text-on-background overflow-hidden">
    <AppToast />

    <!-- 落地页 -->
    <template v-if="!joined">
      <div class="fixed inset-0 z-0 pointer-events-none opacity-[0.06] map-gradient" />
      <div
        class="fixed inset-0 z-0 pointer-events-none opacity-20"
        style="
          background-image: radial-gradient(
            circle at 50% 100%,
            rgba(29, 155, 240, 0.12) 0%,
            transparent 70%
          );
        "
      />

      <header
        class="relative z-10 flex justify-between items-center w-full px-4 h-14 border-b border-outline-variant glass-panel bg-background/80"
      >
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-primary text-[28px]"
            >room_service</span
          >
          <h1 class="text-lg font-semibold">LocateRoom Lite</h1>
        </div>
      </header>

      <main class="relative z-10 flex-1 flex items-center justify-center px-4">
        <div
          class="w-full max-w-[400px] bg-surface-container border border-outline-variant rounded-xl p-8 shadow-2xl"
        >
          <div class="flex justify-center mb-8">
            <div
              class="w-16 h-16 bg-primary-container/20 rounded-full flex items-center justify-center"
            >
              <span
                class="material-symbols-outlined text-primary text-4xl material-symbols-filled"
                >location_on</span
              >
            </div>
          </div>

          <div class="space-y-6">
            <div class="space-y-2">
              <label class="block text-xs font-bold tracking-wider text-on-surface-variant px-1">
                您的昵称（可选）
              </label>
              <div class="relative">
                <input
                  v-model="displayName"
                  type="text"
                  maxlength="24"
                  placeholder="输入显示的名称…"
                  class="w-full h-12 bg-surface-container-low border border-outline-variant rounded-lg px-4 pr-10 text-on-surface focus:ring-2 focus:ring-primary-container focus:border-transparent outline-none"
                />
                <span
                  class="material-symbols-outlined absolute right-3 top-3 text-outline/50 text-xl"
                  >person</span
                >
              </div>
            </div>

            <button
              type="button"
              class="w-full h-12 bg-primary-container hover:brightness-110 active:scale-[0.98] text-on-primary-container font-semibold rounded-full shadow-lg shadow-primary-container/20 transition-all flex items-center justify-center gap-2"
              @click="createRoom"
            >
              <span class="material-symbols-outlined text-xl">add_circle</span>
              创建房间
            </button>

            <div class="flex items-center gap-4 px-2">
              <div class="h-px flex-grow bg-outline-variant" />
              <span class="text-xs text-outline font-medium">或</span>
              <div class="h-px flex-grow bg-outline-variant" />
            </div>

            <div class="space-y-4">
              <div class="relative">
                <input
                  v-model="roomId"
                  type="text"
                  placeholder="输入房间 ID"
                  class="w-full h-12 bg-surface-container-low border border-outline-variant rounded-lg px-4 pr-10 text-on-surface focus:ring-2 focus:ring-primary-container outline-none"
                />
                <span
                  class="material-symbols-outlined absolute right-3 top-3 text-outline/50 text-xl"
                  >pin</span
                >
              </div>
              <button
                type="button"
                class="w-full h-12 border border-outline-variant hover:bg-surface-variant/30 active:scale-[0.98] text-primary font-semibold rounded-full transition-all flex items-center justify-center gap-2 disabled:opacity-40"
                :disabled="!roomId.trim()"
                @click="tryJoin"
              >
                <span class="material-symbols-outlined text-xl">login</span>
                加入房间
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer class="relative z-10 px-6 py-6 flex flex-col items-center gap-2 safe-pb">
        <div
          class="flex items-center gap-2 bg-surface-container-high/50 border border-outline-variant/30 px-4 py-1.5 rounded-full"
        >
          <span class="material-symbols-outlined text-secondary text-sm material-symbols-filled"
            >verified_user</span
          >
          <span class="text-xs font-bold tracking-wider text-on-surface-variant">
            位置 P2P 传输，信令不传坐标
          </span>
        </div>
        <p class="text-sm text-outline/50">LocateRoom Lite · 实时位置共享</p>
      </footer>
    </template>

    <RoomPanel
      v-else
      :room-id="roomId"
      :display-name="displayName.trim() || '访客'"
      :signal-url="signalUrl"
      :share-url="shareUrl"
      @leave="joined = false"
    />

    <PermissionSheet
      :open="showPermission"
      @allow="onPermissionAllow"
      @cancel="onPermissionCancel"
    />
  </div>
</template>
