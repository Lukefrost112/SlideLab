import { BufferGeometry, Float32BufferAttribute, Mesh, Object3D, ShapeUtils, Vector2, Vector3 } from 'three'
import type { Material } from 'three'
import { lathe, merge, roundedBox } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { defineRig } from '../rig/resolve.ts'
import type { PartMap, StateDef, Vec3 } from '../rig/types.ts'
import { bladeRow, loftSolid } from './blade.ts'
import { rotationArrow } from './turbine.ts'

// A centrifugal compressor on the x axis: the gas comes in along the axis at x < 0, is thrown outward by the impeller (blades swept back against the
// direction of rotation, +phi), slows down in a vaned diffuser between two walls, and is collected by a spiral volute that ends in a tangent pipe.
// Parts: Shaft, Impeller (Hub, Blades, Splitters), Shroud (front casing with the inlet), BackPlate, DiffuserVanes, Volute, Base. Metres.

export const COMPRESSOR = {
  hubNose: 0.03, // radius of the hub where the blades start
  eye: 0.07, // radius of the shroud there
  outlet: 0.15, // impeller radius
  length: 0.085, // axial length of the impeller passage
  width: 0.016, // passage width at the outlet
  diffuserOut: 0.26,
  voluteMax: 0.055,
  voluteStart: 0.03,
  wrap: 62, // degrees the blade wraps back between inlet and outlet
  blades: 10,
  splitters: 10,
  vanes: 13,
  clearance: 0.0015,
  floor: -0.43,
} as const
const C = COMPRESSOR
const smooth = (s: number): number => { const t = Math.min(1, Math.max(0, s)); return t * t * (3 - 2 * t) }

/** The hub contour at m (0 at the inlet, 1 at the outlet): axial at the start, radial at the end. Returns the point (x, r) and the unit tangent. */
export function hubPoint(m: number): { x: number; r: number; tx: number; tr: number } {
  const psi = (Math.PI / 2) * m
  const dx = C.length * Math.cos(psi), dr = (C.outlet - C.hubNose) * Math.sin(psi)
  const l = Math.hypot(dx, dr)
  return { x: C.length * Math.sin(psi), r: C.hubNose + (C.outlet - C.hubNose) * (1 - Math.cos(psi)), tx: dx / l, tr: dr / l }
}
/** The passage width at m: from the eye (hub to shroud) to the outlet width. */
export const passageWidth = (m: number): number => (C.eye - C.hubNose) + (C.width - (C.eye - C.hubNose)) * smooth(m)
/** The shroud contour: the hub contour moved by the passage width along the normal that points to the shroud side (-x at the outlet), plus `extra`. */
export function shroudPoint(m: number, extra = 0): { x: number; r: number } {
  const h = hubPoint(m), w = passageWidth(m) + extra
  return { x: h.x - h.tr * w, r: h.r + h.tx * w }
}
/** The angle of the blade at m, in radians: it wraps back (against +phi) as it goes outward. */
export const bladeAngle = (m: number): number => -((C.wrap * Math.PI) / 180) * m ** 1.4

const mesh = (name: string, g: BufferGeometry, m: Material): Mesh => { const o = new Mesh(g, m); o.name = name; return o }
const node = (name: string, ...children: Object3D[]): Object3D => { const o = new Object3D(); o.name = name; for (const c of children) o.add(c); return o }
const alongX = (g: BufferGeometry): BufferGeometry => g.rotateZ(-Math.PI / 2)

const mats = () => ({
  shroud: makeMaterial('painted', { color: '#8d9bad', roughness: 0.45, cap: '#5f7089' }),
  back: makeMaterial('painted', { color: '#7e8da1', roughness: 0.45, cap: '#5f7089' }),
  volute: makeMaterial('painted', { color: '#9aa7b8', roughness: 0.42, cap: '#5f7089' }),
  hub: makeMaterial('metal', { color: '#e0b258', roughness: 0.3, cap: '#c99a40' }),
  blade: makeMaterial('metal', { color: '#efc873', roughness: 0.26, cap: '#c99a40' }),
  vane: makeMaterial('metal', { color: '#8fa7c4', roughness: 0.3, cap: '#4d6382' }),
  shaft: makeMaterial('metal', { color: '#cdd2da', roughness: 0.22, cap: '#8f99a6' }),
  base: makeMaterial('painted', { color: '#343b47', roughness: 0.6, cap: '#8f99a6' }),
  arrow: makeMaterial('painted', { color: '#ffb000', roughness: 0.35, cap: '#ffb000' }),
})

