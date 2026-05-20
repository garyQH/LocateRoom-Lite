export interface PeerInfo {
  userId: string
  displayName?: string
}

export type SignalMessage =
  | { type: 'join'; roomId: string; userId: string; displayName?: string }
  | { type: 'leave'; roomId: string; userId: string }
  | { type: 'peer-list'; roomId: string; peers: PeerInfo[] }
  | { type: 'offer'; roomId: string; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | { type: 'answer'; roomId: string; from: string; to: string; sdp: RTCSessionDescriptionInit }
  | {
      type: 'ice-candidate'
      roomId: string
      from: string
      to: string
      candidate: RTCIceCandidateInit
    }
  | {
      type: 'snapshot-request'
      roomId: string
      forUserId: string
      assignToUserId?: string
    }
  | { type: 'ping'; ts: number }
  | { type: 'pong'; ts: number }
  | { type: 'error'; code: string; message: string }
