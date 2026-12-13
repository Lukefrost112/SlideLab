import { BufferGeometry, Mesh, Object3D } from 'three'
import type { Material } from 'three'
import { bolt, boltCircle, cylinder, lathe, merge } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { defineRig } from '../rig/resolve.ts'
import type { PartMap, StateDef } from '../rig/types.ts'
import { defaultNozzle, gasState, nozzleLength, nozzleMach, nozzleRadius } from './isentropic.ts'
import type { NozzleShape, Stagnation } from './isentropic.ts'

// A converging-diverging (de Laval) nozzle, lying along the x axis: the inlet is at x = 0, the outlet at x = length. Metres.
// The bore follows the isentropic relations (isentropic.ts): the area at every x is the A/A* of the Mach number the gas has there,
// so the shape on screen and the curves of speed, pressure and temperature come from one function.
// Parts: Wall (a lathe solid with the bore), InletFlange, OutletFlange, Bolts, Taps (three pressure tappings), Gas_1 ... Gas_N
// (the gas in the bore, cut into slices so that each slice can carry its own temperature).

export const GAS_SLICES = 64
const WALL = 0.007 // wall thickness (radial)
const FLANGE = 0.018 // flange thickness along x
const FLANGE_RING = 0.03 // how far a flange reaches beyond the outside of the wall
const GAS_FILL = 0.965 // the gas body is a little narrower than the bore, so it never shares a face with the wall

export interface NozzleParams extends Partial<NozzleShape> {
  /** Slices of the gas body (default 40). */
  slices?: number
}
const shapeOf = (p: NozzleParams): NozzleShape => ({ ...defaultNozzle, ...p })

export function nozzleParts(): PartMap {
  return {
    wall: 'Wall', inletFlange: 'InletFlange', outletFlange: 'OutletFlange', bolts: 'Bolts', taps: 'Taps',
    gas: { each: 'Gas_*' },
  }
}

/** Turn a body made along y into one along x (y -> x), keeping it outward-facing. */
const alongX = (g: BufferGeometry): BufferGeometry => g.rotateZ(-Math.PI / 2)

const mesh = (name: string, g: BufferGeometry, m: Material): Mesh => { const o = new Mesh(g, m); o.name = name; return o }

/** Axial positions 0..1 of the bore stations, closer together near the throat where the shape bends. */
function stations(n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => i / n)
}

/** The nozzle as a node with named parts. */
export function buildNozzle(params: NozzleParams = {}): Object3D {
  const s = shapeOf(params)
  const L = nozzleLength(s)
  const slices = params.slices ?? GAS_SLICES
  const rBore = (x: number) => nozzleRadius(x, s)
  const m = {
    wall: makeMaterial('painted', { color: '#9aa7b8', roughness: 0.42, cap: '#6e7f95' }),
    flange: makeMaterial('metal', { color: '#cfd5de', roughness: 0.3, cap: '#8f99a6' }),
    bolt: makeMaterial('metal', { color: '#5d6672', roughness: 0.35, cap: '#8f99a6' }),
    tap: makeMaterial('metal', { color: '#e0b25a', roughness: 0.3, cap: '#c99a40' }),
    gas: makeMaterial('plastic', { color: '#a9c7e8', roughness: 0.5, cap: '#a9c7e8' }),
  }
  // The wall: a closed ring profile, bore on the inside, between the two flanges.
  const xa = FLANGE, xb = L - FLANGE
  const xs = stations(120).map((u) => xa + u * (xb - xa))
  const profile: [number, number][] = [[rBore(xa), xa], ...xs.map((x) => [rBore(x) + WALL, x] as [number, number]), [rBore(xb), xb]]
  for (let i = xs.length - 1; i >= 0; i--) profile.push([rBore(xs[i]!), xs[i]!])
  profile.push(profile[0]!)
  const wall = mesh('Wall', alongX(lathe(profile, 64)), m.wall)

  // Flanges: a ring with a chamfer, flush with the bore, and bolts through it.
  const ring = (x0: number, rIn: number, rOut: number): BufferGeometry => {
    const c = 0.0025
    return alongX(lathe([[rIn, 0], [rOut - c, 0], [rOut, c], [rOut, FLANGE - c], [rOut - c, FLANGE], [rIn, FLANGE], [rIn, 0]], 64)).translate(x0, 0, 0)
  }
  const rIn0 = rBore(0), rIn1 = rBore(L)
  const R0 = rIn0 + WALL + FLANGE_RING, R1 = rIn1 + WALL + FLANGE_RING
  const flangeIn = mesh('InletFlange', ring(0, rIn0, R0), m.flange)
  const flangeOut = mesh('OutletFlange', ring(L - FLANGE, rIn1, R1), m.flange)
  const bolts: BufferGeometry[] = []
  const boltsAt = (rIn: number, rOut: number, face: number, dir: 1 | -1) => {
    for (const [bx, bz] of boltCircle(10, (rIn + WALL + rOut) / 2, Math.PI / 10)) {
      bolts.push(bolt().translate(bx, 0, bz).rotateZ((-dir * Math.PI) / 2).translate(face, 0, 0))
    }
  }
  boltsAt(rIn0, R0, 0, -1)
  boltsAt(rIn1, R1, L, 1)

  // Pressure taps: a small boss and a stub on top of the wall at the inlet, the throat and the outlet.
  const tapAt = (x: number) => merge(cylinder(0.0075, 0.012, 0.0015, 20).translate(0, rBore(x) + WALL - 0.003, 0), cylinder(0.0045, 0.03, 0.001, 20).translate(0, rBore(x) + WALL + 0.006, 0)).translate(x, 0, 0)
  const taps = mesh('Taps', merge(tapAt(0.045), tapAt(s.convergeLength), tapAt(L - 0.05)), m.tap)

  const root = new Object3D()
  root.name = 'Nozzle'
  root.add(wall, flangeIn, flangeOut, mesh('Bolts', merge(...bolts), m.bolt), taps)
  // The gas: slices of a body of revolution, each a closed solid.
  for (let i = 0; i < slices; i++) {
    const x0 = (i / slices) * L, x1 = ((i + 1) / slices) * L
    const r0 = rBore(x0) * GAS_FILL, r1 = rBore(x1) * GAS_FILL
    root.add(mesh(`Gas_${i + 1}`, alongX(lathe([[0, x0], [r0, x0], [r1, x1], [0, x1], [0, x0]], 48)), m.gas))
  }
  return root
}