/** One impeller blade (m0 = where it starts: 0 for a full blade, about 0.4 for a splitter) as a closed solid at phi = 0, tangential thickness `t`. */
function impellerBlade(m0: number, t: number): BufferGeometry {
  return loftSolid((u, v, w) => {
    const m = m0 + (1 - m0) * u
    const h = hubPoint(m), s = shroudPoint(m)
    const f = -0.05 + 1.05 * v // a little into the hub, so the blade stands on it
    const x = h.x + (s.x - h.x) * f, r = h.r + (s.r - h.r) * f
    const phi = bladeAngle(m) + ((w - 0.5) * t) / r
    return new Vector3(x, r * Math.cos(phi), r * Math.sin(phi))
  }, [24, 4, 2])
}

/** Offset a polyline of (r, x) points to the outside of the flow: along the normal (t_x, -t_r), `d` metres. */
function offset(pts: [number, number][], d: number): [number, number][] {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!
    const tr = b[0] - a[0], tx = b[1] - a[1], l = Math.hypot(tr, tx) || 1
    return [p[0] + (tx / l) * d, p[1] - (tr / l) * d]
  })
}

function shroudShell(): BufferGeometry {
  const La = C.length, xf = La - C.width - C.clearance
  const inner: [number, number][] = [[0.105, -0.15], [0.092, -0.12], [0.078, -0.07], [C.eye + C.clearance, -0.02]]
  for (let k = 0; k <= 20; k++) { const s = shroudPoint(k / 20, C.clearance); inner.push([s.r, s.x]) }
  inner.push([C.diffuserOut, xf], [C.diffuserOut + 0.03, xf])
  const outer = offset(inner, 0.014).reverse()
  const prof: [number, number][] = [...inner, ...outer, inner[0]!]
  const flange = alongX(lathe([[C.diffuserOut - 0.01, xf - 0.014], [C.diffuserOut + 0.045, xf - 0.014], [C.diffuserOut + 0.045, xf + 0.004], [C.diffuserOut - 0.01, xf + 0.004], [C.diffuserOut - 0.01, xf - 0.014]], 72))
  return merge(alongX(lathe(prof, 72)), flange)
}
function backShell(): BufferGeometry {
  const La = C.length, xb = La + C.clearance
  const poly: [number, number][] = [[0.03, La + 0.016], [C.outlet + 0.003, La + 0.016], [C.outlet + 0.003, xb], [C.diffuserOut + 0.02, xb], [C.diffuserOut + 0.02, La + 0.03], [0.07, La + 0.03], [0.07, La + 0.1], [0.03, La + 0.1], [0.03, La + 0.016]]
  return alongX(lathe(poly, 72))
}
function hubSolid(): BufferGeometry {
  const La = C.length
  const prof: [number, number][] = [[0, -0.022], [0.014, -0.019], [0.024, -0.01], [C.hubNose, 0]]
  for (let k = 1; k <= 20; k++) { const h = hubPoint(k / 20); prof.push([h.r, h.x]) }
  prof.push([C.outlet - 0.01, La + 0.014], [0.05, La + 0.03], [0, La + 0.03], [0, -0.022])
  return alongX(lathe(prof, 64))
}

