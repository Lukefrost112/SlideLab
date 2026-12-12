import { MAX_SPOTS } from './types.ts'
import type {
  Axis, CameraPath, CameraVia, FrameInsets, HeatField, Bounds, CameraFit, CameraFrame, CameraShot, CutFrame, ExplodeSpec, Frame, HeatFrame, NameList, PartInfo, PartValues, RigDef, StateDef, Stack, Vec3,
} from './types.ts'

// Pure: (rig, state names, part bounds) -> the flat numbers every part and the camera should have. Tweening is in tween.ts.

const AXES: Record<Axis, number> = { x: 0, y: 1, z: 2 }
const RAD = Math.PI / 180
const EPS = 1e-6

export interface ResolveInput {
  rig: RigDef
  states: string[]
  parts: PartInfo[]
  aspect: number // width / height of the picture
  fov?: number // default vertical field of view, degrees
  frame?: FrameInsets // the part of the picture the model may use
}

/** Size of the free region relative to the picture, and where its centre is (picture coordinates, -1 to 1, up positive). */
export function frameRegion(f: FrameInsets | undefined, aspect: number): { aspect: number; cx: number; cy: number; height: number } {
  const l = f?.left ?? 0, r = f?.right ?? 0, t = f?.top ?? 0, b = f?.bottom ?? 0
  if (l + r >= 0.9 || t + b >= 0.9) throw new Error('frame: left + right and top + bottom must each stay under 0.9 of the stage')
  return { aspect: (aspect * (1 - l - r)) / (1 - t - b), cx: l - r, cy: b - t, height: 1 - t - b }
}

function withFrame(c: CameraFrame, f: FrameInsets | undefined, aspect: number): CameraFrame {
  if (!f) return c
  const g = frameRegion(f, aspect)
  // A pan moves the camera, so the model moves the other way.
  return { ...c, shift: [c.shift[0] - g.cx * aspect, c.shift[1] - g.cy] }
}

export function defineRig<S extends string>(rig: RigDef<S>): RigDef<S> {
  if (Object.keys(rig.cameras).length === 0) throw new Error('defineRig: give it at least one camera (a named shot with position and target)')
  const cams = Object.keys(rig.cameras)
  for (const [name, s] of Object.entries(rig.states) as [string, StateDef][]) {
    const c = s.camera
    if (typeof c === 'string' && !cams.includes(c)) throw new Error(`defineRig: state "${name}" uses camera "${c}". Cameras: ${cams.join(', ')}`)
    if (c && typeof c === 'object' && c.from && !cams.includes(c.from)) throw new Error(`defineRig: state "${name}" camera.from is "${c.from}". Cameras: ${cams.join(', ')}`)
  }
  return rig
}

export function stateNames(rig: RigDef): string[] {
  return Object.keys(rig.states)
}

const list = (l: NameList | undefined): string[] => (l === undefined ? [] : Array.isArray(l) ? l : [l])

function check(names: string[], known: Set<string>, where: string): void {
  for (const n of names) {
    if (n !== '*' && !known.has(n)) throw new Error(`${where}: unknown part "${n}". Parts: ${[...known].join(', ')}`)
  }
}

export function neutralPart(): PartValues {
  return { offset: [0, 0, 0], turn: [0, 0, 0], scale: 1, show: 1, ghost: 0, heat: NaN, cut: 1, spin: { rpm: 0, axis: 'y' }, rank: 0 }
}

export function unionBounds(bs: Bounds[]): Bounds {
  const min: Vec3 = [Infinity, Infinity, Infinity]
  const max: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const b of bs) for (let i = 0; i < 3; i++) {
    min[i] = Math.min(min[i]!, b.min[i]!)
    max[i] = Math.max(max[i]!, b.max[i]!)
  }
  return { min, max }
}

const shift = (b: Bounds, o: Vec3): Bounds => ({ min: b.min.map((v, i) => v + o[i]!) as Vec3, max: b.max.map((v, i) => v + o[i]!) as Vec3 })
const centre = (b: Bounds): Vec3 => [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]

