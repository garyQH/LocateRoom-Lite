/** STUN/TURN：国内蜂窝网常无法访问 Google STUN，需多源 + 可选 TURN */
function buildIceServers(): RTCIceServer[] {
  const raw = import.meta.env.VITE_ICE_SERVERS?.trim()
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as RTCIceServer[]
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    } catch {
      console.warn('[ice] VITE_ICE_SERVERS 不是合法 JSON，使用默认列表')
    }
  }

  const servers: RTCIceServer[] = [
    { urls: 'stun:stun.qq.com:3478' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ]

  const turnUrl = import.meta.env.VITE_TURN_URL?.trim()
  if (turnUrl) {
    const urls = turnUrl.includes(',')
      ? turnUrl.split(',').map(s => s.trim()).filter(Boolean)
      : turnUrl
    servers.push({
      urls,
      username: import.meta.env.VITE_TURN_USERNAME?.trim() || undefined,
      credential: import.meta.env.VITE_TURN_CREDENTIAL?.trim() || undefined,
    })
  }

  return servers
}

export const ICE_SERVERS = buildIceServers()
