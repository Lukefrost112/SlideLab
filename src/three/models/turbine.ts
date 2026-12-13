import { BufferGeometry, Mesh, Object3D } from 'three'
import type { Material } from 'three'
import { lathe, merge, roundedBox, sleeve, tube } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { defineRig } from '../rig/resolve.ts'
import type { PartMap, StateDef, Vec3 } from '../rig/types.ts'
import { bladeGeometry, bladeRow, defaultTriangle, rotorAngles, statorAngles } from './blade.ts'
import type { FlowTriangle } from './blade.ts'

// An axial turbine on the x axis: the gas comes in at x = 0 and leaves at x = length. Metres, y up, the shaft turns toward +phi (+y turns toward +z).
// Each stage is a ring of fixed vanes (stator) that turns the gas toward the direction of rotation, then a disc of moving blades (rotor) that
// takes the swirl out of it again and is pushed round by that. The casing grows stage by stage because the gas expands.
// Parts: Shaft, Rotor_k (Disc_k + Blades_k), Stator_k (Diaphragm_k + Vanes_k), CasingIn, Casing_k, CasingOut, Bearings.

export interface StageLayout {
  index: number
  /** Axial extent of the casing of this stage. */
  x0: number
  x1: number
  statorX: number
  rotorX: number
  /** Radius of the blade tips, the hub and the inside of the casing. */
  tip: number
  hub: number
  casing: number
  vanes: number
  blades: number
  statorChord: number
  rotorChord: number
}
export interface TurbineLayout {
  shaft: number
  stages: StageLayout[]
  length: number
  floor: number
  wall: number
  flange: number
}
const WALL = 0.012
const FLANGE_W = 0.02
const FLANGE_R = 0.032

export function turbineLayout(stages = 3): TurbineLayout {
  const out: StageLayout[] = []
  let x = 0
  for (let k = 0; k < stages; k++) {
    const w = 0.21 + 0.03 * k
    const tip = 0.215 + 0.028 * k
    out.push({
      index: k, x0: x, x1: x + w, statorX: x + 0.065, rotorX: x + 0.15, tip, hub: 0.15, casing: tip + 0.004,
      vanes: 24 + 2 * k, blades: 22 + 2 * k, statorChord: 0.05 + 0.004 * k, rotorChord: 0.056 + 0.004 * k,
    })
    x += w
  }
  return { shaft: 0.05, stages: out, length: x, floor: -0.42, wall: WALL, flange: FLANGE_W }
}

/** The velocity triangle of a stage at its mean radius. */
export const stageTriangle = (s: StageLayout, t: Partial<FlowTriangle> = {}): FlowTriangle => ({ rm: (s.hub + s.tip) / 2, ...defaultTriangle, ...t })

export function turbineParts(): PartMap {
  return {
    shaft: 'Shaft', rotors: { each: 'Rotor_*' }, stators: { each: 'Stator_*' }, casingIn: 'CasingIn', casing: { each: 'Casing_*' }, casingOut: 'CasingOut', bearings: 'Bearings', base: 'Base', arrow: 'Arrow',
  }
}

const mesh = (name: string, g: BufferGeometry, m: Material): Mesh => { const o = new Mesh(g, m); o.name = name; return o }
const node = (name: string, ...children: Object3D[]): Object3D => { const o = new Object3D(); o.name = name; for (const c of children) o.add(c); return o }
/** A body made along y becomes one along x. */
const alongX = (g: BufferGeometry): BufferGeometry => g.rotateZ(-Math.PI / 2)

const mats = () => ({
  casing: makeMaterial('painted', { color: '#8d9bad', roughness: 0.45, cap: '#5f7089' }),
  flange: makeMaterial('painted', { color: '#7e8da1', roughness: 0.4, cap: '#5f7089' }),
  shaft: makeMaterial('metal', { color: '#cdd2da', roughness: 0.22, cap: '#8f99a6' }),
  rotor: makeMaterial('metal', { color: '#e0b258', roughness: 0.3, cap: '#c99a40' }),
  blade: makeMaterial('metal', { color: '#efc873', roughness: 0.26, cap: '#c99a40' }),
  stator: makeMaterial('metal', { color: '#6f87a6', roughness: 0.36, cap: '#4d6382' }),
  vane: makeMaterial('metal', { color: '#8fa7c4', roughness: 0.3, cap: '#4d6382' }),
  bearing: makeMaterial('painted', { color: '#59626f', roughness: 0.5, cap: '#8f99a6' }),
  base: makeMaterial('painted', { color: '#343b47', roughness: 0.6, cap: '#8f99a6' }),
  arrow: makeMaterial('painted', { color: '#ffb000', roughness: 0.35, cap: '#ffb000' }),
})

