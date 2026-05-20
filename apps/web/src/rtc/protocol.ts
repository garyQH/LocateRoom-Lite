/** DataChannel 载荷（业务位置流，不经 WebSocket） */

export interface LocMessage {
  t: 'loc'
  uid: string
  lat: number
  lng: number
  ts: number
  acc?: number
}

export interface SnapshotBundleMessage {
  t: 'snapshot-bundle'
  positions: Record<string, { lat: number; lng: number; ts: number }>
}

export type DataChannelMessage = LocMessage | SnapshotBundleMessage

export function encodeMessage(msg: DataChannelMessage): string {
  return JSON.stringify(msg)
}

export function decodeMessage(raw: string): DataChannelMessage | null {
  try {
    const data = JSON.parse(raw) as DataChannelMessage
    if (data.t === 'loc' || data.t === 'snapshot-bundle') return data
    return null
  } catch {
    return null
  }
}
