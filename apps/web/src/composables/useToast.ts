import { ref } from 'vue'

export type ToastVariant = 'info' | 'success' | 'join'

export interface ToastItem {
  id: string
  message: string
  variant: ToastVariant
}

const toasts = ref<ToastItem[]>([])

export function useToast() {
  function push(message: string, variant: ToastVariant = 'info', durationMs = 4000) {
    const id = crypto.randomUUID()
    toasts.value.push({ id, message, variant })
    setTimeout(() => {
      toasts.value = toasts.value.filter(t => t.id !== id)
    }, durationMs)
  }

  return { toasts, push }
}