/** Casing between x0 and x1: a shell whose bore changes linearly from rA to rB, with a flange at each end and a foot to the floor. */
function casingShell(x0: number, x1: number, rA: number, rB: number, floor: number, foot: boolean): BufferGeometry {
  const f = FLANGE_W
  const bore = (x: number) => rA + ((rB - rA) * (x - x0)) / (x1 - x0)
  const xa = x0 + f, xb = x1 - f
  const n = 8
  const xs = Array.from({ length: n + 1 }, (_, i) => xa + ((xb - xa) * i) / n)
  const prof: [number, number][] = [[bore(xa), xa], ...xs.map((x) => [bore(x) + WALL, x] as [number, number]), [bore(xb), xb]]
  for (let i = xs.length - 1; i >= 0; i--) prof.push([bore(xs[i]!), xs[i]!])
  prof.push(prof[0]!)
  const flange = (x: number) => alongX(lathe([[bore(x), 0], [bore(x) + WALL + FLANGE_R - 0.003, 0], [bore(x) + WALL + FLANGE_R, 0.003], [bore(x) + WALL + FLANGE_R, f - 0.003], [bore(x) + WALL + FLANGE_R - 0.003, f], [bore(x), f], [bore(x), 0]], 72)).translate(x, 0, 0)
  const parts = [alongX(lathe(prof, 72)), flange(x0), flange(x1 - f)]
  if (foot) {
    const rOut = Math.max(bore(x0), bore(x1)) + WALL
    const h = rOut + floor * -1 - 0.01 // from just under the shell down to the floor
    parts.push(roundedBox((x1 - x0) * 0.4, h, 0.16, 0.004).translate((x0 + x1) / 2, floor + h / 2, 0))
  }
  return merge(...parts)
}

/** A curved arrow round the axis at x, radius r, pointing the way the rotor turns (+phi, +y toward +z): from just behind the top round the front to just below the axis. */
export function rotationArrow(x: number, r: number): BufferGeometry {
  const a0 = -0.5, a1 = 1.75
  const n = 28
  const pts: Vec3[] = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [x, r * Math.cos(a), r * Math.sin(a)] as Vec3 })
  const shaft = tube(pts, 0.009, { bend: 0.03, radial: 14 })
  const head = lathe([[0, 0], [0.032, 0], [0, 0.075], [0, 0]], 18).rotateX(a1 + Math.PI / 2).translate(x, r * Math.cos(a1), r * Math.sin(a1))
  return merge(shaft, head)
}

