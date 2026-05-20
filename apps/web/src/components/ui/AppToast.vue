<script setup lang="ts">
import { useToast } from '@/composables/useToast'

const { toasts } = useToast()

function icon(variant: string) {
  if (variant === 'success') return 'check_circle'
  if (variant === 'join') return 'person_add'
  return 'info'
}

function classes(variant: string) {
  if (variant === 'success')
    return 'bg-secondary-container text-on-secondary-container border-secondary/20'
  if (variant === 'join')
    return 'bg-primary-container text-on-primary-container border-primary-container/30'
  return 'bg-surface-container-high text-on-surface border-outline-variant'
}
</script>

<template>
  <div
    class="fixed top-0 left-0 w-full z-[60] flex flex-col items-center gap-2 px-4 pointer-events-none safe-pt"
    style="padding-top: calc(env(safe-area-inset-top) + 72px)"
  >
    <div
      v-for="t in toasts"
      :key="t.id"
      :class="[
        'toast-enter flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg border text-sm font-medium max-w-sm',
        classes(t.variant),
      ]"
    >
      <span
        class="material-symbols-outlined text-[18px]"
        :class="{ 'material-symbols-filled': t.variant !== 'info' }"
      >{{ icon(t.variant) }}</span>
      <span>{{ t.message }}</span>
    </div>
  </div>
</template>