export function resolveState(input: ResolveInput): Frame {
  const { rig, parts } = input
  const known = new Set(parts.map((p) => p.name))
  const byName = new Map(parts.map((p) => [p.name, p]))
  const names = stateNames(rig)
  for (const s of input.states) {
    if (!names.includes(s)) throw new Error(`Unknown state "${s}". States: ${names.join(', ')}`)
  }
  const defs = input.states.map((s) => ({ name: s, def: rig.states[s]! }))

  const values: Record<string, PartValues> = {}
  for (const p of parts) values[p.name] = neutralPart()

  // Keys where a later state replaces an earlier one.
  const last = <K extends keyof StateDef>(k: K): StateDef[K] | undefined => {
    for (let i = defs.length - 1; i >= 0; i--) if (defs[i]!.def[k] !== undefined) return defs[i]!.def[k]
    return undefined
  }

  // Show, hide, ghost and focus apply in the order they are listed, so a later state can undo an earlier one.
  let focus: string[] = []
  for (const { name, def } of defs) {
    const where = `state "${name}"`
    const apply = (l: NameList | undefined, key: string, fn: (v: PartValues) => void) => {
      const n = list(l)
      check(n, known, `${where} ${key}`)
      for (const p of n === undefined ? [] : n.includes('*') ? parts.map((x) => x.name) : n) fn(values[p]!)
    }
    apply(def.show, 'show', (v) => { v.show = 1 })
    apply(def.hide, 'hide', (v) => { v.show = 0 })
    apply(def.ghost, 'ghost', (v) => { v.ghost = 1 })
    if (def.focus !== undefined) {
      focus = list(def.focus)
      check(focus, known, `${where} focus`)
      focus = focus.includes('*') ? parts.map((p) => p.name) : focus
      // What stays: the focused parts, what is nested in them, their family (all modules of "modules"), and what holds them (a module holds its cells).
      const keep = new Set<string>()
      const add = (n: string) => {
        if (keep.has(n)) return
        keep.add(n)
        const p = byName.get(n)!
        for (const q of parts) if (q.family === n || (p.family && q.name === p.family)) add(q.name)
      }
      for (const f of focus) {
        add(f)
        for (const d of descendants(parts, f)) add(d)
        for (let a = byName.get(f)?.parent ?? null; a; a = byName.get(a)?.parent ?? null) add(a)
      }
      for (const p of parts) if (!keep.has(p.name)) values[p.name]!.ghost = 1
      for (const f of focus) { values[f]!.ghost = 0; values[f]!.show = 1 }
    }
  }
  // Hiding or ghosting a part does the same to the parts nested inside it.
  for (const p of parts) {
    for (let a = p.parent; a; a = byName.get(a)?.parent ?? null) {
      const pv = values[a]!
      values[p.name]!.show *= pv.show
      values[p.name]!.ghost = Math.max(values[p.name]!.ghost, pv.ghost)
    }
  }

  // Moves, turns, scales, spin, joints.
  for (const { name, def } of defs) {
    const where = `state "${name}"`
    for (const [k, v] of Object.entries(def.move ?? {})) { check([k], known, `${where} move`); add3(values[k]!.offset, v) }
    for (const [k, v] of Object.entries(def.turn ?? {})) { check([k], known, `${where} turn`); add3(values[k]!.turn, v.map((d) => d * RAD) as Vec3) }
    for (const [k, v] of Object.entries(def.scale ?? {})) { check([k], known, `${where} scale`); values[k]!.scale *= v }
    for (const [k, v] of Object.entries(def.spin ?? {})) { check([k], known, `${where} spin`); values[k]!.spin = { rpm: v.rpm, axis: v.axis ?? 'y' } }
    for (const [k, t] of Object.entries(def.joint ?? {})) {
      const j = rig.joints?.[k]
      if (!j) throw new Error(`${where} joint: unknown joint "${k}". Joints: ${Object.keys(rig.joints ?? {}).join(', ') || '(none)'}`)
      check([j.part], known, `joint "${k}"`)
      const amount = j.range[0] + (j.range[1] - j.range[0]) * t
      if (j.kind === 'slide') add3(values[j.part]!.offset, j.axis.map((c) => c * amount) as Vec3)
      else add3(values[j.part]!.turn, j.axis.map((c) => c * amount * RAD) as Vec3)
    }
  }

  // Explode.
  const ex = last('explode')
  const stack = ex ? explode(ex, parts, values, `state "${input.states.join('+')}" explode`) : undefined

  // Section cut.
  const cutSpec = last('cut')
  let cut: CutFrame = { active: false, normal: [0, 1, 0], at: NaN, cap: 'solid' }
  if (cutSpec) {
    const except = cutSpec.except ?? []
    check(except, known, 'cut except')
    const keep = new Set(except.flatMap((e) => [e, ...descendants(parts, e)]))
    for (const p of parts) if (keep.has(p.name)) values[p.name]!.cut = 0
    cut = { active: true, normal: normalise(cutSpec.normal), at: cutSpec.at, cap: cutSpec.cap ?? 'solid' }
  }

  // Heat.
  const heatSpec = last('heat')
  let heat: HeatFrame = { amount: 0, range: [0, 1], ramp: 'thermal', field: emptyField() }
  if (heatSpec) {
    for (const [k, v] of Object.entries(heatSpec.parts ?? {})) { check([k], known, 'heat parts'); values[k]!.heat = v }
    if ((heatSpec.field?.spots?.length ?? 0) > MAX_SPOTS) throw new Error(`heat field: at most ${MAX_SPOTS} spots (got ${heatSpec.field!.spots!.length})`)
    heat = { amount: 1, range: heatSpec.range, ramp: heatSpec.ramp ?? 'thermal', field: fullField(heatSpec.field) }
  }

  // Numbers for materials: every state's, later ones replace earlier ones.
  const params: Record<string, number> = {}
  for (const { def } of defs) Object.assign(params, def.params)

  // Camera, last because it frames what the parts now are.
  const camRef = last('camera') ?? (focus.length > 0 ? ({ fit: focus } satisfies CameraFit) : rig.cameras.hero ? 'hero' : Object.keys(rig.cameras)[0]!)
  const frame: FrameInsets | undefined = input.frame || last('frame') ? { ...input.frame, ...last('frame') } : undefined
  const camera = resolveCamera(camRef, { ...input, frame }, values)
  const viaSpec = last('via')
  const via = viaSpec ? normaliseVia(viaSpec) : undefined

  return { parts: values, camera, cut, heat, guides: ex && ex.guides !== false ? 1 : 0, stagger: Math.min(0.8, Math.max(0, ex?.stagger ?? 0)), ...(stack ? { stack } : {}), ...(frame ? { frame } : {}), ...(Object.keys(params).length ? { params } : {}), ...(via ? { via } : {}) }
}

