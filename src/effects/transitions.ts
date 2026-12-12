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
    default:
      return {}
  }
}