/** The turbine as a node with named parts. */
export function buildTurbine(params: { stages?: number; triangle?: Partial<FlowTriangle> } = {}): Object3D {
  const L = turbineLayout(params.stages ?? 3)
  const m = mats()
  const root = node('Turbine')
  const first = L.stages[0]!, last = L.stages.at(-1)!

  // Shaft with journals and a coupling flange at the outlet end.
  const a = -0.3, b = L.length + 0.33
  root.add(mesh('Shaft', alongX(lathe([[0, a], [0.035, a], [0.035, -0.19], [0.05, -0.18], [0.05, L.length + 0.2], [0.09, L.length + 0.2], [0.09, L.length + 0.23], [0.04, L.length + 0.23], [0.04, b], [0, b]], 40)), m.shaft))

  for (const s of L.stages) {
    const tri = stageTriangle(s, params.triangle)
    // Rotor: a disc with a thick boss and a rim, and a ring of twisted blades on the rim.
    const rim = s.hub, hw = 0.036
    const disc = alongX(lathe([[0.0505, -0.04], [0.085, -0.04], [0.105, -0.012], [0.125, -0.011], [0.14, -hw], [rim, -hw], [rim, hw], [0.14, hw], [0.125, 0.011], [0.105, 0.012], [0.085, 0.04], [0.0505, 0.04], [0.0505, -0.04]], 56)).translate(s.rotorX, 0, 0)
    const blade = bladeGeometry({ rRoot: rim - 0.003, rTip: s.tip, angles: (r) => rotorAngles(tri, r), chord: s.rotorChord, thickness: 0.13 })
    root.add(node(`Rotor_${s.index + 1}`, mesh(`Disc_${s.index + 1}`, disc, m.rotor), (() => { const o = bladeRow(blade, m.blade, s.blades, s.rotorX); o.name = `Blades_${s.index + 1}`; return o })()))
    // Stator: an outer ring against the casing, an inner band on a diaphragm plate down to the shaft, and the vanes between.
    const c = s.statorChord + 0.01
    const outer = alongX(sleeve(s.casing - 0.0005, s.tip - 0.004, c, 56)).translate(s.statorX - c / 2, 0, 0)
    const inner = alongX(lathe([[0.056, -0.012], [rim + 0.012, -c / 2], [rim + 0.012, c / 2], [0.056, 0.012], [0.056, -0.012]], 56)).translate(s.statorX, 0, 0)
    const vane = bladeGeometry({ rRoot: rim + 0.01, rTip: s.tip - 0.001, angles: (r) => statorAngles(tri, r, s.index === 0), chord: s.statorChord, thickness: 0.12 })
    root.add(node(`Stator_${s.index + 1}`, mesh(`Diaphragm_${s.index + 1}`, merge(outer, inner), m.stator), (() => { const o = bladeRow(vane, m.vane, s.vanes, s.statorX); o.name = `Vanes_${s.index + 1}`; return o })()))
    root.add(mesh(`Casing_${s.index + 1}`, casingShell(s.x0, s.x1, s.casing, s.casing, L.floor, true), m.casing))
  }
  root.add(mesh('CasingIn', casingShell(-0.14, 0, 0.1, first.casing, L.floor, true), m.casing))
  root.add(mesh('CasingOut', casingShell(L.length, L.length + 0.2, last.casing, 0.36, L.floor, true), m.casing))
  // Bearings: a housing round each journal on a pedestal.
  const housing = (x0: number, x1: number, r: number) => merge(alongX(sleeve(0.075, r + 0.001, x1 - x0, 40)).translate(x0, 0, 0), roundedBox(x1 - x0 + 0.02, 0.37, 0.2, 0.004).translate((x0 + x1) / 2, L.floor + 0.185, 0))
  const bx0 = -0.36, bx1 = L.length + 0.42
  root.add(mesh('Base', roundedBox(bx1 - bx0, 0.04, 0.46, 0.006).translate((bx0 + bx1) / 2, L.floor - 0.02, 0), m.base))
  root.add(mesh('Arrow', rotationArrow(L.length + 0.275, 0.16), m.arrow))
  root.add(mesh('Bearings', merge(housing(-0.29, -0.21, 0.035), housing(L.length + 0.24, L.length + 0.32, 0.04)), m.bearing))
  return root
}

// ---- the gas ----

export interface TurbineGas { t0: number; p0: number; pressureRatio?: number; efficiency?: number; gamma?: number }
/** Total temperature after each stage for a gas that expands by `pressureRatio` in every stage (default 1.6) with the given isentropic efficiency (default 0.9). */
export function stageTemperatures(g: TurbineGas, stages = 3): number[] {
  const gamma = g.gamma ?? 1.4, pr = g.pressureRatio ?? 1.6, eta = g.efficiency ?? 0.9
  const out = [g.t0]
  for (let k = 0; k < stages; k++) { const t = out[k]!; out.push(t - eta * t * (1 - pr ** (-(gamma - 1) / gamma))) }
  return out
}

const smooth = (s: number): number => { const t = Math.min(1, Math.max(0, s)); return t * t * (3 - 2 * t) }

/** Where the gas path runs: hub and casing radius at x (the casing steps up from stage to stage; smoothed over the flange). */
export function passage(x: number, L: TurbineLayout): { hub: number; tip: number } {
  let tip = L.stages[0]!.casing
  let hub = 0.15
  if (x < 0) { tip = 0.1 + (tip - 0.1) * smooth((x + 0.14) / 0.14); hub = 0.09 + 0.06 * smooth((x + 0.12) / 0.12) }
  for (let k = 1; k < L.stages.length; k++) tip += (L.stages[k]!.casing - L.stages[k - 1]!.casing) * smooth((x - L.stages[k]!.x0 + 0.02) / 0.04)
  if (x > L.length) { tip += (0.36 - tip) * smooth((x - L.length) / 0.2); hub -= 0.06 * smooth((x - L.length) / 0.12) }
  return { hub, tip: tip - 0.012 }
}

/**
 * Streamlines through the machine for `FlowPath`: rings of lines at a fraction of the height of the passage, swirling as the gas does.
 * The angle of the gas rises through each stator (it is pushed toward the direction of rotation) and falls through each rotor (which takes the swirl out and is pushed by it).
 * Also `temperature(x)`: the gas cools stage by stage, a little in the stators and the rest in the rotors.
 */
