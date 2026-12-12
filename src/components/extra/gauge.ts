// Gauge maths: a value on a dial that sweeps 240 degrees, bands along its rim. Pure.
import { validateZones, zoneIndex } from './zones.ts'
import type { ZoneSpec } from './zones.ts'

export const SWEEP = 240

export interface GaugeSpec {
  min?: number
  max?: number
  bands?: readonly ZoneSpec[]
  target?: number
  values: Readonly<Record<string, number>>
}

/** The range of the dial: from the bands if there are any, else from min and max. Throws on a range that does not go up or is not finite. */
export function gaugeDomain(g: Pick<GaugeSpec, 'min' | 'max' | 'bands'>): [number, number] {
  if (g.bands && g.bands.length > 0) {
    validateGauge2(g.bands)
    if (g.min !== undefined && g.min !== g.bands[0]!.from) throw new Error(`<Gauge> min is ${g.min} but the first band starts at ${g.bands[0]!.from}; leave min out when there are bands`)
    if (g.max !== undefined && g.max !== g.bands[g.bands.length - 1]!.to) throw new Error(`<Gauge> max is ${g.max} but the last band ends at ${g.bands[g.bands.length - 1]!.to}; leave max out when there are bands`)
    return [g.bands[0]!.from, g.bands[g.bands.length - 1]!.to]
  }
  if (g.min === undefined || g.max === undefined) throw new Error('<Gauge> needs `min` and `max`, or `bands`')
  if (!Number.isFinite(g.min) || !Number.isFinite(g.max) || !(g.max > g.min)) throw new Error(`<Gauge> the dial runs from ${g.min} to ${g.max}; it must go up`)
  return [g.min, g.max]
}
function validateGauge2(bands: readonly ZoneSpec[]): void {
  try { validateZones(bands) } catch (e) { throw new Error((e as Error).message.replace('<Zones>', '<Gauge> band')) }
}

/** Throws unless every value, and the target, lie on the dial; returns the domain. */
export function validateGauge(g: GaugeSpec): [number, number] {
  const [lo, hi] = gaugeDomain(g)
  const ids = Object.keys(g.values)
  if (ids.length === 0) throw new Error('<Gauge> needs at least one value: `value={{ stepName: 12 }}`')
  for (const k of ids) {
    const v = g.values[k]!
    if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`<Gauge> the value ${v} at step "${k}" is off the dial (${lo} to ${hi}); a needle must never point past the end`)
  }
  if (g.target !== undefined && (!Number.isFinite(g.target) || g.target < lo || g.target > hi)) throw new Error(`<Gauge> the target ${g.target} is off the dial (${lo} to ${hi})`)
  return [lo, hi]
}

/** Angle of a value in degrees from straight up, clockwise: -120 at the low end, +120 at the high end. */
export function valueAngle(v: number, domain: readonly [number, number]): number {
  const t = (v - domain[0]) / (domain[1] - domain[0])
  return (t - 0.5) * SWEEP
}

/** The inverse: the value at an angle. */
export const angleValue = (deg: number, domain: readonly [number, number]): number => domain[0] + (deg / SWEEP + 0.5) * (domain[1] - domain[0])

/** A point at radius r and angle deg (from straight up, clockwise) around (cx, cy); y grows downwards. */
export function polar(cx: number, cy: number, r: number, deg: number): { x: number; y: number } {
  const a = (deg * Math.PI) / 180
  return { x: cx + r * Math.sin(a), y: cy - r * Math.cos(a) }
}

const f = (n: number) => String(Number(n.toFixed(2)))
/** SVG path of a ring segment between radii r0 < r1 and angles a0 < a1 (degrees, spans under 360). */
export function ringPath(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): string {
  if (!(r1 > r0) || !(a1 > a0) || a1 - a0 >= 360) throw new Error(`<Gauge> ringPath: radii ${r0}..${r1}, angles ${a0}..${a1}`)
  const large = a1 - a0 > 180 ? 1 : 0
  const p = (r: number, a: number) => polar(cx, cy, r, a)
  const o0 = p(r1, a0), o1 = p(r1, a1), i1 = p(r0, a1), i0 = p(r0, a0)
  return `M${f(o0.x)} ${f(o0.y)}A${f(r1)} ${f(r1)} 0 ${large} 1 ${f(o1.x)} ${f(o1.y)}L${f(i1.x)} ${f(i1.y)}A${f(r0)} ${f(r0)} 0 ${large} 0 ${f(i0.x)} ${f(i0.y)}Z`
}

/** Index of the band a value is in; -1 when the dial has no bands. */
export function bandAt(bands: readonly ZoneSpec[] | undefined, v: number): number {
  return bands && bands.length > 0 ? zoneIndex(bands, v) : -1
}

/** Whether a label of `chars` characters at `size` px fits along an arc at radius r spanning `span` degrees (0.55 em a character). */
export function labelFits(chars: number, size: number, r: number, span: number): boolean {
  return chars * 0.55 * size <= 0.85 * ((span * Math.PI) / 180) * r
}
