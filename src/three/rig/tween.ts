import { basis, cameraPosition, emptyField, farAlong, neutralPart, normalise } from './resolve.ts'
import { MAX_SPOTS } from './types.ts'
import type { Bounds, CameraFrame, CameraVia, CutFrame, Frame, FrameInsets, HeatField, HeatFrame, PartValues, Stack, Vec3 } from './types.ts'

// Pure: any frame to any frame. progress 0 gives `from` exactly and 1 gives `to` exactly, so a step always ends in the same picture.

/** Sine in-out: peak speed 1.57 x the average (cubic in-out peaks at 3 x), and no sudden start. */
export const easeInOut = (t: number): number => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t))
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mix3 = (a: Vec3, b: Vec3, t: number): Vec3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]

/** Progress inside a window of the move: 0 before `from`, 1 after `to`, between them a sine in-out. */
export const windowed = (p: number, from: number, to: number): number => easeInOut((p - from) / (to - from))

/**
 * Camera progress: ends at rest, starts at speed `slope` (in move-lengths per move-time; 0 from rest). A move that is started while
 * another is under way carries the camera's speed over instead of stopping and starting again.
 */
export function cameraEase(p: number, slope = 0): number {
  const t = clamp01(p)
  if (slope <= 0) return t * t * (3 - 2 * t)
  const s = Math.min(slope, 3)
  return (t * t * t - 2 * t * t + t) * s + t * t * (3 - 2 * t)
}

/** When things happen within one move (fractions of its time). The camera leads and everything else follows it. */
export const PHASE = {
  parts: [0.1, 0.8],
  show: [0.25, 0.85],
  ghost: [0.55, 1],
  heat: [0.6, 1],
  cut: [0.55, 1],
  params: [0.1, 1],
} as const

export interface BlendOptions {
  /** Where the model reaches (rest bounds), so that a section plane that cuts nothing can sit beyond it. */
  bounds: Bounds
  /** Speed the camera already has when the move begins (see cameraEase). */
  cameraSlope?: number
  /** Width / height of the picture. With it, a move between two states that both show the whole model keeps the model out of the insets (see `keepClear`). */
  aspect?: number
}

export function blendFrames(from: Frame, to: Frame, progress: number, o: BlendOptions): Frame {
  const p = clamp01(progress)
  if (p >= 1) return to
  if (p <= 0) return from
  // The part that travels farthest (the top one) leaves first and comes home last; `stagger` is how much of the move is spent waiting.
  const spread = Math.max(from.stagger, to.stagger)
  const leaving = to.guides >= from.guides
  const move = windowed(p, PHASE.parts[0], PHASE.parts[1])
  const show = windowed(p, PHASE.show[0], PHASE.show[1])
  const ghost = windowed(p, PHASE.ghost[0], PHASE.ghost[1])
  const heat = windowed(p, PHASE.heat[0], PHASE.heat[1])
  const cut = windowed(p, PHASE.cut[0], PHASE.cut[1])
  const params = windowed(p, PHASE.params[0], PHASE.params[1])
  const rawMove = clamp01((p - PHASE.parts[0]) / (PHASE.parts[1] - PHASE.parts[0]))
  const parts: Record<string, PartValues> = {}
  for (const n of Object.keys(to.parts)) {
    const a = from.parts[n] ?? neutralPart()
    const b = to.parts[n]!
    const rank = leaving ? 1 - b.rank : a.rank
    const own = spread > 0 ? easeInOut((rawMove - spread * rank) / (1 - spread)) : move
    parts[n] = blendPart(a, b, own, show, ghost, heat)
  }
  const stack = to.stack ?? from.stack
  if (stack) separate(parts, stack, from, to)
  let camera = blendCamera(from.camera, to.camera, cameraEase(p, o.cameraSlope))
  if (o.aspect && stack) camera = keepClear(camera, parts, stack, from, to, p, o)
  if (to.via) camera = viaCamera(camera, from.camera, to.camera, to.via, cameraEase(p, o.cameraSlope))
  return {
    parts,
    camera,
    cut: blendCut(from.cut, to.cut, cut, o.bounds),
    heat: blendHeat(from.heat, to.heat, heat),
    guides: mix(from.guides, to.guides, move),
    stagger: to.stagger,
    ...(stack ? { stack } : {}),
    ...blendParams(from.params, to.params, params),
  }
}

