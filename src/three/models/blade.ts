import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Quaternion, ShapeUtils, Vector2, Vector3 } from 'three'
import type { Material } from 'three'
import { merge } from '../blocks.ts'

// Turbine blades and vanes: a cambered, tapered-free aerofoil section lofted along the radius, twisted the way the velocity triangles ask.
// Axis of the machine: x. A blade stands on the radial line through +y at its root; rotating it about x by an angle phi (right hand: +y turns toward +z)
// puts it at phi. The direction of rotation is +phi. All angles are degrees from the axis, positive toward +phi (the direction the rotor turns).

const RAD = Math.PI / 180

/** The velocity triangle of one stage at its mean radius; the numbers at other radii follow from free-vortex flow (swirl times radius is constant). */
export interface FlowTriangle {
  /** Mean radius of the blade rows (m). */
  rm: number
  /** Angle of the gas leaving the stator (degrees from the axis, toward the direction of rotation). */
  alpha: number
  /** Blade speed at the mean radius over the axial speed of the gas. */
  speed: number
  /** Swirl (tangential over axial speed) of the gas leaving the rotor; negative: against the rotation. */
  exitSwirl: number
}
export const defaultTriangle = { alpha: 60, speed: 1.1, exitSwirl: -0.3 } as const

export interface BladeAngles { inlet: number; outlet: number }

/** A stator vane turns the gas from where it came (the last rotor's exit swirl, or axial for the first row) to `alpha`, toward the direction of rotation. */
export function statorAngles(t: FlowTriangle, r: number, first: boolean): BladeAngles {
  return { inlet: first ? 0 : Math.atan((t.exitSwirl * t.rm) / r) / RAD, outlet: Math.atan(Math.tan(t.alpha * RAD) * (t.rm / r)) / RAD }
}
/** A rotor blade takes the gas as it arrives relative to the moving blade (swirl minus blade speed) and sends it out against the direction of rotation. */
export function rotorAngles(t: FlowTriangle, r: number): BladeAngles {
  const u = t.speed * (r / t.rm)
  return {
    inlet: Math.atan(Math.tan(t.alpha * RAD) * (t.rm / r) - u) / RAD,
    outlet: Math.atan(t.exitSwirl * (t.rm / r) - u) / RAD,
  }
}
/** Work per unit mass, in units of the axial speed squared, from the blade angles at radius r (Euler's turbine equation: U times the change of swirl). Same at every radius. */
export function bladeWork(t: FlowTriangle, r: number): number {
  const { inlet, outlet } = rotorAngles(t, r)
  const u = t.speed * (r / t.rm)
  return u * (Math.tan(inlet * RAD) - Math.tan(outlet * RAD))
}

export interface SectionSpec {
  /** Direction of the mean line at the leading and trailing edge (degrees from the axis, + toward the rotation). */
  inlet: number
  outlet: number
  /** Axial chord (m) and thickness as a fraction of the length of the mean line. */
  chord: number
  thickness: number
}
export interface Outline { x: number[]; t: number[]; /** index of the leading edge (0) and the trailing edge */ trailing: number }

/** The closed outline of one section in (axial x, tangential t) metres, starting at the leading edge, up the suction side... to the trailing edge and back. Stacked on the point at 40 percent of the mean line. */
export function sectionOutline(spec: SectionSpec, n = 14): Outline {
  const a = spec.inlet * RAD, b = (spec.outlet - spec.inlet) * RAD
  const ix = (s: number) => (Math.abs(b) < 1e-6 ? Math.cos(a) * s : (Math.sin(a + b * s) - Math.sin(a)) / b)
  const it = (s: number) => (Math.abs(b) < 1e-6 ? Math.sin(a) * s : (Math.cos(a) - Math.cos(a + b * s)) / b)
  const arc = spec.chord / ix(1) // length of the mean line
  const ref = { x: ix(0.4) * arc, t: it(0.4) * arc }
  const half = (s: number) => 5 * spec.thickness * arc * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1015 * s ** 4)
  const at = (s: number, side: number) => {
    const th = a + b * s
    const x = ix(s) * arc, t = it(s) * arc
    const h = side * half(s)
    return [x - ref.x - Math.sin(th) * h, t - ref.t + Math.cos(th) * h] as const // the normal of the mean line, rotated 90 degrees toward +t
  }
  const ss = (i: number) => (1 - Math.cos((Math.PI * i) / n)) / 2
  const pts: (readonly [number, number])[] = [at(0, 0)]
  for (let i = 1; i < n; i++) pts.push(at(ss(i), +1))
  pts.push(at(1, 0))
  const trailing = pts.length - 1
  for (let i = n - 1; i >= 1; i--) pts.push(at(ss(i), -1))
  return { x: pts.map((p) => p[0]), t: pts.map((p) => p[1]), trailing }
}

export interface BladeSpec {
  rRoot: number
  rTip: number
  /** Blade angles at a radius. */
  angles: (r: number) => BladeAngles
  chord: number
  thickness: number
  /** Sections along the span (default 6). */
  stations?: number
  /** Points on each side of a section (default 14). */
  points?: number
}

