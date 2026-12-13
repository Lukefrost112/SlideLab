import { clock } from '../../core/clock.ts'

// The pointer as a visitor: it may push, bend and light things, only while presenting live, and only as something that fades again.
// The trail is the only state: positions with the clock time they were seen. Anything drawn from it is a function of (trail, clock),
// so it returns to rest by itself. In inspect, export and video (the manual clock) no listener is ever added, so nothing can show.
// Nothing here stops an event: a click still steps the deck. A sideways swipe that starts on an element marked data-lab-play plays instead of stepping.

export const TRAIL = 28

export class PointerTrail {
  /** x, y (layout px of the element), clock ms, power 0..1 */
  private xs: number[] = []
  private lastMs = -1e9
  private lastX = 0
  private lastY = 0
  /** Position of the pointer over the element in layout px, or null when it is away. */
  here: { x: number; y: number; ms: number } | null = null
  /** 0..1, how much the pointer is around: rises when it moves over the element, falls back when it stops. */
  private buf = new Float32Array(TRAIL * 4)

  /** Start listening on the window; positions are mapped into `el`'s own layout pixels. Returns the stop function. */
  attach(el: HTMLElement): () => void {
    if (clock.mode !== 'live' || typeof window === 'undefined') return () => {}
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) return
      const x = ((e.clientX - r.left) / r.width) * el.offsetWidth
      const y = ((e.clientY - r.top) / r.height) * el.offsetHeight
      if (x < -60 || y < -60 || x > el.offsetWidth + 60 || y > el.offsetHeight + 60) {
        this.here = null
        return
      }
      const now = clock.ms
      this.here = { x, y, ms: now }
      const dx = x - this.lastX, dy = y - this.lastY
      const dist = Math.hypot(dx, dy)
      const dt = Math.max(8, now - this.lastMs)
      if (dist < 10 && dt < 60) return
      const speed = (dist / dt) * 1000 // layout px per second
      const power = Math.min(1, Math.max(0.3, speed / 1100))
      this.xs.push(x, y, now, power)
      if (this.xs.length > TRAIL * 4) this.xs.splice(0, this.xs.length - TRAIL * 4)
      this.lastX = x
      this.lastY = y
      this.lastMs = now
    }
    const onLeave = () => { this.here = null }
    const onUp = (e: PointerEvent) => { if (e.pointerType === 'touch') this.here = null }
    addEventListener('pointermove', onMove, { passive: true })
    addEventListener('pointerdown', onMove, { passive: true })
    addEventListener('pointerup', onUp, { passive: true })
    addEventListener('pointercancel', onUp, { passive: true })
    addEventListener('pointerleave', onLeave)
    document.addEventListener('pointerleave', onLeave)
    return () => {
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerdown', onMove)
      removeEventListener('pointerup', onUp)
      removeEventListener('pointercancel', onUp)
      removeEventListener('pointerleave', onLeave)
      document.removeEventListener('pointerleave', onLeave)
    }
  }

  /** Samples as x, y, age (s), power, newest last; samples older than `maxAge` seconds are dropped. Returns how many. */
  samples(nowMs: number, maxAge = 1.8): { data: Float32Array; count: number } {
    let k = 0
    for (let i = 0; i < this.xs.length; i += 4) {
      const age = (nowMs - this.xs[i + 2]!) / 1000
      if (age > maxAge || age < 0) continue
      this.buf[k * 4] = this.xs[i]!
      this.buf[k * 4 + 1] = this.xs[i + 1]!
      this.buf[k * 4 + 2] = age
      this.buf[k * 4 + 3] = this.xs[i + 3]!
      k++
    }
    return { data: this.buf, count: k }
  }

  get active(): boolean {
    return this.xs.length > 0
  }
}
