import { WebSocketServer, type WebSocket } from 'ws'
import type { JoinMessage, PeerInfo, SignalMessage } from './types.js'

const PORT = Number(process.env.SIGNAL_PORT ?? 8787)
const HEARTBEAT_MS = 15_000
const MAX_MISSED_PONGS = 3

interface ClientState {
  ws: WebSocket
  roomId: string
  userId: string
  displayName?: string
  missedPongs: number
}

const rooms = new Map<string, Map<string, ClientState>>()

function getRoom(roomId: string): Map<string, ClientState> {
  let room = rooms.get(roomId)
  if (!room) {
    room = new Map()
    rooms.set(roomId, room)
  }
  return room
}

function peerList(roomId: string): PeerInfo[] {
  const room = rooms.get(roomId)
  if (!room) return []
  return [...room.values()].map(c => ({
    userId: c.userId,
    displayName: c.displayName,
  }))
}

function broadcast(roomId: string, msg: SignalMessage, exceptUserId?: string) {
  const room = rooms.get(roomId)
  if (!room) return
  const payload = JSON.stringify(msg)
  for (const [uid, client] of room) {
    if (uid !== exceptUserId && client.ws.readyState === client.ws.OPEN) {
      client.ws.send(payload)
    }
  }
}

function send(ws: WebSocket, msg: SignalMessage) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(msg))
  }
}

function handleJoin(ws: WebSocket, msg: JoinMessage) {
  const room = getRoom(msg.roomId)
  if (room.has(msg.userId)) {
    const existing = room.get(msg.userId)!
    existing.ws.close()
    room.delete(msg.userId)
  }

  const state: ClientState = {
    ws,
    roomId: msg.roomId,
    userId: msg.userId,
    displayName: msg.displayName,
    missedPongs: 0,
  }
  room.set(msg.userId, state)

  const list = peerList(msg.roomId)
  send(ws, { type: 'peer-list', roomId: msg.roomId, peers: list })
  broadcast(
    msg.roomId,
    { type: 'peer-list', roomId: msg.roomId, peers: list },
    msg.userId,
  )
}

function handleLeave(roomId: string, userId: string) {
  const room = rooms.get(roomId)
  if (!room) return
  room.delete(userId)
  if (room.size === 0) {
    rooms.delete(roomId)
    return
  }
  const list = peerList(roomId)
  broadcast(roomId, { type: 'peer-list', roomId, peers: list })
}

function routePeerMessage(roomId: string, to: string, msg: SignalMessage) {
  const room = rooms.get(roomId)
  const target = room?.get(to)
  if (!target || target.ws.readyState !== target.ws.OPEN) return
  target.ws.send(JSON.stringify(msg))
}

const wss = new WebSocketServer({ port: PORT })

wss.on('connection', ws => {
  let client: ClientState | null = null

  ws.on('message', raw => {
    let msg: SignalMessage
    try {
      msg = JSON.parse(raw.toString()) as SignalMessage
    } catch {
      send(ws, { type: 'error', code: 'INVALID_JSON', message: 'Invalid message' })
      return
    }

    switch (msg.type) {
      case 'join':
        handleJoin(ws, msg)
        client = rooms.get(msg.roomId)?.get(msg.userId) ?? null
        break
      case 'leave':
        if (client) handleLeave(client.roomId, client.userId)
        break
      case 'offer':
      case 'answer':
      case 'ice-candidate':
        routePeerMessage(msg.roomId, msg.to, msg)
        break
      case 'snapshot-request': {
        const targetId = msg.assignToUserId ?? msg.forUserId
        routePeerMessage(msg.roomId, targetId, msg)
        break
      }
      case 'pong':
        if (client) client.missedPongs = 0
        break
      default:
        break
    }
  })

  ws.on('close', () => {
    if (client) handleLeave(client.roomId, client.userId)
  })
})

const heartbeat = setInterval(() => {
  for (const room of rooms.values()) {
    for (const client of room.values()) {
      if (client.ws.readyState !== client.ws.OPEN) continue
      client.missedPongs += 1
      if (client.missedPongs >= MAX_MISSED_PONGS) {
        client.ws.terminate()
        handleLeave(client.roomId, client.userId)
        continue
      }
      send(client.ws, { type: 'ping', ts: Date.now() })
    }
  }
}, HEARTBEAT_MS)

wss.on('close', () => clearInterval(heartbeat))

console.log(`[signal] WebSocket server listening on ws://localhost:${PORT}`)
