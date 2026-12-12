import { useSyncExternalStore } from 'react'
import { gsap } from 'gsap'

// One clock drives GSAP, CSS animations, video and 3D. "live" follows real time;
// "manual" only moves when told to, which is how inspect, export and video get exact frames.

export type ClockMode = 'live' | 'manual'

/** Something that draws on request instead of on its own schedule (an R3F canvas). */
export interface Renderer { draw(ms: number): void }

const NEVER = 1e6 // seconds; GSAP reports infinite repeats as a huge duration

export class Clock {
  readonly mode: ClockMode
  ms = 0
  private listeners = new Set<() => void>()
  private renderers = new Set<Renderer>()
  // When each CSS/WAAPI animation started on this clock (ms). An animation's currentTime is `ms - start`.
  private starts = new WeakMap<Animation, number>()

  constructor(mode: ClockMode) {
    this.mode = mode
    gsap.ticker.remove(gsap.updateRoot) // from now on only this clock moves GSAP
    if (mode === 'live') this.run()
  }

  get seconds(): number {
    return this.ms / 1000
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  addRenderer(r: Renderer): () => void {
    this.renderers.add(r)
    return () => this.renderers.delete(r)
  }

  /** Draw every registered renderer at the current time. */
  draw(): void {
    for (const r of this.renderers) r.draw(this.ms)
  }

  seek(ms: number): void {
    this.requireManual('seek')
    const before = this.ms
    this.ms = ms
    this.apply(before)
  }

  advance(dt: number): void {
    this.seek(this.ms + dt)
  }

  /** Back to time 0 with nothing scheduled. Called before every fresh mount of a slide. */
  reset(): void {
    this.requireManual('reset')
    gsap.globalTimeline.clear()
    this.starts = new WeakMap()
    this.ms = 0 // so that nothing seen from here on is taken to have started later than 0
    this.seek(0)
  }

  /**
   * Make a freshly mounted slide a still picture: finite animations are finished, infinite ones
   * (loops, ambient motion) sit at `poster`. A plain seek to a big time would put the loops in the wrong place.
   */
  settle(poster: number): void {
    this.requireManual('settle')
    const end = Math.max(poster, this.finiteEnd())
    this.seek(end)
    if (end !== poster) this.rewindInfinite(poster)
    this.ms = poster
    this.notify()
  }

  private finiteEnd(): number {
    let end = 0
    for (const c of this.gsapChildren()) if (!isInfinite(c)) end = Math.max(end, c.endTime(true) * 1000)
    for (const a of cssAnimations()) {
      const e = Number(a.effect?.getComputedTiming().endTime)
      if (Number.isFinite(e)) end = Math.max(end, this.startOf(a) + e)
    }
    return end
  }

  /**
   * When everything scheduled on this clock has finished (ms, never earlier than now), and whether something loops for ever.
   * `lab video` plays each step's motion up to this time and then holds.
   */
  quiet(): { at: number; ambient: boolean } {
    this.requireManual('quiet')
    let at = this.ms
    let ambient = false
    for (const c of this.gsapChildren()) {
      if (isInfinite(c)) ambient = true
      else at = Math.max(at, c.endTime(true) * 1000)
    }
    for (const a of cssAnimations()) {
      const e = Number(a.effect?.getComputedTiming().endTime)
      if (Number.isFinite(e)) at = Math.max(at, this.startOf(a) + e)
      else ambient = true
    }
    return { at, ambient }
  }

  private rewindInfinite(poster: number): void {
    for (const c of this.gsapChildren()) if (isInfinite(c)) c.totalTime(poster / 1000 - c.startTime())
    for (const a of cssAnimations()) if (!Number.isFinite(Number(a.effect?.getComputedTiming().endTime))) a.currentTime = poster - this.startOf(a)
  }

  /** When `a` started. One never seen before starts now: at the clock time before the seek that first meets it. */
  private startOf(a: Animation): number {
    return this.starts.get(a) ?? this.ms
  }

  private gsapChildren(): gsap.core.Animation[] {
    return gsap.globalTimeline.getChildren(false, true, true)
  }

  private apply(before: number): void {
    gsap.updateRoot(this.seconds)
    for (const a of cssAnimations()) {
      if (!this.starts.has(a)) this.starts.set(a, before) // created since the last seek, so it began at the old time
      if (a.playState !== 'paused') a.pause()
      a.currentTime = this.ms - this.starts.get(a)!
    }
    if (typeof document !== 'undefined') {
      for (const v of document.querySelectorAll('video')) {
        v.pause()
        v.currentTime = this.seconds
      }
    }
    this.notify()
  }

  private notify(): void {
    for (const fn of this.listeners) fn()
  }

  private run(): void {
    let origin: number | null = null
    const frame = (now: number) => {
      origin ??= now
      this.ms = now - origin
      gsap.updateRoot(this.seconds)
      this.draw()
      this.notify()
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  private requireManual(what: string): void {
    if (this.mode !== 'manual') throw new Error(`clock.${what}() only works in manual mode (add ?mode=still)`)
  }
}

function isInfinite(c: gsap.core.Animation): boolean {
  const repeat = (c as gsap.core.Tween).repeat?.()
  return repeat === -1 || c.totalDuration() > NEVER
}

function cssAnimations(): Animation[] {
  return typeof document !== 'undefined' && typeof document.getAnimations === 'function' ? document.getAnimations() : []
}

function initialMode(): ClockMode {
  if (typeof location === 'undefined') return 'manual' // Node: the CLI only reads slide metadata
  return new URLSearchParams(location.search).get('mode') === 'still' ? 'manual' : 'live'
}

export const clock = new Clock(initialMode())

/** Ambient time in ms, for things that loop or drift. */
export function useClock(): number {
  return useSyncExternalStore(clock.subscribe, () => clock.ms)
}