/**
 * The camera's way into a state when it is not a straight blend (see `CameraPath`). `c` is the plain blend at eased progress `t`; what is
 * added is zero at t = 0 and t = 1, so both ends are exact.
 */
export function viaCamera(c: CameraFrame, a: CameraFrame, b: CameraFrame, via: CameraVia, t: number): CameraFrame {
  const maxPitch = 1.5
  if (via.kind === 'lift') {
    const bump = Math.sin(Math.PI * t)
    return { ...c, pitch: Math.min(maxPitch, c.pitch + via.amount * bump), dist: c.dist * (1 + 0.25 * bump) }
  }
  if (via.kind === 'dive') {
    const bump = 6.75 * t * (1 - t) * (1 - t) // peaks at a third of the way, then the camera drops onto the target
    return { ...c, pitch: Math.min(maxPitch, c.pitch + via.amount * bump), dist: c.dist * (1 + 0.5 * bump) }
  }
  // under: the way round is the short one plus whole turns, as many as it takes to turn at least `turn`; the pitch goes below the horizon.
  const bump = Math.sin(Math.PI * t)
  const dyaw = turnBetween(a.yaw, b.yaw)
  const dir = dyaw < 0 ? -1 : 1
  const spins = Math.max(0, Math.round((via.turn - Math.abs(dyaw)) / (2 * Math.PI)))
  const sweep = dyaw + dir * 2 * Math.PI * spins
  const line = mix(a.pitch, b.pitch, t)
  return { ...c, yaw: a.yaw + sweep * t, pitch: line * (1 - bump) - via.amount * bump, dist: c.dist * (1 + 0.15 * bump) }
}

const smooth = (t: number) => { const c = clamp01(t); return c * c * (3 - 2 * c) }

/** The part of the picture, as the sides of a rectangle in -1..1 picture coordinates. */
interface Region { x0: number; x1: number; y0: number; y1: number }
const regionOf = (f: FrameInsets | undefined): Region => ({ x0: -1 + 2 * (f?.left ?? 0), x1: 1 - 2 * (f?.right ?? 0), y0: -1 + 2 * (f?.bottom ?? 0), y1: 1 - 2 * (f?.top ?? 0) })

/** Where a box of the model lands in the picture (-1..1 on both sides) seen from a camera. */
export function project(cam: CameraFrame, box: Bounds, aspect: number): Region {
  const { right, up, back } = basis(cam)
  const eye = cameraPosition(cam)
  const tanV = Math.tan((cam.fov * Math.PI) / 360)
  const r: Region = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    const k: Vec3 = [x - eye[0], y - eye[1], z - eye[2]]
    const depth = Math.max(1e-6, -(k[0] * back[0] + k[1] * back[1] + k[2] * back[2]))
    const sx = (k[0] * right[0] + k[1] * right[1] + k[2] * right[2]) / (depth * tanV * aspect)
    const sy = (k[0] * up[0] + k[1] * up[1] + k[2] * up[2]) / (depth * tanV)
    r.x0 = Math.min(r.x0, sx); r.x1 = Math.max(r.x1, sx); r.y0 = Math.min(r.y0, sy); r.y1 = Math.max(r.y1, sy)
  }
  return r
}

/** The box round a model whose layers are spread along the explode axis. */
export function stackBox(rest: Bounds, stack: Stack, parts: Record<string, PartValues>): Bounds {
  const min: Vec3 = [...rest.min], max: Vec3 = [...rest.max]
  const ax = stack.axis
  let lo = Infinity, hi = -Infinity
  for (const l of stack.layers) {
    const o = parts[l.members[0]!]?.offset[ax] ?? 0
    lo = Math.min(lo, l.lo + o); hi = Math.max(hi, l.hi + o)
  }
  if (lo <= hi) { min[ax] = Math.min(min[ax], lo); max[ax] = Math.max(max[ax], hi) }
  return { min, max }
}

const inside = (r: Region, g: Region, slack = 0.1): boolean => r.x0 >= g.x0 - slack && r.x1 <= g.x1 + slack && r.y0 >= g.y0 - slack && r.y1 <= g.y1 + slack
const overflow = (r: Region, g: Region): number => Math.max(0, g.x0 - r.x0) + Math.max(0, r.x1 - g.x1) + Math.max(0, g.y0 - r.y0) + Math.max(0, r.y1 - g.y1)

