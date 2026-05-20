import type { LocMessage } from './protocol'

const TICK_MS = 100
const BACKGROUND_TICK_MS = 500

export class LocationPublisher {
  private watchId: number | null = null
  private tickTimer: ReturnType<typeof setInterval> | null = null
  private last: GeolocationPosition | null = null
  private userId = ''
  private tickMs = TICK_MS

  constructor(private readonly onTick: (msg: LocMessage) => void) {}

  start(userId: string) {
    this.userId = userId
    if (!navigator.geolocation) {
      console.warn('[loc] Geolocation not available')
      return
    }

    this.watchId = navigator.geolocation.watchPosition(
      pos => {
        this.last = pos
      },
      err => console.warn('[loc] watch error', err),
      { enableHighAccuracy: true, maximumAge: 500, timeout: 10_000 },
    )

    this.restartTick()
    document.addEventListener('visibilitychange', this.onVisibility)
  }

  private onVisibility = () => {
    const hidden = document.visibilityState === 'hidden'
    this.tickMs = hidden ? BACKGROUND_TICK_MS : TICK_MS
    this.restartTick()
  }

  private restartTick() {
    if (this.tickTimer) clearInterval(this.tickTimer)
    this.tickTimer = setInterval(() => this.emitTick(), this.tickMs)
  }

  private emitTick() {
    if (!this.last || !this.userId) return
    this.onTick({
      t: 'loc',
      uid: this.userId,
      lat: this.last.coords.latitude,
      lng: this.last.coords.longitude,
      ts: Date.now(),
      acc: this.last.coords.accuracy,
    })
  }

  stop() {
    if (this.watchId != null) {
      navigator.geolocation.clearWatch(this.watchId)
      this.watchId = null
    }
    if (this.tickTimer) {
      clearInterval(this.tickTimer)
      this.tickTimer = null
    }
    document.removeEventListener('visibilitychange', this.onVisibility)
    this.last = null
    this.userId = ''
  }
}
