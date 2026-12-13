import type { TransitionName } from '../core/types.ts'

// Slide transitions as pure functions: the look of one layer for a given `pos` (see layers.ts).
// pos > 0 is a layer that sits later in the deck than the one on show, pos < 0 an earlier one.
// The later slide is always painted above the earlier one, so "cover", "wipe" and "iris" reveal it over the old one
// and the same functions run backwards when going back.

export const STAGE = { w: 1920, h: 1080 }

export interface LayerStyle {
  opacity?: number
  transform?: string
  clipPath?: string
  mask?: string // a mask-image, with its size
  maskSize?: string
  filter?: string
  scrim?: number // 0..1 black laid over the layer, to push the old slide back
  z?: number // paint order, when the layer must be above or below where its place in the deck puts it
}

export interface TransitionSpec {
  /** Seconds for a full move (pos 1 to 0). */
  duration: number
  ease: string
  /** Where the later slide's intro animations may start, as a share of the duration. */
  settleAt: number
}

export const SPECS: Record<string, TransitionSpec> = {
  none: { duration: 0, ease: 'none', settleAt: 0 },
  fade: { duration: 0.5, ease: 'power2.inOut', settleAt: 0.6 },
  push: { duration: 0.75, ease: 'power3.inOut', settleAt: 0.65 },
  cover: { duration: 0.8, ease: 'power3.inOut', settleAt: 0.65 },
  wipe: { duration: 0.8, ease: 'power3.inOut', settleAt: 0.6 },
  iris: { duration: 0.9, ease: 'power3.inOut', settleAt: 0.55 },
  'zoom-through': { duration: 0.9, ease: 'power3.inOut', settleAt: 0.6 },
  dissolve: { duration: 0.7, ease: 'power2.inOut', settleAt: 0.6 },
  morph: { duration: 0.8, ease: 'power3.inOut', settleAt: 0.7 },
  rise: { duration: 1.0, ease: 'power2.inOut', settleAt: 0.62 },
  drop: { duration: 0.85, ease: 'power3.in', settleAt: 0.8 },
  lift: { duration: 0.95, ease: 'power2.inOut', settleAt: 0.6 },
  dive: { duration: 1.0, ease: 'power2.inOut', settleAt: 0.6 },
  tower: { duration: 1.1, ease: 'power2.inOut', settleAt: 0.65 },
  fold: { duration: 1.05, ease: 'power2.inOut', settleAt: 0.55 },
  pixels: { duration: 0.95, ease: 'power2.inOut', settleAt: 0.6 },
  ink: { duration: 1.3, ease: 'power2.inOut', settleAt: 0.65 },
  'push:up': { duration: 0.75, ease: 'power3.inOut', settleAt: 0.65 },
  'push:down': { duration: 0.75, ease: 'power3.inOut', settleAt: 0.65 },
  'cover:up': { duration: 0.8, ease: 'power3.inOut', settleAt: 0.65 },
  'cover:down': { duration: 0.8, ease: 'power3.inOut', settleAt: 0.65 },
  'wipe:up': { duration: 0.8, ease: 'power3.inOut', settleAt: 0.6 },
  'wipe:down': { duration: 0.8, ease: 'power3.inOut', settleAt: 0.6 },
  'shader:halftone': { duration: 0.9, ease: 'power2.inOut', settleAt: 0.6 },
  'shader:blinds': { duration: 0.8, ease: 'power3.inOut', settleAt: 0.6 },
}

/** Reduced motion: every move becomes a short fade. */
export const REDUCED: TransitionSpec = { duration: 0.2, ease: 'power1.inOut', settleAt: 0 }

export function specOf(kind: TransitionName): TransitionSpec {
  const s = SPECS[kind]
  if (!s) throw new Error(`Unknown transition "${kind}". Allowed: ${Object.keys(SPECS).join(', ')}`)
  return s
}

const px = (n: number) => `${Math.round(n * 100) / 100}px`
const pct = (n: number) => `${Math.round(n * 1000) / 1000}%`

const PX_COLS = 32
const PX_ROWS = 18
// where each square comes in: a fixed shuffle of 0..N-1 (the same on every machine), kept the same by hashing the index
const PX_RANK = (() => {
  const n = PX_COLS * PX_ROWS
  const keys = Array.from({ length: n }, (_, i) => ({ i, k: Math.sin((i + 1) * 12.9898) * 43758.5453 % 1 }))
  keys.sort((a, b) => a.k - b.k)
  const rank = new Array<number>(n)
  keys.forEach((e, r) => (rank[e.i] = r))
  return rank
})()