/**
 * When the framing has to get wider (or the model has to settle into a smaller place), the camera does it first: while the new text is
 * on screen (the middle of the move) the whole model stays inside what both the start and the target state leave free. It only applies
 * to a move between two states that show the whole model, and only pulls the camera out and sideways as far as needed, so it is
 * invisible where the plain move already keeps clear. The model is judged by a box: the rest bounds with the layers spread out.
 */
export function keepClear(cam: CameraFrame, parts: Record<string, PartValues>, stack: Stack, from: Frame, to: Frame, p: number, o: BlendOptions): CameraFrame {
  const aspect = o.aspect!
  const gate = smooth((p - 0.15) / 0.2) * (1 - smooth((p - 0.7) / 0.25))
  if (gate <= 0) return cam
  const a = regionOf(from.frame), b = regionOf(to.frame)
  const free: Region = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) }
  if (free.x1 - free.x0 < 0.2 || free.y1 - free.y0 < 0.2) return cam
  // Both ends must show the whole model inside their own free area, or there is nothing to keep (a close-up, say).
  const boxAt = (f: Frame) => stackBox(o.bounds, stack, f.parts)
  if (!inside(project(from.camera, boxAt(from), aspect), a) || !inside(project(to.camera, boxAt(to), aspect), b)) return cam
  const box = stackBox(o.bounds, stack, parts)
  let c = cam
  const need = overflow(project(c, box, aspect), free)
  if (need <= 1e-4) return cam
  for (let i = 0; i < 4; i++) {
    const r = project(c, box, aspect)
    // Too big for the free area: back off by the ratio.
    const k = Math.max(1, (r.x1 - r.x0) / (free.x1 - free.x0), (r.y1 - r.y0) / (free.y1 - free.y0))
    if (k > 1.0005) c = { ...c, dist: c.dist * k }
    // Then slide it into the area (shift is in units of half the picture's height at the target's distance).
    const q = project(c, box, aspect)
    const dx = q.x0 < free.x0 ? free.x0 - q.x0 : q.x1 > free.x1 ? free.x1 - q.x1 : 0
    const dy = q.y0 < free.y0 ? free.y0 - q.y0 : q.y1 > free.y1 ? free.y1 - q.y1 : 0
    if (dx === 0 && dy === 0 && k <= 1.0005) break
    c = { ...c, shift: [c.shift[0] - dx * aspect, c.shift[1] - dy] }
  }
  const w = gate * smooth(need / 0.12)
  return blendCamera(cam, c, w)
}

/**
 * The rule that keeps an exploding model honest: along the explode axis the order of the layers never changes and the gap between two
 * neighbours never gets smaller than the smaller of what it is at the start and at the end of the move (so a part never goes
 * through the one beside it, whatever the timing, and also after a move was interrupted half way). Parts that move up are lifted by the
 * ones below them, parts that move down are pushed down by the ones above them.
 */
export function separate(parts: Record<string, PartValues>, stack: Stack, from: Frame, to: Frame): void {
  const L = stack.layers
  const n = L.length
  if (n < 2) return
  const ax = stack.axis
  const at = (f: Record<string, PartValues>, k: number): number => f[L[k]!.members[0]!]?.offset[ax] ?? 0
  const sf = L.map((_, k) => at(from.parts, k))
  const st = L.map((_, k) => at(to.parts, k))
  const s = L.map((_, k) => at(parts, k))
  const gap = (k: number, o: number[]) => L[k + 1]!.lo + o[k + 1]! - (L[k]!.hi + o[k]!)
  const floor = L.slice(0, -1).map((_, k) => Math.min(gap(k, sf), gap(k, st)))
  const up = L.map((_, k) => sf[k]! + st[k]! >= -1e-9)
  for (let pass = 0; pass < n; pass++) {
    let moved = false
    for (let k = 1; k < n; k++) {
      if (!up[k]) continue
      const least = s[k - 1]! + L[k - 1]!.hi - L[k]!.lo + floor[k - 1]!
      if (s[k]! < least - 1e-12) { s[k] = least; moved = true }
    }
    for (let k = n - 2; k >= 0; k--) {
      if (up[k]) continue
      const most = s[k + 1]! + L[k + 1]!.lo - L[k]!.hi - floor[k]!
      if (s[k]! > most + 1e-12) { s[k] = most; moved = true }
    }
    if (!moved) break
  }
  for (let k = 0; k < n; k++) {
    const d = s[k]! - at(parts, k)
    if (d === 0) continue
    for (const m of L[k]!.members) {
      const v = parts[m]
      if (v) parts[m] = { ...v, offset: withAxis(v.offset, ax, v.offset[ax] + d) }
    }
    for (const [child, parent] of Object.entries(stack.follow)) {
      if (!L[k]!.members.includes(parent)) continue
      const v = parts[child]
      if (v) parts[child] = { ...v, offset: withAxis(v.offset, ax, v.offset[ax] + d) }
    }
  }
}
const withAxis = (o: Vec3, ax: number, value: number): Vec3 => { const r: Vec3 = [o[0], o[1], o[2]]; r[ax] = value; return r }

