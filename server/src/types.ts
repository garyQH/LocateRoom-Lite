/** 信令消息类型（控制面，不传位置坐标） */

export type SignalMessage =
  | JoinMessage
  | LeaveMessage
  | PeerListMessage
  | OfferMessage
  | AnswerMessage
  | IceCandidateMessage
  | SnapshotRequestMessage
  | PingMessage
  | PongMessage
  | ErrorMessage

export interface JoinMessage {
  type: 'join'
  roomId: string
  userId: string
  displayName?: string
}

export interface LeaveMessage {
  type: 'leave'
  roomId: string
  userId: string
}

export interface PeerInfo {
  userId: string
  displayName?: string
}

export interface PeerListMessage {
  type: 'peer-list'
  roomId: string
  peers: PeerInfo[]
}

export interface OfferMessage {
  type: 'offer'
  roomId: string
  from: string
  to: string
  sdp: unknown
}

export interface AnswerMessage {
  type: 'answer'
  roomId: string
  from: string
  to: string
  sdp: unknown
}

export interface IceCandidateMessage {
  type: 'ice-candidate'
  roomId: string
  from: string
  to: string
  candidate: unknown
}

export interface SnapshotRequestMessage {
  type: 'snapshot-request'
  roomId: string
  forUserId: string
  /** 信令只指定由谁发快照，不传坐标 */
  assignToUserId?: string
}

export interface PingMessage {
  type: 'ping'
  ts: number
}

export interface PongMessage {
  type: 'pong'
  ts: number
}

export interface ErrorMessage {
  type: 'error'
  code: string
  message: string
}