const DEG = Math.PI / 180
function normaliseVia(v: CameraPath): CameraVia {
  const o = typeof v === 'string' ? { kind: v } : v
  if (!['lift', 'dive', 'under'].includes(o.kind)) throw new Error(`via must be lift, dive or under, not "${String(o.kind)}"`)
  const dflt = { lift: 34, dive: 30, under: 28 }[o.kind]
  return { kind: o.kind, amount: (o.amount ?? dflt) * DEG, turn: (('turn' in o ? o.turn : undefined) ?? 360) * DEG }
}

function add3(a: Vec3, b: Vec3): void {
  a[0] += b[0]; a[1] += b[1]; a[2] += b[2]
}

export const normalise = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

function descendants(parts: PartInfo[], name: string): string[] {
  const out: string[] = []
  for (const p of parts) for (let a = p.parent; a; a = parts.find((x) => x.name === a)?.parent ?? null) if (a === name) { out.push(p.name); break }
  return out
}

export function emptyField(): Required<HeatField> {
  return { base: 0, axis: { dir: [0, 1, 0], from: 0, to: 1, low: 0, high: 0 }, spots: [] }
}
export function fullField(f: HeatField | undefined): Required<HeatField> {
  const e = emptyField()
  return { base: f?.base ?? 0, axis: f?.axis ?? e.axis, spots: f?.spots ?? [] }
}

// ---- explode ----