export function turbineStreamlines(gas: TurbineGas, opts: { stages?: number; triangle?: Partial<FlowTriangle>; fractions?: number[]; around?: number } = {}) {
  const L = turbineLayout(opts.stages ?? 3)
  const temps = stageTemperatures(gas, L.stages.length)
  const x0 = -0.1, x1 = L.length + 0.17, n = 220
  const alphaAt = (x: number): number => {
    let a = 0
    for (const s of L.stages) {
      const tri = stageTriangle(s, opts.triangle)
      const prev = s.index === 0 ? 0 : Math.atan(tri.exitSwirl) * 180 / Math.PI
      const out = tri.alpha
      if (x >= s.statorX - s.statorChord / 2) a = prev + (out - prev) * smooth((x - (s.statorX - s.statorChord / 2)) / s.statorChord)
      if (x >= s.rotorX - s.rotorChord / 2) a = out + (Math.atan(tri.exitSwirl) * 180 / Math.PI - out) * smooth((x - (s.rotorX - s.rotorChord / 2)) / s.rotorChord)
    }
    return a
  }
  const temperature = (x: number): number => {
    let k = 0
    for (const s of L.stages) {
      const half = 0.5
      const stator = smooth((x - (s.statorX - s.statorChord / 2)) / s.statorChord)
      const rotor = smooth((x - (s.rotorX - s.rotorChord / 2)) / s.rotorChord)
      k += (temps[s.index]! - temps[s.index + 1]!) * (half * stator + (1 - half) * rotor)
    }
    return temps[0]! - k
  }
  const fractions = opts.fractions ?? [0.3, 0.7]
  const around = opts.around ?? 5
  const paths: Vec3[][] = []
  for (const f of fractions) for (let j = 0; j < around; j++) {
    let phi = (j / around) * Math.PI * 2 + f
    const path: Vec3[] = []
    let prevX = x0
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n
      const p = passage(x, L)
      const r = p.hub + (p.tip - p.hub) * f
      phi += (Math.tan(alphaAt(x) * Math.PI / 180) * (x - prevX)) / r
      prevX = x
      path.push([x, r * Math.cos(phi), r * Math.sin(phi)])
    }
    paths.push(path)
  }
  return { paths, temperature, x0, x1, layout: L }
}

// ---- the rig ----

export interface TurbineRigOptions {
  stages?: number
  /** Parts the section leaves whole (default: shaft, rotors, bearings, so the blades show). */
  frame?: StateDef['frame']
  /** Turns of the rotors in the running state (whole numbers, so the blades come to rest where they started). */
  turns?: number
}

/** One rig for the turbine: whole, apart (the casings lifted off, the rest spread along the axis), cut (the casing and stator rings halved) and running (the rotors turn). */
export function turbineRig(opts: TurbineRigOptions = {}) {
  const L = turbineLayout(opts.stages ?? 3)
  const cx = L.length / 2
  const hero = { position: [cx, 0.9, 3.4] as Vec3, target: [cx, 0, 0] as Vec3, fov: 22 }
  const view = { fit: 'all' as const, from: 'hero', yaw: 28, pitch: 16, margin: 1.06 }
  const frame = opts.frame ? { frame: opts.frame } : {}
  const move: Record<string, Vec3> = {}
  // The casings lift off and spread a little; the inside is spread along the shaft in the order it sits.
  const lift = 0.78
  move.casingIn = [-0.16, lift, 0]
  L.stages.forEach((_, k) => { move[`casing.${k + 1}`] = [(k - (L.stages.length - 1) / 2) * 0.1, lift, 0] })
  move.casingOut = [0.16 + 0.1 * (L.stages.length - 1) / 2, lift, 0]
  const inside: string[] = []
  L.stages.forEach((s) => { inside.push(`stators.${s.index + 1}`, `rotors.${s.index + 1}`) })
  inside.forEach((name, i) => { move[name] = [(i - (inside.length - 1) / 2) * 0.1, 0, 0] })
  const turn = (deg: number): Record<string, Vec3> => ({ shaft: [deg, 0, 0], rotors: [deg, 0, 0] })
  const cut = { normal: [0, 0, 1] as Vec3, at: 0, cap: 'solid' as const, except: ['shaft', 'rotors', 'bearings', 'arrow'] }
  return defineRig({
    parts: turbineParts(),
    cameras: { hero },
    states: {
      whole: { camera: view, hide: 'arrow', ...frame },
      apart: { camera: { ...view, margin: 1.02 }, move, hide: 'arrow', ...frame },
      cut: { camera: view, cut, hide: 'arrow', ...frame },
      running: { camera: view, cut, turn: turn(360 * (opts.turns ?? 1)), ...frame },
    },
  })
}