/** The volute: a spiral of growing, slotted ring section round the axis (the slot faces the diffuser), closed by a tangent pipe that widens. */
function voluteBody(): BufferGeometry {
  const La = C.length
  const xc = La - C.width / 2 - C.clearance / 2 + 0.0005
  const wall = 0.008, gap = (44 * Math.PI) / 180, N = 72, K = 28
  const rho = (a: number) => Math.sqrt(C.voluteStart ** 2 + (C.voluteMax ** 2 - C.voluteStart ** 2) * (a / (2 * Math.PI)))
  const section = (a: number): [number, number][] => {
    const p = rho(a), rc = C.diffuserOut + p
    const out: [number, number][] = [], inn: [number, number][] = []
    for (let k = 0; k <= K; k++) {
      const t = gap / 2 + ((2 * Math.PI - gap) * k) / K
      out.push([xc + p * Math.sin(t), rc - p * Math.cos(t)])
      inn.push([xc + (p - wall) * Math.sin(t), rc - (p - wall) * Math.cos(t)])
    }
    return [...out, ...inn.reverse()]
  }
  const verts: Vector3[] = []
  for (let i = 0; i <= N; i++) {
    const a = (2 * Math.PI * i) / N
    for (const [x, r] of section(a)) verts.push(new Vector3(x, r * Math.cos(a), r * Math.sin(a)))
  }
  const R = 2 * (K + 1)
  const idx: number[] = []
  for (let i = 0; i < N; i++) for (let k = 0; k < R; k++) {
    const k2 = (k + 1) % R
    const a = i * R + k, b = i * R + k2, c = (i + 1) * R + k2, d = (i + 1) * R + k
    idx.push(a, b, c, a, c, d)
  }
  const capTris = (i: number, flip: boolean) => {
    const poly = section((2 * Math.PI * i) / N).map(([x, r]) => new Vector2(x, r))
    for (const [p, q, s] of ShapeUtils.triangulateShape(poly, [])) idx.push(...(flip ? [i * R + p!, i * R + s!, i * R + q!] : [i * R + p!, i * R + q!, i * R + s!]))
  }
  capTris(0, true); capTris(N, false)
  let vol = 0
  for (let i = 0; i < idx.length; i += 3) vol += verts[idx[i]!]!.dot(verts[idx[i + 1]!]!.clone().cross(verts[idx[i + 2]!]!)) / 6
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]!; idx[i + 1] = idx[i + 2]!; idx[i + 2] = t }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(verts.flatMap((v) => [v.x, v.y, v.z]), 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  // The tangent pipe the spiral ends in: it starts where the spiral stops (the plane z = 0, at the middle of the last section) and widens.
  const rEnd = C.diffuserOut + C.voluteMax
  const pipe = lathe([[C.voluteMax - wall, 0], [C.voluteMax, 0], [C.voluteMax * 1.28, 0.2], [C.voluteMax * 1.28 - wall, 0.2], [C.voluteMax - wall, 0]], 48).rotateX(Math.PI / 2).translate(xc, rEnd, 0)
  const flangeRing = lathe([[C.voluteMax * 1.28 - wall - 0.002, 0.2], [C.voluteMax * 1.28 + 0.018, 0.2], [C.voluteMax * 1.28 + 0.018, 0.22], [C.voluteMax * 1.28 - wall - 0.002, 0.22], [C.voluteMax * 1.28 - wall - 0.002, 0.2]], 48).rotateX(Math.PI / 2).translate(xc, rEnd, 0)
  return merge(g.toNonIndexed(), pipe, flangeRing)
}

/** Diffuser vanes: thin curved plates between the two walls, along a spiral that keeps the angle of the gas (angular momentum is conserved in the vaneless space), seen from the impeller. */
function diffuserVane(): BufferGeometry {
  const La = C.length, xf = La - C.width - C.clearance, xb = La + C.clearance
  const r0 = C.outlet * 1.12, r1 = C.diffuserOut * 0.985
  const tanA = 2.2 // the vane follows a spiral that turns 2.2 radians of arc per unit of ln r, toward +phi
  return loftSolid((u, v, w) => {
    const r = r0 * (r1 / r0) ** u
    const phi = tanA * Math.log(r / r0) * 0.55 + ((w - 0.5) * 0.004) / r
    const x = xf + (xb - xf) * (-0.02 + 1.04 * v)
    return new Vector3(x, r * Math.cos(phi), r * Math.sin(phi))
  }, [16, 2, 2])
}

export interface CompressorParams { splitters?: boolean }
export function compressorParts(): PartMap {
  return { shaft: 'Shaft', impeller: 'Impeller', shroud: 'Shroud', backPlate: 'BackPlate', vanes: 'DiffuserVanes', volute: 'Volute', base: 'Base', arrow: 'Arrow' }
}