/** A closed solid blade standing on +y with its stacking line on the radial line through y. Positioned at x = 0. Sections lie on cylinders, so the blade follows the round flow path. */
export function bladeGeometry(spec: BladeSpec): BufferGeometry {
  const M = spec.stations ?? 6
  const verts: Vector3[] = []
  const flat: Vector2[][] = []
  for (let j = 0; j < M; j++) {
    const r = spec.rRoot + ((spec.rTip - spec.rRoot) * j) / (M - 1)
    const o = sectionOutline({ ...spec.angles(r), chord: spec.chord, thickness: spec.thickness }, spec.points ?? 14)
    flat.push(o.x.map((x, k) => new Vector2(x, o.t[k]!)))
    o.x.forEach((x, k) => { const phi = o.t[k]! / r; verts.push(new Vector3(x, r * Math.cos(phi), r * Math.sin(phi))) })
  }
  const K = flat[0]!.length
  const side: number[] = []
  for (let j = 0; j < M - 1; j++) for (let k = 0; k < K; k++) {
    const k2 = (k + 1) % K
    const a = j * K + k, b = j * K + k2, c = (j + 1) * K + k2, d = (j + 1) * K + k
    side.push(a, b, c, a, c, d)
  }
  const caps: number[] = []
  for (const [j, flip] of [[0, true], [M - 1, false]] as const) {
    for (const [p, q, r] of ShapeUtils.triangulateShape(flat[j]!, [])) {
      caps.push(...(flip ? [j * K + p!, j * K + r!, j * K + q!] : [j * K + p!, j * K + q!, j * K + r!]))
    }
  }
  // Wind everything outward: flip all if the volume is negative.
  let vol = 0
  const all = [...side, ...caps]
  for (let i = 0; i < all.length; i += 3) vol += verts[all[i]!]!.dot(verts[all[i + 1]!]!.clone().cross(verts[all[i + 2]!]!)) / 6
  if (vol < 0) for (const arr of [side, caps]) for (let i = 0; i < arr.length; i += 3) { const t = arr[i + 1]!; arr[i + 1] = arr[i + 2]!; arr[i + 2] = t }
  const position = new Float32BufferAttribute(verts.flatMap((v) => [v.x, v.y, v.z]), 3)
  const sides = new BufferGeometry()
  sides.setAttribute('position', position)
  sides.setIndex(side)
  sides.computeVertexNormals() // smooth along the blade: the vertices are shared
  const ends = new BufferGeometry()
  ends.setAttribute('position', new Float32BufferAttribute(caps.flatMap((i) => [verts[i]!.x, verts[i]!.y, verts[i]!.z]), 3))
  ends.computeVertexNormals() // flat
  return merge(sides.toNonIndexed(), ends)
}

/** `count` copies of one blade round the axis, the first at angle `phase` (radians), the whole row centred on axial position x. One draw call. */
export function bladeRow(geometry: BufferGeometry, material: Material, count: number, x: number, phase = 0): InstancedMesh {
  const m = new InstancedMesh(geometry, material, count)
  const q = new Quaternion(), axis = new Vector3(1, 0, 0), one = new Vector3(1, 1, 1)
  for (let i = 0; i < count; i++) m.setMatrixAt(i, new Matrix4().compose(new Vector3(x, 0, 0), q.setFromAxisAngle(axis, phase + (i / count) * Math.PI * 2), one))
  m.instanceMatrix.needsUpdate = true
  return m
}

/**
 * A closed solid from a map of the unit cube: P(u, v, w) for u, v, w in 0..1. The six faces are built from the map, so the surfaces of a thin curved plate
 * (a compressor blade: u along the blade, v across the passage, w through the thickness) share their edges exactly, and each face is wound outward.
 * `n` is the number of cells along u, v and w.
 */
export function loftSolid(P: (u: number, v: number, w: number) => Vector3, n: [number, number, number]): BufferGeometry {
  const faces: BufferGeometry[] = []
  for (let axis = 0 as 0 | 1 | 2; axis < 3; axis++) for (const side of [0, 1] as const) {
    const o: [number, number] = [(axis + 1) % 3, (axis + 2) % 3]
    const at = (p: number, q: number, a: number = side): Vector3 => {
      const t: [number, number, number] = [0, 0, 0]
      t[axis] = a; t[o[0]] = p; t[o[1]] = q
      return P(t[0], t[1], t[2])
    }
    const np = n[o[0]]!, nq = n[o[1]]!
    const pos: number[] = []
    for (let i = 0; i <= np; i++) for (let j = 0; j <= nq; j++) { const v = at(i / np, j / nq); pos.push(v.x, v.y, v.z) }
    const e = 1e-3
    const dp = at(0.5 + e, 0.5).sub(at(0.5 - e, 0.5)), dq = at(0.5, 0.5 + e).sub(at(0.5, 0.5 - e))
    const out = side === 1 ? at(0.5, 0.5, 1).sub(at(0.5, 0.5, 1 - e)) : at(0.5, 0.5, 0).sub(at(0.5, 0.5, e))
    const flip = dp.cross(dq).dot(out) < 0
    const idx: number[] = []
    for (let i = 0; i < np; i++) for (let j = 0; j < nq; j++) {
      const a = i * (nq + 1) + j, b = (i + 1) * (nq + 1) + j, c = (i + 1) * (nq + 1) + j + 1, d = i * (nq + 1) + j + 1
      idx.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]))
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    g.computeVertexNormals()
    faces.push(g.toNonIndexed())
  }
  return merge(...faces)
}

/** The same solid as `bladeRow` for any geometry: `count` copies round the x axis at axial offset x, optionally with a different start angle. */
export const turnedCopies = bladeRow