/** How long a move should take, in seconds: 2.2 to 3.2 (up to 4.4 for a dive across scales) depending on how far the camera turns and moves in and how far the parts travel. */
export function moveSeconds(from: Frame, to: Frame, bounds: Bounds): number {
  const c = cameraDistance(from.camera, to.camera)
  const size = Math.hypot(bounds.max[0] - bounds.min[0], bounds.max[1] - bounds.min[1], bounds.max[2] - bounds.min[2]) || 1
  let travel = 0
  for (const n of Object.keys(to.parts)) {
    const a = from.parts[n]?.offset ?? [0, 0, 0]
    const b = to.parts[n]!.offset
    travel = Math.max(travel, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / size)
  }
  const t = 2.2 + 0.7 * Math.min(1, c.angle / (Math.PI / 2)) + 0.25 * Math.min(1, c.zoom / 0.7) + 0.5 * Math.min(1, travel / 0.5)
  // A dive across scales (a whole pack down to one cell: the distance changes ten times over) is given more time, up to 4.4 s.
  const dive = Math.min(1, Math.max(0, c.zoom - 0.7) / 2)
  const extra = to.via ? { lift: 0.5, dive: 0.6, under: 1.1 }[to.via.kind] : 0 // a lift, a dive or an orbit takes longer than a straight move
  return Math.min(3.2 + 1.2 * dive + extra, Math.max(2.2, t + extra))
}

/** How far the camera turns (radians, the angle between the two directions it looks from) and zooms (natural log of the distance ratio). */
export function cameraDistance(a: CameraFrame, b: CameraFrame): { angle: number; zoom: number } {
  const da = (c: CameraFrame): Vec3 => [Math.cos(c.pitch) * Math.sin(c.yaw), Math.sin(c.pitch), Math.cos(c.pitch) * Math.cos(c.yaw)]
  const u = da(a), v = da(b)
  const dot = Math.min(1, Math.max(-1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))
  return { angle: Math.acos(dot), zoom: Math.abs(Math.log(b.dist / a.dist)) }
}

/** The camera as a point in a space where distances mean "how far it has moved": for working out its speed. */
export function cameraVector(c: CameraFrame, size: number): number[] {
  return [c.yaw, c.pitch, Math.log(c.dist), c.target[0] / size, c.target[1] / size, c.target[2] / size, c.shift[0], c.shift[1]]
}

function blendPart(a: PartValues, b: PartValues, t: number, show: number, ghost: number, heat: number): PartValues {
  return {
    offset: mix3(a.offset, b.offset, t),
    turn: mix3(a.turn, b.turn, t),
    scale: mix(a.scale, b.scale, t),
    show: mix(a.show, b.show, show),
    ghost: mix(a.ghost, b.ghost, ghost),
    heat: Number.isNaN(a.heat) ? b.heat : Number.isNaN(b.heat) ? a.heat : mix(a.heat, b.heat, heat),
    cut: show < 0.5 ? a.cut : b.cut,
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

/** The camera turns the short way round the model; the distance changes by equal ratios in equal time. */
export function blendCamera(a: CameraFrame, b: CameraFrame, t: number): CameraFrame {
  const dyaw = turnBetween(a.yaw, b.yaw)
  return {
    target: mix3(a.target, b.target, t),
    yaw: a.yaw + dyaw * t,
    pitch: mix(a.pitch, b.pitch, t),
    dist: Math.exp(mix(Math.log(a.dist), Math.log(b.dist), t)),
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

/** Named numbers move in a straight line; a name one side lacks is 0 there. */
function blendParams(a: Record<string, number> | undefined, b: Record<string, number> | undefined, t: number): { params?: Record<string, number> } {
  if (!a && !b) return {}
  const out: Record<string, number> = {}
  for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) out[k] = mix(a?.[k] ?? 0, b?.[k] ?? 0, t)
  return { params: out }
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
