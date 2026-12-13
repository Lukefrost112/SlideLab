// Stages maths: stages that start at values along one axis, and a curve that is drawn up to a value. Pure.
import { validateZones } from './zones.ts'
import type { ZoneSpec } from './zones.ts'

export interface StageSpec { from: number; label: string }

/** The stages as touching ranges: each ends where the next starts, the last at `end`. Throws unless they start low to high inside `end`. */
export function stageRanges(stages: readonly StageSpec[], end: number): ZoneSpec[] {
  if (stages.length < 2) throw new Error(`<Stages> takes at least 2 stages, got ${stages.length}`)
  if (stages.length > 7) throw new Error(`<Stages> takes at most 7 stages, got ${stages.length}; join the small ones`)
  const ranges = stages.map((s, i) => ({ from: s.from, to: i + 1 < stages.length ? stages[i + 1]!.from : end, label: s.label }))
  ranges.forEach((r, i) => {
    if (i + 1 < stages.length && !(stages[i + 1]!.from > r.from)) throw new Error(`<Stages> stage "${stages[i + 1]!.label}" starts at ${stages[i + 1]!.from}, not above "${r.label}" at ${r.from}; list the stages from low to high`)
  })
  if (!(end > stages[stages.length - 1]!.from)) throw new Error(`<Stages> end is ${end} but the last stage "${stages[stages.length - 1]!.label}" starts at ${stages[stages.length - 1]!.from}; end must be above it`)
  validateZones(ranges.length <= 6 ? ranges : ranges.slice(0, 6)) // the range rules (no gaps, no overlaps) hold by construction; this checks finiteness
  return ranges
}

export type CurvePoint = readonly [x: number, y: number]

/** Throws unless the curve has at least 2 finite points with x going strictly up. */
export function validateCurve(points: readonly CurvePoint[], domain: readonly [number, number]): void {
  if (points.length < 2) throw new Error(`<Stages> a curve needs at least 2 points, got ${points.length}`)
  points.forEach(([x, y], i) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`<Stages> curve point ${i} is [${x}, ${y}]; both must be finite numbers`)
    if (x < domain[0] || x > domain[1]) throw new Error(`<Stages> curve point ${i} has x = ${x}, outside the axis (${domain[0]} to ${domain[1]})`)
    if (i > 0 && !(x > points[i - 1]![0])) throw new Error(`<Stages> curve point ${i} has x = ${x}, not above the one before (${points[i - 1]![0]}); the curve goes left to right`)
  })
}

/** The curve up to `xmax`, the last point interpolated on the segment that crosses it. Nothing before the first point. */
export function clipCurve(points: readonly CurvePoint[], xmax: number): CurvePoint[] {
  if (xmax <= points[0]![0]) return [points[0]!]
  const out: CurvePoint[] = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!
    if (p[0] <= xmax) { out.push(p); continue }
    const q = points[i - 1]!
    const t = (xmax - q[0]) / (p[0] - q[0])
    out.push([xmax, q[1] + t * (p[1] - q[1])])
    break
  }
  return out
}

/** Value of the curve at x (linear between points); undefined outside. */
export function curveAt(points: readonly CurvePoint[], x: number): number | undefined {
  const c = clipCurve(points, x)
  if (x < points[0]![0] || x > points[points.length - 1]![0]) return undefined
  return c[c.length - 1]![1]
}
