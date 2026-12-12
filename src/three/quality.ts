// Quality levels for live use. Inspect, export and every manual-clock path always use `high` and never adapt: pictures must not depend on the machine.
// The level only ever goes down while a slide is being shown (no flicker back up), starting from a cheap guess and then from measured frame times.

export type Level = 'high' | 'medium' | 'low' | 'still'
export const LEVELS: readonly Level[] = ['high', 'medium', 'low', 'still']

export interface QualitySettings {
  /** Most output pixels per stage pixel. */
  dpr: number
  /** Shadow map size; 0 = no shadow map. */
  shadowMap: number
  /** Soft floor shadow: least time between redraws while parts move (ms); `Infinity` = only when the move has ended. */
  contactEvery: number
  /** Simple standard material instead of the physical one. */
  lite: boolean
  /** A mesh that carries a cheaper geometry (`userData.lod`) uses it once its thing is smaller than this many pixels on screen (0 = never). */
  lodPx: number
  /** Below this many pixels a thing is drawn with the cheapest stand-in (`lod.far2`), which may be nothing at all (0 = never). */
  lodPx2: number
  /** Work out where labels point from an off-screen picture of the parts (costly on a weak machine); otherwise they point at the part's own box. */
  idPicture: boolean
  /** No animation: the settled picture of each step is drawn once and faded in. */
  still: boolean
}

export const SETTINGS: Record<Level, QualitySettings> = {
  high: { dpr: 2, shadowMap: 2048, contactEvery: 0, lite: false, lodPx: 0, lodPx2: 0, idPicture: true, still: false },
  medium: { dpr: 1.25, shadowMap: 1024, contactEvery: 100, lite: false, lodPx: 48, lodPx2: 0, idPicture: true, still: false },
  low: { dpr: 0.75, shadowMap: 0, contactEvery: Infinity, lite: true, lodPx: 100, lodPx2: 40, idPicture: false, still: false },
  still: { dpr: 0.6, shadowMap: 0, contactEvery: Infinity, lite: true, lodPx: 100, lodPx2: 40, idPicture: false, still: true },
}

/** `?quality=low` in the address (kept while navigating); `auto` or nothing means measure. */
export function forcedLevel(search: string = typeof location === 'undefined' ? '' : location.search): Level | null {
  const q = new URLSearchParams(search).get('quality')
  if (!q || q === 'auto') return null
  if ((LEVELS as readonly string[]).includes(q)) return q as Level
  throw new Error(`?quality=${q}: allowed values are ${LEVELS.join(', ')} or auto`)
}

export function debugOn(search: string = typeof location === 'undefined' ? '' : location.search): boolean {
  return new URLSearchParams(search).get('debug') === '3d'
}

/** A cheap first guess from the renderer name and the device, before anything is measured. */
export function guessLevel(renderer: string, ua: string, cores: number, touchPoints = 0): Level {
  if (/swiftshader|llvmpipe|software|softpipe/i.test(renderer)) return 'still' // animation is pointless where one picture takes a second
  // A phone starts on `low` (no shadow map, simple materials, cheaper cells) so that the first move is already smooth; it never steps back up
  // by itself. Tablets, which have more room, start on `medium`. `?quality=medium` overrides.
  const tablet = /ipad/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1) || (/android/i.test(ua) && !/mobile/i.test(ua))
  if (tablet) return 'medium'
  if (/android|iphone|ipod|mobile/i.test(ua)) return 'low'
  if (/intel|mali|adreno|powervr|apple gpu|videocore/i.test(renderer) && cores <= 4) return 'medium'
  return 'high'
}

/**
 * Watches the time between frames while something moves and steps the level down when it is too slow. Never steps up.
 * `tick` is called once per drawn frame with the clock time; frames that are not part of a move (a pause, a first frame) are not counted.
 */
export class Governor {
  level: Level
  private gaps: number[] = []
  private last = -1
  private slow = 0
  private readonly window: number
  private readonly onChange: (l: Level) => void
  private fixed: boolean

  constructor(start: Level, fixed: boolean, onChange: (l: Level) => void, window = 12) {
    this.level = start
    this.fixed = fixed
    this.onChange = onChange
    this.window = window
  }

  /** `now` is wall-clock milliseconds (performance.now), `moving` says this frame belongs to a continuous move. */
  tick(now: number, moving: boolean): void {
    if (!moving) { this.last = -1; this.gaps.length = 0; return }
    if (this.last >= 0) {
      const gap = now - this.last
      this.gaps.push(gap)
      // Two frames in a row over 250 ms: nothing a move could do is worth it here, go straight to still pictures.
      this.slow = gap > 250 ? this.slow + 1 : 0
      if (!this.fixed && this.slow >= 2 && this.level !== 'still') { this.level = 'still'; this.gaps.length = 0; this.slow = 0; this.onChange('still'); this.last = now; return }
    }
    this.last = now
    if (this.fixed || this.gaps.length < this.window) return
    const sorted = [...this.gaps].sort((a, b) => a - b)
    const median = sorted[sorted.length >> 1]!
    this.gaps.length = 0
    const next = this.next(median)
    if (next) { this.level = next; this.onChange(next) }
  }

  private next(median: number): Level | null {
    // 60 fps is 16.7 ms; below about 40 fps (25 ms) the move looks poor, below 12 fps it is no longer a move.
    if (this.level === 'high' && median > 22) return 'medium'
    if (this.level === 'medium' && median > 24) return 'low'
    if (this.level === 'low' && median > 80) return 'still'
    return null
  }
}