/** A mask of the squares that are in at progress `p` (0 none, 1 all), as an SVG picture. */
export function pixelMask(p: number): string {
  const n = PX_COLS * PX_ROWS
  const shown = Math.round(p * n)
  let d = ''
  for (let i = 0; i < n; i++) if (PX_RANK[i]! < shown) d += `M${i % PX_COLS} ${Math.floor(i / PX_COLS)}h1v1h-1z`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PX_COLS} ${PX_ROWS}" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${d}"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** A mask of ink blots at progress `p` (0 none, 1 all): noise cut at a level that falls as p rises. Small picture, scaled up, so it stays cheap. */
export function inkMask(p: number): string {
  const level = 0.82 - 0.72 * p // noise sits mostly between 0.25 and 0.75, so at both ends it is all out or all in
  const k = 16
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><filter id="f" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="0.011 0.016" numOctaves="3" seed="7"/>` +
    `<feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${k} 0 0 0 ${(-k * level).toFixed(3)}"/></filter><rect width="480" height="270" filter="url(#f)"/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

export function layerStyle(kind: TransitionName, pos: number, reduced = false): LayerStyle {
  const a = Math.min(1, Math.abs(pos))
  const later = pos > 0
  if (a === 0) return {}
  if (reduced) return { opacity: later ? 1 - a : 1 }
  switch (kind) {
    case 'none':
      return {}
    case 'fade':
      return { opacity: later ? 1 - a : 1 }
    case 'morph':
      // The new slide's own content comes up quickly; the shared elements glide on their own (see Morph).
      return { opacity: later ? Math.min(1, (1 - a) / 0.45) : 1 }
    case 'push':
      return { transform: `translate3d(${pct(pos * 100)}, 0, 0)` }
    case 'cover':
      // The new slide slides over; the old one drifts a third as far and darkens.
      return later ? { transform: `translate3d(${pct(pos * 100)}, 0, 0)` } : { transform: `translate3d(${pct(pos * 30)}, 0, 0)`, scrim: 0.45 * a }
    case 'wipe': {
      if (!later) return { transform: `translate3d(${pct(pos * 7)}, 0, 0)`, scrim: 0.35 * a }
      const v = -14 + 114 * (1 - a) // soft edge, 14% wide, travelling left to right along a slightly tilted axis
      return { mask: `linear-gradient(98deg, #000 ${pct(v)}, transparent ${pct(v + 14)})`, maskSize: '100% 100%' }
    }
    case 'iris': {
      if (!later) return { transform: `scale(${1 - 0.06 * a})`, scrim: 0.5 * a }
      const r = (1 - a) * Math.hypot(STAGE.w / 2, STAGE.h / 2) * 1.02
      return { clipPath: `circle(${px(r)} at 50% 50%)` }
    }
    case 'zoom-through': {
      // The camera flies into the old slide while the new one comes up from further back.
      if (!later) return { transform: `scale(${1 + 0.9 * a * a})`, opacity: a < 0.5 ? 1 : Math.max(0, 2 * (1 - a)), filter: a > 0.05 ? `blur(${px(10 * a * a)})` : undefined }
      const o = Math.min(1, 2 * (1 - a))
      return { transform: `scale(${1 - 0.28 * a})`, opacity: o, filter: a > 0.05 ? `blur(${px(8 * a * a)})` : undefined }
    }
    case 'dissolve':
      return later
        ? { opacity: 1 - a, filter: a > 0.02 ? `blur(${px(18 * a)})` : undefined }
        : { filter: a > 0.02 ? `blur(${px(10 * a)})` : undefined }
    case 'shader:halftone': {
      if (!later) return { scrim: 0.3 * a }
      const s = 44 // cell size; the dot radius that just fills a cell corner is s / sqrt(2)
      const r = (1 - a) * (s / Math.SQRT2 + 1.5)
      return { mask: `radial-gradient(circle at 50% 50%, #000 ${px(Math.max(0, r - 1.5))}, transparent ${px(r)})`, maskSize: `${s}px ${s}px` }
    }
    case 'shader:blinds': {
      if (!later) return { scrim: 0.3 * a }
      const s = 120
      const w = (1 - a) * (s + 2)
      return { mask: `linear-gradient(90deg, #000 ${px(Math.max(0, w - 2))}, transparent ${px(w)})`, maskSize: `${s}px 100%` }
    }
    case 'push:up':
    case 'push:down': {
      const k = kind === 'push:up' ? 1 : -1
      return { transform: `translate3d(0, ${pct(pos * 100 * k)}, 0)` }
    }
    case 'cover:up':
    case 'cover:down': {
      const k = kind === 'cover:up' ? 1 : -1
      return later ? { transform: `translate3d(0, ${pct(pos * 100 * k)}, 0)` } : { transform: `translate3d(0, ${pct(pos * 30 * k)}, 0)`, scrim: 0.45 * a }
    }
    case 'wipe:up':
    case 'wipe:down': {
      const down = kind === 'wipe:down'
      if (!later) return { transform: `translate3d(0, ${pct(pos * 7 * (down ? -1 : 1))}, 0)`, scrim: 0.35 * a }
      const v = -14 + 114 * (1 - a)
      return { mask: `linear-gradient(${down ? 188 : 8}deg, #000 ${pct(v)}, transparent ${pct(v + 14)})`, maskSize: '100% 100%' }
    }
    case 'rise':
      // The next slide comes up from below, leaning back a little as it rises; the old one sinks away into the depth.
      return later
        ? { transform: `perspective(2200px) translate3d(0, ${pct(pos * 100)}, 0) rotateX(${(-7 * a).toFixed(3)}deg)` }
        : { transform: `perspective(2200px) translate3d(0, ${pct(pos * 5)}, ${px(-520 * a)}) rotateX(${(5 * a).toFixed(3)}deg)`, scrim: 0.6 * a }
    case 'drop':
      // The next slide falls in from above and lands on the old one, which is pressed back.
      return later
        ? { transform: `perspective(2200px) translate3d(0, ${pct(-pos * 100)}, ${px(160 * a)}) rotateX(${(5 * a).toFixed(3)}deg)` }
        : { transform: `perspective(2200px) translate3d(0, ${pct(-pos * 4)}, ${px(-300 * a)})`, scrim: 0.5 * a }
    case 'lift': {
      // The old slide is peeled off like a sheet: it swings up towards the viewer around its bottom edge and leaves through the top.
      if (later) return { transform: `scale(${(1 - 0.07 * a).toFixed(4)})`, scrim: 0.45 * a }
      const e = a * a
      return { transform: `perspective(1900px) translate3d(0, ${pct(-30 * e - 55 * a * a * a)}, ${px(520 * a)}) rotateX(${(-58 * a).toFixed(3)}deg)`, opacity: Math.max(0, 1 - 1.15 * a ** 2.2), z: 100000 }
    }
    case 'dive': {
      // The camera plunges into the old slide, down towards its lower edge, and comes out into the next, which rises from beneath.
      if (!later) return { transform: `translate3d(0, ${pct(-a * a * 16)}, 0) scale(${(1 + 2.4 * a * a).toFixed(4)})`, opacity: a < 0.45 ? 1 : Math.max(0, 1 - (a - 0.45) / 0.45), filter: a > 0.05 ? `blur(${px(14 * a * a)})` : undefined }
      const o = Math.min(1, Math.max(0, (1 - a - 0.2) / 0.5))
      return { transform: `translate3d(0, ${pct(a * 14)}, 0) scale(${(1 - 0.4 * a).toFixed(4)})`, opacity: o, filter: a > 0.05 ? `blur(${px(10 * a)})` : undefined }
    }
    case 'pixels': {
      // The next slide appears square by square, in a scattered order that is the same every time.
      if (!later) return { scrim: 0.3 * a }
      return { mask: pixelMask(1 - a), maskSize: '100% 100%' }
    }
    case 'ink': {
      // The next slide spreads like ink in water: blots grow out of nowhere and run together.
      if (!later) return { scrim: 0.35 * a }
      return { mask: inkMask(1 - a), maskSize: '100% 100%' }
    }
    case 'fold': {
      // The old slide turns like a page of a book, hinged on its left edge, and shows the next one underneath.
      if (later) return { transform: `scale(${(1 - 0.05 * a).toFixed(4)})`, scrim: 0.5 * a }
      return { transform: `perspective(2600px) translateX(-960px) rotateY(${(-a * 98).toFixed(3)}deg) translateX(960px)`, scrim: 0.55 * a ** 1.5, opacity: a > 0.9 ? 0 : 1, z: 100000 }
    }
    case 'tower': {
      // Slides one above the other in a vertical shaft; the camera backs off, travels down and comes in again.
      const dip = Math.sin(Math.PI * a)
      const gap = 1.1
      return { transform: `perspective(2600px) translate3d(0, ${pct(pos * 100 * gap)}, ${px(-260 * dip)}) rotateX(${(later ? -6 : 6) * dip}deg)` }
    }
    default:
      return {}
  }
}
