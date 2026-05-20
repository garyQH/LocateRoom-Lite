<script setup lang="ts">
defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  allow: []
  cancel: []
}>()
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="fixed inset-0 z-[70] flex items-end justify-center bg-black/50"
    >
      <div
        class="w-full max-w-md bg-surface-container-low rounded-t-[24px] border-t border-outline-variant shadow-2xl safe-pb animate-[slideUp_0.3s_ease-out]"
        role="dialog"
        aria-labelledby="perm-title"
      >
        <div class="flex justify-center pt-3 pb-2">
          <div class="w-10 h-1 bg-outline-variant rounded-full" />
        </div>
        <div class="px-4 pb-8 flex flex-col items-center text-center">
          <div
            class="w-16 h-16 bg-primary-container/10 text-primary rounded-full flex items-center justify-center mb-5"
          >
            <span class="material-symbols-outlined text-[32px] material-symbols-filled"
              >location_on</span
            >
          </div>
          <h2 id="perm-title" class="text-xl font-semibold text-on-surface mb-2">
            需要位置权限
          </h2>
          <p class="text-base text-on-surface-variant mb-8 px-2 leading-relaxed">
            加入房间后，好友才能在地图上看到你的实时位置。坐标经
            <span class="text-primary font-semibold">WebRTC P2P</span>
            传输，不经服务器转发。
          </p>
          <div class="w-full flex flex-col gap-3">
            <button
              type="button"
              class="w-full h-14 bg-primary-container text-on-primary-container font-semibold rounded-full active:scale-[0.98] transition-transform"
              @click="emit('allow')"
            >
              允许并加入
            </button>
            <button
              type="button"
              class="w-full h-14 text-on-surface-variant font-semibold rounded-full active:bg-surface-variant/20 transition-colors"
              @click="emit('cancel')"
            >
              取消
            </button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
@keyframes slideUp {
  from {
    transform: translateY(100%);
  }
  to {
    transform: translateY(0);
  }
}
</style>
