// Balance maths: two curves on one axis, where they cross, and which one is on top between crossings. Pure.
export type Pt = readonly [x: number, y: number]

export function validateCurve(label: string, pts: readonly Pt[]): void {
  if (pts.length < 2) throw new Error(`<Balance> curve "${label}" needs at least 2 points, got ${pts.length}`)
  pts.forEach(([x, y], i) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`<Balance> curve "${label}" point ${i} is [${x}, ${y}]; both must be finite numbers`)
    if (i > 0 && !(x > pts[i - 1]![0])) throw new Error(`<Balance> curve "${label}" point ${i} has x = ${x}, not above the one before (${pts[i - 1]![0]}); x goes up`)
  })
}

/** Value of a piecewise-linear curve at x; undefined outside its range. */
export function valueAt(pts: readonly Pt[], x: number): number | undefined {
  if (x < pts[0]![0] || x > pts[pts.length - 1]![0]) return undefined
  let i = 1
  while (i < pts.length - 1 && pts[i]![0] < x) i++
  const [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)
}

/** The x range both curves cover. Throws when they share none. */
export function sharedRange(a: readonly Pt[], b: readonly Pt[]): [number, number] {
  const lo = Math.max(a[0]![0], b[0]![0]), hi = Math.min(a[a.length - 1]![0], b[b.length - 1]![0])
  if (!(hi > lo)) throw new Error(`<Balance> the two curves share no x range (one covers ${a[0]![0]} to ${a[a.length - 1]![0]}, the other ${b[0]![0]} to ${b[b.length - 1]![0]})`)
  return [lo, hi]
}

/** Every x in the shared range where either curve has a point: the grid on which both are straight lines between neighbours. */
export function sharedGrid(a: readonly Pt[], b: readonly Pt[]): number[] {
  const [lo, hi] = sharedRange(a, b)
  return [...new Set([...a, ...b].map((p) => p[0]).filter((x) => x >= lo && x <= hi).concat([lo, hi]))].sort((p, q) => p - q)
}

export interface Crossing { x: number; y: number }
/** Exact crossings of two piecewise-linear curves, in order. A touch (the difference reaches 0 and goes back) counts as no crossing; a stretch where they coincide is not a crossing. */
export function crossings(a: readonly Pt[], b: readonly Pt[]): Crossing[] {
  const g = sharedGrid(a, b)
  const d = g.map((x) => valueAt(a, x)! - valueAt(b, x)!)
  const out: Crossing[] = []
  const eps = 1e-12
  // sign of the difference ignoring zeros: a crossing is where it changes sign
  let lastSign = 0
  let lastIdx = -1
  for (let i = 0; i < g.length; i++) {
    const s = Math.abs(d[i]!) <= eps ? 0 : Math.sign(d[i]!)
    if (s === 0) continue
    if (lastSign !== 0 && s !== lastSign) {
      // the sign change happened between lastIdx and i; if zeros sit between, the crossing is at the first zero, else inside the segment
      const x = firstZeroBetween(g, d, lastIdx, i, eps) ?? interp(g[lastIdx]!, d[lastIdx]!, g[i]!, d[i]!)
      out.push({ x, y: valueAt(a, x)! })
    }
    lastSign = s
    lastIdx = i
  }
  return out
}
const interp = (x0: number, d0: number, x1: number, d1: number) => x0 + (d0 / (d0 - d1)) * (x1 - x0)
function firstZeroBetween(g: number[], d: number[], i: number, j: number, eps: number): number | undefined {
  for (let k = i + 1; k < j; k++) if (Math.abs(d[k]!) <= eps) return g[k]
  return undefined
}

export interface Region { from: number; to: number; /** which curve is on top */ top: 'a' | 'b'; /** area between the curves in this region */ area: number }

/** The stretches between crossings, with who is on top and the exact area between the curves (trapezoids are exact for straight pieces). */
export function regions(a: readonly Pt[], b: readonly Pt[]): Region[] {
  const [lo, hi] = sharedRange(a, b)
  const cuts = [lo, ...crossings(a, b).map((c) => c.x), hi]
  const grid = sharedGrid(a, b)
  const out: Region[] = []
  for (let i = 0; i + 1 < cuts.length; i++) {
    const from = cuts[i]!, to = cuts[i + 1]!
    const xs = [from, ...grid.filter((x) => x > from && x < to), to]
    let area = 0, signed = 0
    for (let k = 0; k + 1 < xs.length; k++) {
      const d0 = valueAt(a, xs[k]!)! - valueAt(b, xs[k]!)!, d1 = valueAt(a, xs[k + 1]!)! - valueAt(b, xs[k + 1]!)!
      const piece = ((d0 + d1) / 2) * (xs[k + 1]! - xs[k]!)
      signed += piece
      area += Math.abs(piece)
    }
    if (area === 0) continue // the curves coincide here
    out.push({ from, to, top: signed > 0 ? 'a' : 'b', area })
  }
  return out
}
