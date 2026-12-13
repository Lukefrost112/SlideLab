// Heatmap maths: which colour step a value gets, and which ink is readable on a fill. Pure.

/** Colour step (0 to bins - 1) of `v` in [lo, hi], equal widths. Values outside are clamped to the ends. */
export function binOf(v: number, lo: number, hi: number, bins: number): number {
  if (!(hi > lo)) return Math.floor((bins - 1) / 2)
  return Math.min(bins - 1, Math.max(0, Math.floor(((v - lo) / (hi - lo)) * bins)))
}

/** Where the bins start and end, for the legend: bins + 1 edges from lo to hi. */
export function binEdges(lo: number, hi: number, bins: number): number[] {
  return Array.from({ length: bins + 1 }, (_, i) => lo + ((hi - lo) * i) / bins)
}

export interface Domain { lo: number; hi: number }

/**
 * The value range the colours cover. Sequential: the given domain, else the smallest and largest value.
 * Diverging: symmetric about `mid`, wide enough for the value furthest from it, so the middle colour means `mid`.
 */
export function heatDomain(values: (number | null)[][], opts: { domain?: [number, number]; diverging?: boolean; mid?: number }): Domain {
  const flat = values.flat().filter((v): v is number => v !== null)
  if (flat.length === 0) throw new Error('<Heatmap> has no values to colour (every cell is null)')
  for (const v of flat) if (!Number.isFinite(v)) throw new Error(`<Heatmap> a value is ${v}; values are finite numbers, or null for "no data"`)
  const mid = opts.mid ?? 0
  if (opts.diverging) {
    const reach = opts.domain ? Math.max(Math.abs(opts.domain[0] - mid), Math.abs(opts.domain[1] - mid)) : Math.max(...flat.map((v) => Math.abs(v - mid)))
    return { lo: mid - (reach || 1), hi: mid + (reach || 1) }
  }
  if (opts.domain) {
    if (!(opts.domain[1] > opts.domain[0])) throw new Error(`<Heatmap> domain [${opts.domain.join(', ')}] must run from a smaller to a larger number`)
    return { lo: opts.domain[0], hi: opts.domain[1] }
  }
  return { lo: Math.min(...flat), hi: Math.max(...flat) }
}

export type Rgb = [number, number, number]
const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
export const luminance = (c: Rgb) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
export const contrastRatio = (a: Rgb, b: Rgb) => {
  const x = luminance(a), y = luminance(b)
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

/** "rgb(12, 34, 56)" or "rgba(...)" as numbers; null when it is not that form. */
export function parseRgb(css: string): Rgb | null {
  const m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/.exec(css.trim())
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}

/** Index of the candidate ink with the highest contrast on `fill`. */
export function bestInk(fill: Rgb, inks: Rgb[]): number {
  let best = 0
  inks.forEach((c, i) => { if (contrastRatio(fill, c) > contrastRatio(fill, inks[best]!)) best = i })
  return best
}
