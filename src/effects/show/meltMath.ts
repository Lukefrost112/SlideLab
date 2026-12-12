// The maths of Melt, in plain functions so that it can be tested and so that the shader and the page agree.
// Everything is a function of the melt amount `m` (0 solid, 1 a settled puddle) and a position: nothing is simulated.

/** m runs 0..1; a piece released at `release` (0..1) needs the extra `FALL` of the range to drop into the puddle. */
export const FALL = 0.3

const fract = (x: number) => x - Math.floor(x)

/** The hash and noise of the shader (same formulas), for the distribution of release times. */
export function hash12(x: number, y: number): number {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = fract(x * 0.1031)
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33)
  a += d; b += d; c += d
  return fract((a + b) * c)
}
export function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y)
  const fx = x - ix, fy = y - iy
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10)
  const a = hash12(ix, iy), b = hash12(ix + 1, iy), c = hash12(ix, iy + 1), d = hash12(ix + 1, iy + 1)
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v
}
export function fbm(x: number, y: number): number {
  let a = 0.5, s = 0
  for (let i = 0; i < 4; i++) {
    s += a * vnoise(x, y)
    x = x * 2.03 + 17.1
    y = y * 2.03 + 17.1
    a *= 0.5
  }
  return s
}

/**
 * When the thing at (x, y) lets go, 0..1: the top first, with ragged columns so that it runs in streaks. Same formula as `rOf` in the shader.
 * `top` and `bottom` are the ink's extent in px.
 */
export function releaseAt(x: number, y: number, top: number, bottom: number, seed = 1): number {
  const ty = Math.min(1, Math.max(0, (y - top) / Math.max(1, bottom - top)))
  const n = fbm(x * 0.021 + seed * 7.3, y * 0.006)
  return Math.min(1, Math.max(0, (ty * 0.55 + n * 0.55 - 0.05) / 0.9))
}

/** How far a piece that was released at `release` has fallen at amount `m`: 0 before it lets go, 1 once it is in the puddle. */
export function fallProgress(m: number, release: number): number {
  return Math.min(1, Math.max(0, (m * (1 + FALL) - release) / FALL))
}

/** Share of the ink whose release time is below `t`, given the sorted release times of a sample of it. `t = m * (1 + FALL)` is what has let go, `t = m * (1 + FALL) - FALL` what has landed. */
export function releasedShare(sorted: ArrayLike<number>, t: number): number {
  const n = sorted.length
  if (n === 0) return 0
  let lo = 0, hi = n
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (sorted[mid]! < t) lo = mid + 1
    else hi = mid
  }
  return lo / n
}

export interface Puddle {
  /** Half width in px. */
  halfWidth: number
  /** Height at the middle in px. */
  height: number
}

/** The puddle that holds `share` of the ink (`area` px squared in all): it spreads as it fills and keeps the volume (up to `keep`, so that it stays flat and wide). */
export function puddle(share: number, area: number, textWidth: number, keep = 0.8): Puddle {
  const s = Math.min(1, Math.max(0, share))
  const halfWidth = textWidth * 0.5 * 0.92 * Math.sqrt(s)
  // the dome 1-u^2 raised to 0.6 has a mean height of about 0.7 of its peak
  const height = halfWidth > 1 ? (area * s * keep) / (2 * halfWidth * 0.7) : 0
  return { halfWidth, height }
}

/** Height of the puddle's surface above the floor at x. */
export function puddleSurface(p: Puddle, cx: number, x: number): number {
  const u = (x - cx) / Math.max(p.halfWidth, 1)
  return p.height * Math.pow(Math.max(1 - u * u, 0), 0.6)
}
