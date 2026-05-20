import type { PeerInfo } from '@/signal/types'
import type { SignalClient } from '@/signal/SignalClient'
import { decodeMessage, encodeMessage, type LocMessage } from './protocol'
import { ICE_SERVERS } from './ice'

export interface Position {
  lat: number
  lng: number
  ts: number
  acc?: number
}

export interface RtcMeshHandlers {
  onPosition: (userId: string, pos: Position) => void
  onChannelOpen: (peerId: string) => void
  onChannelClose: (peerId: string) => void
  onFirstRemoteLocation?: () => void
}

interface PeerEntry {
  pc: RTCPeerConnection
  dc: RTCDataChannel | null
  reconnectTimer: ReturnType<typeof setTimeout> | null
  reconnectAttempt: number
}

const ICE_RECONNECT_BASE_MS = 800
const ICE_RECONNECT_MAX_MS = 12_000

export class RtcMesh {
  private peers = new Map<string, PeerEntry>()
  private remotePeerIds = new Set<string>()
  private lastPositions = new Map<string, Position>()
  private pendingIce = new Map<string, RTCIceCandidateInit[]>()
  private firstRemoteFired = false
  private closed = false

  constructor(
    private readonly roomId: string,
    private readonly userId: string,
    private readonly signal: SignalClient,
    private readonly handlers: RtcMeshHandlers,
  ) {
    this.bindSignal()
  }

  private bindSignal() {
    this.signal.onRtcOffer = async msg => {
      if (msg.to !== this.userId) return
      await this.handleOffer(msg.from, msg.sdp)
    }
    this.signal.onRtcAnswer = async msg => {
      if (msg.to !== this.userId) return
      await this.handleAnswer(msg.from, msg.sdp)
    }
    this.signal.onRtcIce = async msg => {
      if (msg.to !== this.userId) return
      await this.handleIce(msg.from, msg.candidate)
    }
    this.signal.onSnapshotRequest = msg => {
      if (msg.forUserId === this.userId) return
      this.sendSnapshotTo(msg.forUserId)
    }
  }

  /** 新人入房：向最早 userId 的 peer 请求 P2P 快照（信令不传坐标） */
  requestSnapshotsFromPeers(remotePeers: PeerInfo[]) {
    if (remotePeers.length === 0) return
    const source = [...remotePeers].sort((a, b) =>
      a.userId.localeCompare(b.userId),
    )[0]
    this.signal.sendSnapshotRequest(this.userId, source.userId)
  }

  static pickSnapshotSource(peers: PeerInfo[]): string | null {
    if (peers.length === 0) return null
    return [...peers].sort((a, b) => a.userId.localeCompare(b.userId))[0]
      .userId
  }

  syncPeers(remotePeers: PeerInfo[]) {
    const remoteIds = new Set(remotePeers.map(p => p.userId))
    this.remotePeerIds = remoteIds
    this.pruneLastPositions()

    for (const id of [...this.peers.keys()]) {
      if (!remoteIds.has(id)) this.removePeer(id)
    }

    for (const peer of remotePeers) {
      if (peer.userId === this.userId) continue
      if (this.peers.has(peer.userId)) continue
      void this.connectPeer(peer.userId)
    }
  }

  /** 仅保留本端 + 当前在线 peer，避免快照带出历史 UUID */
  private pruneLastPositions() {
    for (const uid of [...this.lastPositions.keys()]) {
      if (uid !== this.userId && !this.remotePeerIds.has(uid)) {
        this.lastPositions.delete(uid)
      }
    }
  }

  private isAllowedRemote(uid: string): boolean {
    return uid !== this.userId && this.remotePeerIds.has(uid)
  }

  private shouldOffer(peerId: string): boolean {
    return this.userId.localeCompare(peerId) < 0
  }

