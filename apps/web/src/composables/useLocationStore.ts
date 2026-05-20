import { shallowRef, triggerRef } from 'vue'
import type { Position } from '@/rtc/RtcMesh'

const positions = shallowRef<Record<string, Position>>({})
const peerNames = shallowRef<Record<string, string>>({})

export function useLocationStore() {
  function setPosition(userId: string, pos: Position) {
    positions.value = { ...positions.value, [userId]: pos }
  }

  function removePosition(userId: string) {
    const next = { ...positions.value }
    delete next[userId]
    positions.value = next
  }

  function setPeerName(userId: string, name: string) {
    peerNames.value = { ...peerNames.value, [userId]: name }
  }

  function removePeerName(userId: string) {
    const next = { ...peerNames.value }
    delete next[userId]
    peerNames.value = next
  }

  function clear() {
    positions.value = {}
    peerNames.value = {}
  }

  /** 移除不在线的幽灵坐标（快照/重连可能带入历史 userId） */
  function pruneExcept(allowedIds: Iterable<string>) {
    const allowed = new Set(allowedIds)
    let posChanged = false
    let nameChanged = false
    const nextPos = { ...positions.value }
    for (const uid of Object.keys(nextPos)) {
      if (!allowed.has(uid)) {
        delete nextPos[uid]
        posChanged = true
      }
    }
    const nextNames = { ...peerNames.value }
    for (const uid of Object.keys(nextNames)) {
      if (!allowed.has(uid)) {
        delete nextNames[uid]
        nameChanged = true
      }
    }
    if (posChanged) positions.value = nextPos
    if (nameChanged) peerNames.value = nextNames
  }

  return {
    positions,
    peerNames,
    setPosition,
    removePosition,
    setPeerName,
    removePeerName,
    clear,
    pruneExcept,
    trigger: () => triggerRef(positions),
  }
}