/** Parts that move together as a layer: they overlap along the axis but sit side by side, so they never need to pass each other. */
export function explode(spec: ExplodeSpec, parts: PartInfo[], values: Record<string, PartValues>, where: string): Stack {
  const ax = AXES[spec.axis ?? 'y']
  if (ax === undefined) throw new Error(`${where}: axis must be x, y or z`)
  const gap = spec.gap ?? 0.1
  const known = new Set(parts.map((p) => p.name))
  const follow = spec.follow ?? {}
  check(Object.keys(follow), known, `${where} follow`)
  check(Object.values(follow), known, `${where} follow`)
  const chosen = spec.parts ?? parts.filter((p) => p.parent === null && !p.family && !(p.name in follow)).map((p) => p.name)
  check(chosen, known, `${where} parts`)
  check(spec.order ?? [], known, `${where} order`)
  check(Object.keys(spec.offsets ?? {}), known, `${where} offsets`)
  const infos = chosen.map((n) => parts.find((p) => p.name === n)!)
  const order = spec.order
  // Parts are stacked by their lowest point: a box that holds other parts comes before them, not between them.
  const centreOn = (p: PartInfo) => p.bounds.min[ax]! + (p.bounds.max[ax]! - p.bounds.min[ax]!) * 1e-3
  const sorted = [...infos].sort((a, b) => {
    const ia = order?.indexOf(a.name) ?? -1
    const ib = order?.indexOf(b.name) ?? -1
    if (ia >= 0 && ib >= 0) return ia - ib
    return centreOn(a) - centreOn(b)
  })

  interface Layer { members: PartInfo[]; lo: number; hi: number }
  const layers: Layer[] = []
  const lateral = [0, 1, 2].filter((i) => i !== ax)
  const apart = (a: Bounds, b: Bounds) => lateral.some((i) => a.max[i]! <= b.min[i]! + EPS || b.max[i]! <= a.min[i]! + EPS)
  for (const p of sorted) {
    const lo = p.bounds.min[ax]!
    const hi = p.bounds.max[ax]!
    const top = layers[layers.length - 1]
    if (top && lo < top.hi - 1e-4 && top.members.every((m) => apart(m.bounds, p.bounds))) {
      top.members.push(p)
      top.lo = Math.min(top.lo, lo)
      top.hi = Math.max(top.hi, hi)
    } else layers.push({ members: [p], lo, hi })
  }

  const all = unionBounds(infos.map((p) => p.bounds))
  const mid = centre(all)
  let prevHi = NaN
  layers.forEach((layer, k) => {
    let shiftBy = 0
    if (k > 0) shiftBy = Math.max(0, prevHi + gap - layer.lo)
    prevHi = layer.hi + shiftBy
    for (const m of layer.members) {
      const v = values[m.name]!
      v.offset[ax]! += shiftBy
      v.rank = layers.length > 1 ? k / (layers.length - 1) : 0
      if (spec.radial) {
        const c = centre(m.bounds)
        for (const i of lateral) v.offset[i]! += (c[i]! - mid[i]!) * spec.radial
      }
    }
  })
  for (const [n, o] of Object.entries(spec.offsets ?? {})) add3(values[n]!.offset, o)
  for (const [child, parent] of Object.entries(follow)) {
    add3(values[child]!.offset, values[parent]!.offset)
    values[child]!.rank = values[parent]!.rank
  }
  return { axis: ax as 0 | 1 | 2, layers: layers.map((l) => ({ members: l.members.map((m) => m.name), lo: l.lo, hi: l.hi })), follow: { ...follow } }
}

// ---- camera ----

export function shotToFrame(s: CameraShot, fov: number): CameraFrame {
  const d: Vec3 = [s.position[0] - s.target[0], s.position[1] - s.target[1], s.position[2] - s.target[2]]
  const dist = Math.hypot(...d)
  return { target: [...s.target], yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(d[1] / (dist || 1)), dist, fov: s.fov ?? fov, shift: [0, 0] }
}

export function cameraPosition(c: CameraFrame): Vec3 {
  const cp = Math.cos(c.pitch)
  const dir: Vec3 = [cp * Math.sin(c.yaw), Math.sin(c.pitch), cp * Math.cos(c.yaw)]
  const { right, up } = basis(c)
  const h = c.dist * Math.tan((c.fov * RAD) / 2)
  const pan: Vec3 = [0, 1, 2].map((i) => right[i]! * c.shift[0] * h + up[i]! * c.shift[1] * h) as Vec3
  // A shift moves camera and target together (a pan), so the model slides across the frame without turning.
  return [c.target[0] + pan[0] + dir[0] * c.dist, c.target[1] + pan[1] + dir[1] * c.dist, c.target[2] + pan[2] + dir[2] * c.dist]
}
export function cameraTarget(c: CameraFrame): Vec3 {
  const { right, up } = basis(c)
  const h = c.dist * Math.tan((c.fov * RAD) / 2)
  return [0, 1, 2].map((i) => c.target[i]! + right[i]! * c.shift[0] * h + up[i]! * c.shift[1] * h) as Vec3
}

/** Right, up and "toward the camera" for a yaw and pitch. */
export function basis(c: { yaw: number; pitch: number }): { right: Vec3; up: Vec3; back: Vec3 } {
  const cp = Math.cos(c.pitch)
  const back: Vec3 = [cp * Math.sin(c.yaw), Math.sin(c.pitch), cp * Math.cos(c.yaw)]
  const right: Vec3 = [Math.cos(c.yaw), 0, -Math.sin(c.yaw)]
  const up: Vec3 = [-Math.sin(c.pitch) * Math.sin(c.yaw), cp, -Math.sin(c.pitch) * Math.cos(c.yaw)]
  return { right, up, back }
}