/** The compressor as a node with named parts. */
export function buildCompressor(params: CompressorParams = {}): Object3D {
  const m = mats()
  const La = C.length
  const root = node('Compressor')
  const blade = (name: string, g: BufferGeometry, count: number, phase: number) => { const o = bladeRow(g, m.blade, count, 0, phase); o.name = name; return o }
  const children: Object3D[] = [mesh('Hub', hubSolid(), m.hub), blade('Blades', impellerBlade(0, 0.0035), C.blades, 0)]
  if (params.splitters !== false) children.push(blade('Splitters', impellerBlade(0.42, 0.0035), C.splitters, Math.PI / C.blades))
  root.add(node('Impeller', ...children))
  root.add(mesh('Shroud', shroudShell(), m.shroud), mesh('BackPlate', backShell(), m.back))
  const v = bladeRow(diffuserVane(), m.vane, C.vanes, 0, 0); v.name = 'DiffuserVanes'
  root.add(v, mesh('Volute', voluteBody(), m.volute))
  // Shaft: from the hub through the back plate to a coupling, on a bearing housing.
  root.add(mesh('Shaft', alongX(lathe([[0, La - 0.05], [0.025, La - 0.05], [0.025, La + 0.34], [0.045, La + 0.34], [0.045, La + 0.37], [0, La + 0.37]], 40)), m.shaft))
  const bx0 = -0.2, bx1 = La + 0.42
  root.add(mesh('Base', merge(
    roundedBox(bx1 - bx0, 0.04, 0.5, 0.006).translate((bx0 + bx1) / 2, C.floor - 0.02, 0),
    roundedBox(0.16, 0.07, 0.3, 0.004).translate(La - C.width / 2, C.floor + 0.035, 0),
    roundedBox(0.1, 0.4, 0.2, 0.004).translate(La + 0.29, C.floor + 0.2 - 0.0, 0),
  ), m.base))
  root.add(mesh('Arrow', rotationArrow(La + 0.2, 0.075), m.arrow))
  return root
}

// ---- the gas ----

export interface CompressorGas { t1: number; p1: number; pressureRatio?: number; efficiency?: number; gamma?: number }
/** Total temperature and pressure after the impeller (the work goes in there): T2/T1 = 1 + (pr^((g-1)/g) - 1) / efficiency. */
export function compressedState(g: CompressorGas): { t2: number; p2: number } {
  const gamma = g.gamma ?? 1.4, pr = g.pressureRatio ?? 3, eta = g.efficiency ?? 0.8
  return { t2: g.t1 * (1 + (pr ** ((gamma - 1) / gamma) - 1) / eta), p2: g.p1 * pr }
}

/**
 * Streamlines for `FlowPath`: in along the axis between hub and shroud, out through the impeller (the gas picks up swirl in the direction of rotation:
 * angular momentum grows with m), along the diffuser spiral, round the volute and out of the pipe. `temperature(u)`: 0 to 1 along the route, rising in the impeller.
 */