/** The values along the axis the slides use: the temperature of each gas slice, in the same order as `Gas_1` ... `Gas_N`. */
export function gasSliceTemperatures(gas: Stagnation, params: NozzleParams = {}): number[] {
  const s = shapeOf(params), n = params.slices ?? GAS_SLICES, L = nozzleLength(s)
  return Array.from({ length: n }, (_, i) => gasState(nozzleMach(((i + 0.5) / n) * L, s), { gamma: s.gamma, ...gas }).t)
}

/** Streamline routes through the bore for `FlowPath`: the axis and rings of lines at a fraction of the local radius. Corner points, model coordinates. */
export function nozzleStreamlines(params: NozzleParams = {}, lines: { radius: number; angle: number }[] = [{ radius: 0, angle: 0 }, ...Array.from({ length: 6 }, (_, k) => ({ radius: 0.62, angle: (k / 6) * Math.PI * 2 + Math.PI / 6 }))]): [number, number, number][][] {
  const s = shapeOf(params), L = nozzleLength(s)
  const n = 36
  return lines.map(({ radius, angle }) => Array.from({ length: n + 1 }, (_, i) => {
    const x = (i / n) * L
    const r = nozzleRadius(x, s) * GAS_FILL * radius
    return [x, r * Math.cos(angle), r * Math.sin(angle)] as [number, number, number]
  }))
}

export interface NozzleRigOptions {
  /** Temperature of each gas slice (see `gasSliceTemperatures`) and the colour range for them. */
  temperatures: number[]
  range: [number, number]
  /** Margin of the camera fit (room for labels), and the free part of the stage. */
  frame?: StateDef['frame']
}

/** One rig for the nozzle: whole, cut (the wall's front half removed), flow (the same, for the streamlines) and field (the gas coloured by temperature). */
export function nozzleRig(opts: NozzleRigOptions, params: NozzleParams = {}) {
  const s = shapeOf(params), L = nozzleLength(s)
  const heatParts: Record<string, number> = {}
  opts.temperatures.forEach((t, i) => { heatParts[`gas.${i + 1}`] = t })
  const side = { fit: 'all' as const, from: 'side', yaw: 0, pitch: 12, margin: 1.06 }
  // Before the curves come in, the model may use the whole height.
  const roomy = { left: 0.32, right: 0.2, top: 0.06, bottom: 0.1 }
  const cut = { normal: [0, 0, 1] as [number, number, number], at: 0, cap: 'solid' as const }
  return defineRig({
    parts: nozzleParts(),
    cameras: { side: { position: [L / 2, 0.08, 2.4], target: [L / 2, 0, 0], fov: 14 } },
    states: {
      whole: { camera: { ...side, yaw: 24, pitch: 16, margin: 1.12 }, hide: 'gas', frame: roomy },
      cut: { camera: { ...side, yaw: 0, pitch: 14, margin: 1.04 }, hide: 'gas', cut, frame: { ...roomy, right: 0.05, left: 0.3 } },
      flow: { camera: side, hide: 'gas', cut, ...(opts.frame ? { frame: opts.frame } : {}) },
      field: { camera: side, cut: { ...cut, except: ['gas'] }, hide: ['taps', 'bolts'], ghost: ['wall', 'inletFlange', 'outletFlange'], ...(opts.frame ? { frame: opts.frame } : {}), heat: { parts: heatParts, range: opts.range, ramp: 'thermal' } },
    },
  })
}