function resolveCamera(ref: NonNullable<StateDef['camera']>, input: ResolveInput, values: Record<string, PartValues>): CameraFrame {
  const { rig, parts } = input
  const fov = input.fov ?? 35
  const defaultShot = rig.cameras.hero ?? Object.values(rig.cameras)[0]!
  if (typeof ref === 'string') {
    const s = rig.cameras[ref]
    if (!s) throw new Error(`Unknown camera "${ref}". Cameras: ${Object.keys(rig.cameras).join(', ')}`)
    return withFrame(shotToFrame(s, fov), input.frame, input.aspect)
  }
  const fromShot = ref.from ? rig.cameras[ref.from] : defaultShot
  if (!fromShot) throw new Error(`camera.from "${ref.from}" is not a camera. Cameras: ${Object.keys(rig.cameras).join(', ')}`)
  const base = shotToFrame(fromShot, fov)
  const region = frameRegion(input.frame, input.aspect)
  const yaw = ref.yaw !== undefined ? ref.yaw * RAD : base.yaw
  const pitch = ref.pitch !== undefined ? ref.pitch * RAD : base.pitch
  const wanted = ref.fit === 'all' ? parts.filter((p) => p.parent === null && !p.family).map((p) => p.name) : list(ref.fit)
  check(wanted, new Set(parts.map((p) => p.name)), 'camera fit')
  const boxes = wanted
    .filter((n) => values[n]!.show > 0.01)
    .map((n) => shift(parts.find((p) => p.name === n)!.bounds, values[n]!.offset))
  if (ref.box) boxes.splice(0, boxes.length, { min: [...ref.box[0]] as Vec3, max: [...ref.box[1]] as Vec3 })
  if (boxes.length === 0) return withFrame(base, input.frame, input.aspect)
  const own = ref.shift ?? [0, 0]
  return withFrame(fitBox(unionBounds(boxes), { yaw, pitch, fov: base.fov, aspect: region.aspect, height: region.height, margin: ref.margin ?? 1.12, shift: own }), input.frame, input.aspect)
}

/** The camera distance and target that put a box in the middle of the frame with a margin, looking from yaw and pitch. */
export function fitBox(b: Bounds, o: { yaw: number; pitch: number; fov: number; aspect: number; height?: number; margin: number; shift: [number, number] }): CameraFrame {
  const { right, up, back } = basis(o)
  // The free region is a part of the picture's height: the vertical half-angle that is left is that part of the full one.
  const tanV = Math.tan((o.fov * RAD) / 2) * (o.height ?? 1)
  const tanH = tanV * o.aspect
  const c = centre(b)
  const corners: Vec3[] = []
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) corners.push([x - c[0], y - c[1], z - c[2]])
  const dot = (a: Vec3, v: Vec3) => a[0] * v[0] + a[1] * v[1] + a[2] * v[2]
  let target = c
  let dist = 1
  for (let pass = 0; pass < 4; pass++) {
    const rel = corners.map((k) => k.map((v, i) => v + c[i]! - target[i]!) as Vec3)
    // Smallest distance with every corner inside the frame (margin scales the sideways extent), then re-centre on what is actually seen.
    dist = 0
    for (const k of rel) dist = Math.max(dist, dot(k, back) + (Math.abs(dot(k, right)) * o.margin) / tanH, dot(k, back) + (Math.abs(dot(k, up)) * o.margin) / tanV)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const k of rel) {
      const depth = dist - dot(k, back)
      const sx = dot(k, right) / depth
      const sy = dot(k, up) / depth
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy)
    }
    const dx = ((x0 + x1) / 2) * dist
    const dy = ((y0 + y1) / 2) * dist
    target = [0, 1, 2].map((i) => target[i]! + right[i]! * dx + up[i]! * dy) as Vec3
  }
  return { target, yaw: o.yaw, pitch: o.pitch, dist, fov: o.fov, shift: o.shift }
}

/** How far along a plane normal the model reaches: where a section plane sits when it cuts nothing. */
export function farAlong(normal: Vec3, b: Bounds): number {
  let m = -Infinity
  for (const x of [b.min[0], b.max[0]]) for (const y of [b.min[1], b.max[1]]) for (const z of [b.min[2], b.max[2]]) m = Math.max(m, x * normal[0] + y * normal[1] + z * normal[2])
  return m + 1e-3
}