export function compressorStreamlines(gas: CompressorGas, opts: { fractions?: number[]; around?: number } = {}) {
  const La = C.length, xf = La - C.width - C.clearance, xb = La + C.clearance
  const { t2 } = compressedState(gas)
  const tanA2 = 2.4
  const fractions = opts.fractions ?? [0.3, 0.7], around = opts.around ?? 5
  const paths: Vec3[][] = []
  const tempAt: ((u: number) => number)[] = []
  for (const f of fractions) for (let j = 0; j < around; j++) {
    const phi0 = (j / around) * Math.PI * 2 + f
    const pts: Vec3[] = []
    let phi = phi0
    const put = (x: number, r: number) => pts.push([x, r * Math.cos(phi), r * Math.sin(phi)])
    // inlet duct
    for (let k = 0; k <= 8; k++) { const x = -0.12 + (0.12 * k) / 8; const h = hubPoint(0), s = shroudPoint(0); put(x, h.r + (s.r - h.r) * f) }
    // impeller: along the passage; the angle grows from 0 to the outlet angle
    let prev = hubPoint(0).r
    for (let k = 1; k <= 30; k++) {
      const m = k / 30, h = hubPoint(m), s = shroudPoint(m)
      const x = h.x + (s.x - h.x) * f, r = h.r + (s.r - h.r) * f
      phi += (tanA2 * smooth(m) * 0.5) * (r - prev) / r * 0.55 + 0.012 * m
      prev = r
      put(x, r)
    }
    // diffuser: the logarithmic spiral of constant angular momentum
    const x = xf + (xb - xf) * (0.25 + 0.5 * f)
    const r2 = C.outlet
    for (let k = 1; k <= 24; k++) { const r = r2 * (C.diffuserOut / r2) ** (k / 24); phi += (tanA2 * 0.55 * Math.log(C.diffuserOut / r2)) / 24; put(x, r) }
    // volute: the gas that joins at angle a0 runs on round the spiral to the pipe; the rest of the route is turned so that it is at a0 where it joins
    const xc = La - C.width / 2 - C.clearance / 2 + 0.0005
    const a0 = 0.1 + (0.86 * (j + f)) / (around + 1) * 2 * Math.PI * 0.5 + 0.0
    const shift = a0 - phi
    for (const p of pts) { const r = Math.hypot(p[1], p[2]), a = Math.atan2(p[2], p[1]) + shift; p[1] = r * Math.cos(a); p[2] = r * Math.sin(a) }
    const rho = (a: number) => Math.sqrt(C.voluteStart ** 2 + (C.voluteMax ** 2 - C.voluteStart ** 2) * (a / (2 * Math.PI)))
    const steps = 40
    for (let k = 1; k <= steps; k++) {
      const a = a0 + ((2 * Math.PI - a0) * k) / steps
      const r = C.diffuserOut + rho(a) * smooth(k / 6)
      pts.push([x + (xc - x) * smooth(k / 10), r * Math.cos(a), r * Math.sin(a)])
    }
    const yEnd = C.diffuserOut + C.voluteMax
    for (let k = 1; k <= 8; k++) pts.push([xc, yEnd, (0.2 * k) / 8])
    paths.push(pts)
    // The gas heats up where work goes in: most in the impeller (points 8 to 38), the rest in the diffuser (to point 62), where speed turns into pressure.
    const cum = [0]
    for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1]! + Math.hypot(pts[k]![0] - pts[k - 1]![0], pts[k]![1] - pts[k - 1]![1], pts[k]![2] - pts[k - 1]![2]))
    const u = (k: number) => cum[k]! / cum[cum.length - 1]!
    tempAt.push((v: number) => gas.t1 + (t2 - gas.t1) * (0.8 * smooth((v - u(8)) / (u(38) - u(8))) + 0.2 * smooth((v - u(38)) / (u(62) - u(38)))))
  }
  return { paths, temperature: (path: Vec3[]) => tempAt[paths.indexOf(path)]!, t2 }
}

// ---- the rig ----

export interface CompressorRigOptions { frame?: StateDef['frame']; turns?: number }

export function compressorRig(opts: CompressorRigOptions = {}) {
  const hero = { position: [0.2, 0.7, 2.6] as Vec3, target: [0.2, 0, 0] as Vec3, fov: 22 }
  const view = { fit: 'all' as const, from: 'hero', yaw: -36, pitch: 16, margin: 1.06 }
  const frame = opts.frame ? { frame: opts.frame } : {}
  const move: Record<string, Vec3> = { shroud: [-0.3, 0, 0], impeller: [-0.12, 0, 0], vanes: [0.07, 0, 0], volute: [0.2, 0, 0], backPlate: [0.34, 0, 0] }
  const cut = { normal: [0, 0, 1] as Vec3, at: 0, cap: 'solid' as const, except: ['shaft', 'impeller', 'arrow', 'base'] }
  const turn = { shaft: [360 * (opts.turns ?? 1), 0, 0] as Vec3, impeller: [360 * (opts.turns ?? 1), 0, 0] as Vec3 }
  return defineRig({
    parts: compressorParts(),
    cameras: { hero },
    states: {
      whole: { camera: view, hide: 'arrow', ...frame },
      apart: { camera: { ...view, margin: 1.02 }, move, hide: 'arrow', ...frame },
      cut: { camera: view, cut, hide: 'arrow', ...frame },
      running: { camera: view, cut, turn, ...frame },
    },
  })
}