  private async connectPeer(peerId: string) {
    const pc = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
      iceTransportPolicy: 'all',
      bundlePolicy: 'max-bundle',
    })
    const entry: PeerEntry = {
      pc,
      dc: null,
      reconnectTimer: null,
      reconnectAttempt: 0,
    }
    this.peers.set(peerId, entry)
    this.wirePeerConnection(peerId, entry)

    if (this.shouldOffer(peerId)) {
      const dc = pc.createDataChannel('loc', {
        ordered: false,
        maxRetransmits: 0,
      })
      this.attachChannel(peerId, dc)
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      this.signal.sendOffer(this.roomId, this.userId, peerId, offer)
    }
  }

  private wirePeerConnection(peerId: string, entry: PeerEntry) {
    const { pc } = entry

    pc.onicecandidate = ev => {
      if (ev.candidate) {
        this.signal.sendIce(this.roomId, this.userId, peerId, ev.candidate.toJSON())
      }
    }

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState
      if (state === 'connected' && entry.reconnectAttempt > 0) {
        entry.reconnectAttempt = 0
      }
      if (state === 'failed' || state === 'disconnected') {
        this.scheduleIceReconnect(peerId)
      }
      if (state === 'failed' || state === 'closed') {
        if (!this.remotePeerIds.has(peerId)) {
          this.removePeer(peerId)
        }
      }
    }

    pc.ondatachannel = ev => {
      this.attachChannel(peerId, ev.channel)
    }
  }

  private scheduleIceReconnect(peerId: string) {
    if (this.closed || !this.remotePeerIds.has(peerId)) return
    const entry = this.peers.get(peerId)
    if (!entry || entry.reconnectTimer) return

    const delay = Math.min(
      ICE_RECONNECT_MAX_MS,
      ICE_RECONNECT_BASE_MS * 2 ** entry.reconnectAttempt,
    )
    entry.reconnectAttempt += 1
    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = null
      if (!this.remotePeerIds.has(peerId)) return
      this.reconnectPeer(peerId)
    }, delay)
  }

  private reconnectPeer(peerId: string) {
    const entry = this.peers.get(peerId)
    if (!entry) return
    if (entry.reconnectTimer) {
      clearTimeout(entry.reconnectTimer)
      entry.reconnectTimer = null
    }
    entry.dc?.close()
    entry.pc.close()
    this.peers.delete(peerId)
    if (this.remotePeerIds.has(peerId)) {
      void this.connectPeer(peerId)
    }
  }

  private attachChannel(peerId: string, dc: RTCDataChannel) {
    const entry = this.peers.get(peerId)
    if (!entry) return
    entry.dc = dc

    dc.onopen = () => {
      this.handlers.onChannelOpen(peerId)
      this.sendSnapshotTo(peerId)
    }

    dc.onclose = () => {
      this.handlers.onChannelClose(peerId)
    }

    dc.onmessage = ev => {
      const msg = decodeMessage(String(ev.data))
      if (!msg) return
      if (msg.t === 'loc') {
        this.ingestLocation(msg.uid, {
          lat: msg.lat,
          lng: msg.lng,
          ts: msg.ts,
          acc: msg.acc,
        })
      } else if (msg.t === 'snapshot-bundle') {
        for (const [uid, p] of Object.entries(msg.positions)) {
          if (!this.isAllowedRemote(uid)) continue
          this.ingestLocation(uid, p)
        }
      }
    }
  }

  private ingestLocation(uid: string, pos: Position) {
    if (!this.isAllowedRemote(uid)) return
    this.lastPositions.set(uid, pos)
    this.handlers.onPosition(uid, pos)
    if (!this.firstRemoteFired) {
      this.firstRemoteFired = true
      this.handlers.onFirstRemoteLocation?.()
    }
  }

  sendSnapshotTo(peerId: string) {
    const entry = this.peers.get(peerId)
    if (!entry?.dc || entry.dc.readyState !== 'open') return

    const positions: Record<string, { lat: number; lng: number; ts: number }> = {}
    const mine = this.lastPositions.get(this.userId)
    if (mine) {
      positions[this.userId] = { lat: mine.lat, lng: mine.lng, ts: mine.ts }
    }
    for (const uid of this.remotePeerIds) {
      const p = this.lastPositions.get(uid)
      if (p) positions[uid] = { lat: p.lat, lng: p.lng, ts: p.ts }
    }

    if (Object.keys(positions).length === 0) return

    entry.dc.send(
      encodeMessage({
        t: 'snapshot-bundle',
        positions,
      }),
    )
  }

  broadcastLocation(msg: LocMessage) {
    this.lastPositions.set(this.userId, {
      lat: msg.lat,
      lng: msg.lng,
      ts: msg.ts,
      acc: msg.acc,
    })

    const payload = encodeMessage(msg)
    for (const [, entry] of this.peers) {
      if (entry.dc?.readyState === 'open') {
        entry.dc.send(payload)
      }
    }
  }

  getOpenChannelCount(): number {
    let n = 0
    for (const [, e] of this.peers) {
      if (e.dc?.readyState === 'open') n++
    }
    return n
  }

  private async handleOffer(from: string, sdp: RTCSessionDescriptionInit) {
    let entry = this.peers.get(from)
    if (!entry) {
      const pc = new RTCPeerConnection({
      iceServers: ICE_SERVERS,
      iceTransportPolicy: 'all',
      bundlePolicy: 'max-bundle',
    })
      entry = {
        pc,
        dc: null,
        reconnectTimer: null,
        reconnectAttempt: 0,
      }
      this.peers.set(from, entry)
      this.wirePeerConnection(from, entry)
    }

    await entry.pc.setRemoteDescription(sdp)
    await this.flushPendingIce(from)
    const answer = await entry.pc.createAnswer()
    await entry.pc.setLocalDescription(answer)
    this.signal.sendAnswer(this.roomId, this.userId, from, answer)
  }

  private async handleAnswer(from: string, sdp: RTCSessionDescriptionInit) {
    const entry = this.peers.get(from)
    if (!entry) return
    await entry.pc.setRemoteDescription(sdp)
    await this.flushPendingIce(from)
  }

  private async handleIce(from: string, candidate: RTCIceCandidateInit) {
    await this.addIceCandidateSafe(from, candidate)
  }

  private async addIceCandidateSafe(peerId: string, candidate: RTCIceCandidateInit) {
    const entry = this.peers.get(peerId)
    if (!entry) return
    if (!entry.pc.remoteDescription) {
      const q = this.pendingIce.get(peerId) ?? []
      q.push(candidate)
      this.pendingIce.set(peerId, q)
      return
    }
    try {
      await entry.pc.addIceCandidate(candidate)
    } catch {
      /* 忽略过期/重复候选 */
    }
  }

  private async flushPendingIce(peerId: string) {
    const entry = this.peers.get(peerId)
    const queue = this.pendingIce.get(peerId)
    if (!entry?.pc.remoteDescription || !queue?.length) return
    this.pendingIce.delete(peerId)
    for (const c of queue) {
      try {
        await entry.pc.addIceCandidate(c)
      } catch {
        /* 忽略 */
      }
    }
  }

  private removePeer(peerId: string, notify = true) {
    const entry = this.peers.get(peerId)
    if (!entry) return
    if (entry.reconnectTimer) {
      clearTimeout(entry.reconnectTimer)
      entry.reconnectTimer = null
    }
    entry.dc?.close()
    entry.pc.close()
    this.peers.delete(peerId)
    this.pendingIce.delete(peerId)
    this.lastPositions.delete(peerId)
    if (notify) this.handlers.onChannelClose(peerId)
  }

  resetForReconnect() {
    for (const id of [...this.peers.keys()]) {
      this.removePeer(id)
    }
    this.pruneLastPositions()
    this.firstRemoteFired = false
  }

  close() {
    this.closed = true
    for (const id of [...this.peers.keys()]) {
      this.removePeer(id)
    }
    this.lastPositions.clear()
    this.remotePeerIds.clear()
  }
}
