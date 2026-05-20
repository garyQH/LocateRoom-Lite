import L from 'leaflet'

/** 从 src/assets/images 加载头像，按 userId 稳定分配 */
const modules = import.meta.glob<string>('../assets/images/*.{png,jpg,jpeg,webp,gif}', {
  eager: true,
  import: 'default',
})

export const AVATAR_URLS = Object.values(modules)

export const PEER_BORDER_COLORS = ['#4adf9d', '#ffb875', '#c084fc', '#f472b6']

function hashUserId(userId: string): number {
  let h = 0
  for (let i = 0; i < userId.length; i++) {
    h = (Math.imul(31, h) + userId.charCodeAt(i)) | 0
  }
  return Math.abs(h)
}

export function pickAvatarUrl(userId: string): string {
  if (AVATAR_URLS.length === 0) return ''
  return AVATAR_URLS[hashUserId(userId) % AVATAR_URLS.length]!
}

export function borderColorFor(
  userId: string,
  selfId: string,
  index: number,
): string {
  if (userId === selfId) return '#1d9bf0'
  return PEER_BORDER_COLORS[index % PEER_BORDER_COLORS.length]!
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')
}

export function avatarMarkerHtml(opts: {
  url: string
  name: string
  borderColor: string
  isSelf: boolean
}): string {
  const pulse = opts.isSelf ? ' map-avatar-pulse' : ''
  const img = opts.url
    ? `<img src="${opts.url}" alt="" class="map-avatar-img" />`
    : `<span class="map-avatar-fallback">${escapeHtml(opts.name.slice(0, 1))}</span>`
  return `<div class="map-marker-root">
  <div class="map-avatar-ring${pulse}" style="border-color:${opts.borderColor}">
    ${img}
  </div>
  <div class="map-avatar-label">${escapeHtml(opts.name)}</div>
</div>`
}

export function createAvatarIcon(opts: {
  url: string
  name: string
  borderColor: string
  isSelf: boolean
}): L.DivIcon {
  return L.divIcon({
    className: 'map-marker-icon',
    html: avatarMarkerHtml(opts),
    iconSize: [80, 58],
    iconAnchor: [40, 22],
  })
}
