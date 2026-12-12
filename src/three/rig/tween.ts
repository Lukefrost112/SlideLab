import { emptyField, farAlong, neutralPart, normalise } from './resolve.ts'
import { MAX_SPOTS } from './types.ts'
import type { Bounds, CameraFrame, CutFrame, Frame, HeatField, HeatFrame, PartValues, Vec3 } from './types.ts'

// Pure: any frame to any frame. progress 0 gives `from` exactly and 1 gives `to` exactly, so a step always ends in the same picture.

export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

export interface BlendOptions {
  ease?: (t: number) => number
  /** Where the model reaches (rest bounds), so that a section plane that cuts nothing can sit beyond it. */
  bounds: Bounds
}

export function blendFrames(from: Frame, to: Frame, progress: number, o: BlendOptions): Frame {
  const ease = o.ease ?? easeInOut
  const p = clamp01(progress)
  if (p >= 1) return to
  if (p <= 0) return from
  const e = ease(p)
  // Parts leave in assembly order when they explode and come back in reverse; `stagger` is how much of the move is spent waiting.
  const spread = Math.max(from.stagger, to.stagger)
  const leaving = to.guides >= from.guides
  const parts: Record<string, PartValues> = {}
  for (const n of Object.keys(to.parts)) {
    const a = from.parts[n] ?? neutralPart()
    const b = to.parts[n]!
    const rank = leaving ? b.rank : 1 - a.rank
    parts[n] = blendPart(a, b, spread > 0 ? ease(clamp01((p - spread * rank) / (1 - spread))) : e)
  }
  return {
    parts,
    camera: blendCamera(from.camera, to.camera, e),
    cut: blendCut(from.cut, to.cut, e, o.bounds),
    heat: blendHeat(from.heat, to.heat, e),
    guides: mix(from.guides, to.guides, e),
    stagger: to.stagger,
  }
}

function blendPart(a: PartValues, b: PartValues, t: number): PartValues {
  return {
    offset: mix3(a.offset, b.offset, t),
    turn: mix3(a.turn, b.turn, t),
    scale: mix(a.scale, b.scale, t),
    show: mix(a.show, b.show, t),
    ghost: mix(a.ghost, b.ghost, t),
    heat: Number.isNaN(a.heat) ? b.heat : Number.isNaN(b.heat) ? a.heat : mix(a.heat, b.heat, t),
    cut: t < 0.5 ? a.cut : b.cut,
    spin: { rpm: mix(a.spin.rpm, b.spin.rpm, t), axis: b.spin.rpm !== 0 ? b.spin.axis : a.spin.axis },
    rank: b.rank,
  }
}

const turnBetween = (a: number, b: number) => {
  let d = (b - a) % (2 * Math.PI)
  if (d > Math.PI) d -= 2 * Math.PI
  if (d < -Math.PI) d += 2 * Math.PI
  return d
}

/** The camera travels on an arc: it turns the short way round and backs off in the middle, so it does not cut through the model. */
export function blendCamera(a: CameraFrame, b: CameraFrame, t: number): CameraFrame {
  const dyaw = turnBetween(a.yaw, b.yaw)
  const back = 0.18 * Math.max(a.dist, b.dist) * Math.min(1, Math.abs(dyaw) / Math.PI) * Math.sin(Math.PI * t)
  return {
    target: mix3(a.target, b.target, t),
    yaw: a.yaw + dyaw * t,
    pitch: mix(a.pitch, b.pitch, t),
    dist: mix(a.dist, b.dist, t) + back,
    fov: mix(a.fov, b.fov, t),
    shift: [mix(a.shift[0], b.shift[0], t), mix(a.shift[1], b.shift[1], t)],
  }
}

function blendCut(a: CutFrame, b: CutFrame, t: number, bounds: Bounds): CutFrame {
  if (!a.active && !b.active) return b
  // A plane that cuts nothing sits just beyond the model along the normal of the side that has a real plane, so it sweeps in and out.
  const normal = b.active ? (a.active ? normalise(mix3(a.normal, b.normal, t)) : b.normal) : a.normal
  const far = farAlong(normal, bounds)
  const at = mix(a.active ? a.at : far, b.active ? b.at : far, t)
  const cuts = at < far - 1e-4
  return { active: cuts, normal, at: cuts ? at : NaN, cap: b.active ? b.cap : a.cap }
}

function blendHeat(a: HeatFrame, b: HeatFrame, t: number): HeatFrame {
  if (a.amount === 0 && b.amount === 0) return b
  // Colour fades in or out over the field of the side that has one; two fields blend into each other.
  const both = a.amount > 0 && b.amount > 0
  const base = a.amount > 0 ? a : b
  const other = b.amount > 0 ? b : a
  return {
    amount: mix(a.amount, b.amount, t),
    range: both ? [mix(a.range[0], b.range[0], t), mix(a.range[1], b.range[1], t)] : base.range,
    ramp: both && t >= 0.5 ? other.ramp : base.ramp,
    field: both ? blendField(a.field, b.field, t) : base.field,
  }
}

export function blendField(a: Required<HeatField>, b: Required<HeatField>, t: number): Required<HeatField> {
  const n = Math.min(MAX_SPOTS, Math.max(a.spots.length, b.spots.length))
  // A spot that exists on one side only fades in or out in place.
  const spots = Array.from({ length: n }, (_, i) => {
    const sa = a.spots[i] ?? { ...(b.spots[i] ?? emptySpot()), value: 0 }
    const sb = b.spots[i] ?? { ...sa, value: 0 }
    return { at: mix3(sa.at, sb.at, t), radius: mix(sa.radius, sb.radius, t), value: mix(sa.value, sb.value, t) }
  })
  return {
    base: mix(a.base, b.base, t),
    axis: {
      dir: normalise(mix3(a.axis.dir, b.axis.dir, t)),
      from: mix(a.axis.from, b.axis.from, t),
      to: mix(a.axis.to, b.axis.to, t),
      low: mix(a.axis.low, b.axis.low, t),
      high: mix(a.axis.high, b.axis.high, t),
    },
    spots,
  }
}
const emptySpot = () => ({ at: [0, 0, 0] as Vec3, radius: 1, value: 0 })
export { emptyField }
