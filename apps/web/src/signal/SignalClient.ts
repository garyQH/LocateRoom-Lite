import { auditSignalPayload } from './audit'
import type { PeerInfo, SignalMessage } from './types'

export interface SignalClientHandlers {
  onPeerList: (peers: PeerInfo[]) => void
  onPeerJoined?: (peer: PeerInfo) => void
  onPeerLeft?: (peer: PeerInfo) => void
  onError: (err: Error) => void
  onDisconnected?: () => void
  onReconnected?: () => void
}

const RECONNECT_BASE_MS = 1000
const RECONNECT_MAX_MS = 30_000

export class SignalClient {
  private ws: WebSocket | null = null
  roomId = ''
  userId = ''
  private displayName?: string
  private lastPeerIds = new Set<string>()
  private lastPeers = new Map<string, PeerInfo>()
  private intentionalClose = false
  private reconnectAttempt = 0
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null

  onRtcOffer?: (msg: Extract<SignalMessage, { type: 'offer' }>) => void
  onRtcAnswer?: (msg: Extract<SignalMessage, { type: 'answer' }>) => void
  onRtcIce?: (msg: Extract<SignalMessage, { type: 'ice-candidate' }>) => void
  onSnapshotRequest?: (
    msg: Extract<SignalMessage, { type: 'snapshot-request' }>,
  ) => void

  constructor(
    private readonly url: string,
    private readonly handlers: SignalClientHandlers,
  ) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url)
      this.ws.onopen = () => {
        this.reconnectAttempt = 0
        resolve()
      }
      this.ws.onerror = () => reject(new Error('WebSocket 连接失败'))
      this.ws.onmessage = ev => this.handleMessage(ev.data)
      this.ws.onclose = () => {
        this.ws = null
        if (!this.intentionalClose) {
          this.handlers.onDisconnected?.()
          this.scheduleReconnect()
        }
      }
    })
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.intentionalClose || !this.roomId) return
    const delay = Math.min(
      RECONNECT_MAX_MS,
      RECONNECT_BASE_MS * 2 ** this.reconnectAttempt,
    )
    this.reconnectAttempt += 1
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      void this.reconnect()
    }, delay)
  }

  private async reconnect() {
    if (this.intentionalClose || !this.roomId || !this.userId) return
    try {
      await this.connect()
      this.send({
        type: 'join',
        roomId: this.roomId,
        userId: this.userId,
        displayName: this.displayName,
      })
      this.handlers.onReconnected?.()
    } catch {
      this.scheduleReconnect()
    }
  }

  async join(roomId: string, userId: string, displayName?: string) {
    this.roomId = roomId
    this.userId = userId
    this.displayName = displayName
    this.lastPeerIds.clear()
    this.lastPeers.clear()
    this.send({ type: 'join', roomId, userId, displayName })
  }

  sendSnapshotRequest(forUserId: string, assignToUserId: string) {
    if (!this.roomId) return
    this.send({
      type: 'snapshot-request',
      roomId: this.roomId,
      forUserId,
      assignToUserId,
    })
  }

  disconnect() {
    this.intentionalClose = true
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws && this.roomId && this.userId) {
      this.send({ type: 'leave', roomId: this.roomId, userId: this.userId })
    }
    this.ws?.close()
    this.ws = null
    this.lastPeerIds.clear()
    this.lastPeers.clear()
    this.roomId = ''
    this.userId = ''
  }

  sendOffer(
    roomId: string,
    from: string,
    to: string,
    sdp: RTCSessionDescriptionInit,
  ) {
    this.send({ type: 'offer', roomId, from, to, sdp })
  }

  sendAnswer(
    roomId: string,
    from: string,
    to: string,
    sdp: RTCSessionDescriptionInit,
  ) {
    this.send({ type: 'answer', roomId, from, to, sdp })
  }

  sendIce(
    roomId: string,
    from: string,
    to: string,
    candidate: RTCIceCandidateInit,
  ) {
    this.send({ type: 'ice-candidate', roomId, from, to, candidate })
  }

  private send(msg: SignalMessage) {
    if (import.meta.env.DEV) {
      auditSignalPayload(msg)
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg))
    }
  }

  private emitPeerChanges(peers: PeerInfo[]) {
    const others = peers.filter(p => p.userId !== this.userId)
    const nextIds = new Set(others.map(p => p.userId))

    for (const p of others) {
      if (!this.lastPeerIds.has(p.userId)) {
        this.handlers.onPeerJoined?.(p)
      }
      this.lastPeers.set(p.userId, p)
    }
    for (const id of this.lastPeerIds) {
      if (!nextIds.has(id)) {
        const left = this.lastPeers.get(id) ?? {
          userId: id,
          displayName: id.slice(0, 8),
        }
        this.handlers.onPeerLeft?.(left)
        this.lastPeers.delete(id)
      }
    }

    this.lastPeerIds = nextIds
    this.handlers.onPeerList(others)
  }

  private handleMessage(raw: unknown) {
    let msg: SignalMessage
    try {
      msg = JSON.parse(String(raw)) as SignalMessage
    } catch {
      this.handlers.onError(new Error('无效信令消息'))
      return
    }

    if (import.meta.env.DEV) {
      auditSignalPayload(msg)
    }

    switch (msg.type) {
      case 'peer-list':
        this.emitPeerChanges(msg.peers)
        break
      case 'offer':
        this.onRtcOffer?.(msg)
        break
      case 'answer':
        this.onRtcAnswer?.(msg)
        break
      case 'ice-candidate':
        this.onRtcIce?.(msg)
        break
      case 'snapshot-request':
        if (msg.assignToUserId === this.userId || !msg.assignToUserId) {
          this.onSnapshotRequest?.(msg)
        }
        break
      case 'ping':
        this.send({ type: 'pong', ts: msg.ts })
        break
      case 'error':
        this.handlers.onError(new Error(msg.message))
        break
      default:
        break
    }
  }
}
