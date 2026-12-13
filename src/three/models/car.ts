import { BufferGeometry, CircleGeometry, InstancedMesh, Matrix4, Mesh, Object3D } from 'three'
import type { Material } from 'three'
import { cylinder, extrude, frameShape, lathe, merge, roundedBox, tube, withHoles } from '../blocks.ts'
import type { Vec3 } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { AXLE_X, CAR, WHEEL_R, body, frontSurface, greenhouse, sideSurface } from './carbody.ts'
import { defineRig } from '../rig/resolve.ts'
import type { FrameInsets, PartMap } from '../rig/types.ts'
import { clipMesh, thickenPatch } from './clip.ts'
import { surfaceNets } from './surfacenets.ts'

// A generic modern electric car, made in code. Front is +x, up is +y, the ground (the top of the platform) is y = 0, metres.

const mesh = (name: string, g: BufferGeometry, m: Material, at: Vec3 = [0, 0, 0]): Mesh => { const o = new Mesh(g, m); o.name = name; o.position.set(...at); return o }
const group = (name: string, ...children: Object3D[]): Object3D => { const o = new Object3D(); o.name = name; for (const c of children) o.add(c); return o }

const mats = () => ({
  paint: makeMaterial('painted', { color: '#9db0c3', roughness: 0.3, cap: '#aab4c0' }),
  trim: makeMaterial('plastic', { color: '#20242b', roughness: 0.55 }),
  glass: makeMaterial('painted', { color: '#161c26', roughness: 0.08, cap: '#2a3340' }),
  roof: makeMaterial('painted', { color: '#cfd8e1', roughness: 0.3, cap: '#aab4c0' }),
  lampWhite: makeMaterial('emissive', { color: '#f4f8ff' }),
  lampRed: makeMaterial('emissive', { color: '#ff3b30' }),
  tyre: makeMaterial('rubber', { color: '#15171a' }),
  rim: makeMaterial('metal', { color: '#aeb5bf', roughness: 0.25 }),
  disc: makeMaterial('metal', { color: '#8d939c', roughness: 0.4 }),
  plinth: makeMaterial('painted', { color: '#242a33', roughness: 0.6, cap: '#8f99a6' }),
  seat: makeMaterial('plastic', { color: '#3c424d', roughness: 0.7 }),
  floor: makeMaterial('plastic', { color: '#222831', roughness: 0.8 }),
  motor: makeMaterial('metal', { color: '#8e99a8', roughness: 0.38 }),
  copper: makeMaterial('copper'),
  steel: makeMaterial('metal', { color: '#b9c0ca', roughness: 0.35 }),
  inverter: makeMaterial('painted', { color: '#e08a1e', roughness: 0.4 }),
  radiator: makeMaterial('metal', { color: '#6f7a88', roughness: 0.5 }),
  fan: makeMaterial('plastic', { color: '#2b3038', roughness: 0.5 }),
  heatPump: makeMaterial('painted', { color: '#2f9c93', roughness: 0.4 }),
  tray: makeMaterial('metal', { color: '#7d8794', roughness: 0.45 }),
  lid: makeMaterial('painted', { color: '#39414d', roughness: 0.5 }),
  module: makeMaterial('painted', { color: '#2c5282', roughness: 0.5 }),
  cell: makeMaterial('metal', { color: '#d5d9df', roughness: 0.3 }),
  socket: makeMaterial('plastic', { color: '#0e1218', roughness: 0.8 }),
  rail: makeMaterial('painted', { color: '#4a5463', roughness: 0.5 }),
  pipe: makeMaterial('plastic', { color: '#5b8fc0', roughness: 0.35 }),
})

/** A wheel on the z axis, centre at the origin, outer face toward +z. */
function wheel(m: ReturnType<typeof mats>): Object3D {
  const w = CAR.tyreWidth, r = WHEEL_R, rim = r - 0.115
  // tyre profile (radius, axial position): tread, shoulders, sidewalls down to the rim edge
  const half = w / 2
  const prof: [number, number][] = [[rim - 0.012, -half + 0.03], [rim + 0.02, -half + 0.012], [r - 0.07, -half], [r - 0.025, -half + 0.012], [r - 0.003, -half + 0.05], [r, -half + 0.09], [r, half - 0.09], [r - 0.003, half - 0.05], [r - 0.025, half - 0.012], [r - 0.07, half], [rim + 0.02, half - 0.012], [rim - 0.012, half - 0.03], [rim - 0.012, -half + 0.03]]
  const tyre = lathe(prof, 56).rotateX(Math.PI / 2)
  // rim: barrel and a face with five round openings, centre cap
  const barrel = lathe([[rim - 0.012, -half + 0.03], [rim + 0.004, -half + 0.03], [rim + 0.004, half - 0.03], [rim - 0.012, half - 0.03], [rim - 0.012, -half + 0.03]], 48).rotateX(Math.PI / 2)
  const holes: [number, number][] = Array.from({ length: 5 }, (_, i) => [Math.cos((i / 5) * Math.PI * 2) * 0.135, Math.sin((i / 5) * Math.PI * 2) * 0.135])
  const face = extrude(withHoles(circleShape(rim - 0.01), holes, 0.052, 18), 0.02, 0.004, 24)
  face.rotateX(Math.PI / 2).translate(0, 0, half - 0.05 + 0.02)
  const cap = cylinder(0.04, 0.012, 0.004, 24).rotateX(Math.PI / 2).translate(0, 0, half - 0.03)
  const disc = lathe([[0.1, -0.012], [rim - 0.05, -0.012], [rim - 0.05, 0.004], [0.1, 0.004], [0.1, -0.012]], 40).rotateX(Math.PI / 2).translate(0, 0, half - 0.1)
  return group('Wheel', mesh('Tyre', tyre, m.tyre), mesh('Rim', merge(barrel, face, cap), m.rim), mesh('Brake', disc, m.disc))
}
import { Shape } from 'three'
function circleShape(r: number): Shape { const s = new Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); return s }


/** Where things are, in metres: the pack in the floor, the drive unit on the rear axle, the radiator and heat pump in front. */
export const CAR_LAYOUT = {
  pack: { x0: -1.0, x1: 0.92, halfWidth: 0.55, y0: 0.15, y1: 0.285 },
  motor: { x: -AXLE_X, y: WHEEL_R, halfLength: 0.17 },
  radiator: { x: 2.0, y: 0.47, halfWidth: 0.45, halfHeight: 0.2 },
  fan: { x: 1.9, y: 0.47 },
  heatPump: { x: 1.38, y: 0.43, z: -0.08 },
}
const L = CAR_LAYOUT

/** The coolant loop as one path: radiator, heat pump, along the pack, rear drive unit, back along the other side to the radiator. */
export const COOLANT_PATH: Vec3[] = [
  [1.97, 0.34, -0.36], [1.7, 0.34, -0.36], [1.62, 0.4, -0.2], [1.55, 0.44, -0.08], // radiator out, to the heat pump
  [1.2, 0.44, -0.08], [1.05, 0.3, -0.3], [0.95, 0.22, -0.6], // from the heat pump to the pack's left side
  [0.4, 0.22, -0.6], [-0.4, 0.22, -0.6], [-0.95, 0.22, -0.6], // along the pack
  [-1.2, 0.34, -0.5], [-1.4, 0.55, -0.3], [-1.42, 0.6, -0.1], // up to the inverter
  [-1.5, 0.5, 0.15], [-1.3, 0.3, 0.4], [-1.1, 0.22, 0.62], // through the motor, out to the right side
  [-0.4, 0.22, 0.62], [0.5, 0.22, 0.62], [1.2, 0.22, 0.62], [1.7, 0.4, 0.48], [1.97, 0.62, 0.36], // back to the radiator
]
/** How many of the corner points of COOLANT_PATH each stage of the loop ends at: radiator-out, heat pump, pack, inverter, motor, return, radiator. */
export const COOLANT_STAGES: { name: string; to: number }[] = [
  { name: 'Pipe_1', to: 3 }, { name: 'Pipe_2', to: 6 }, { name: 'Pipe_3', to: 9 }, { name: 'Pipe_4', to: 12 }, { name: 'Pipe_5', to: 14 }, { name: 'Pipe_6', to: 17 }, { name: 'Pipe_7', to: 20 },
]

function seat(m: ReturnType<typeof mats>, x: number, z: number, wide = 0.5): Object3D {
  const cushion = roundedBox(0.52, 0.1, wide, 0.03).translate(x, 0.4, z)
  const back = roundedBox(0.1, 0.56, wide, 0.04).rotateZ(0.2).translate(x - 0.26, 0.72, z)
  const head = roundedBox(0.08, 0.14, wide * 0.5, 0.03).rotateZ(0.2).translate(x - 0.36, 1.06, z)
  return group('Seat', mesh('Seat', merge(cushion, back, head), m.seat))
}

function cabin(m: ReturnType<typeof mats>): Object3D {
  const g = group('Cabin')
  const seats = group('Seats')
  for (const z of [-0.37, 0.37]) seats.add(seat(m, 0.12, z))
  seats.add(seat(m, -0.95, 0, 1.2))
  g.add(seats)
  const dash = merge(roundedBox(0.24, 0.16, 1.5, 0.04).translate(0.62, 0.8, 0), roundedBox(0.16, 0.1, 1.4, 0.03).translate(0.55, 0.7, 0))
  g.add(mesh('Dashboard', dash, m.seat))
  const ring = tube(Array.from({ length: 25 }, (_, i): Vec3 => [Math.cos((i / 24) * Math.PI * 2) * 0.18, Math.sin((i / 24) * Math.PI * 2) * 0.18, 0]), 0.014, { bend: 0.01, radial: 12 })
  ring.rotateY(Math.PI / 2).rotateZ(0.5).translate(0.45, 0.82, -0.37)
  g.add(mesh('Steering', merge(ring, cylinder(0.014, 0.28, 0.003, 12).rotateZ(Math.PI / 2 + 0.5).translate(0.58, 0.72, -0.37)), m.seat))
  return g
}

function driveUnit(m: ReturnType<typeof mats>): Object3D {
  const { x, y, halfLength } = L.motor
  const g = group('DriveUnit')
  const rings = Array.from({ length: 4 }, (_, i) => cylinder(0.175, 0.03, 0.006, 40).rotateX(Math.PI / 2).translate(0, 0, -0.1 + i * 0.07))
  const motor = merge(cylinder(0.16, halfLength * 2, 0.01, 40).rotateX(Math.PI / 2).translate(0, 0, -halfLength), ...rings)
  g.add(mesh('Motor', motor, m.motor, [x, y, 0]))
  g.add(mesh('Windings', merge(cylinder(0.12, 0.05, 0.01, 32).rotateX(Math.PI / 2).translate(0, 0, halfLength), cylinder(0.12, 0.05, 0.01, 32).rotateX(Math.PI / 2).translate(0, 0, -halfLength - 0.05)), m.copper, [x, y, 0]))
  g.add(mesh('Gearbox', cylinder(0.11, 0.2, 0.01, 32).rotateX(Math.PI / 2).translate(0, 0, halfLength + 0.05), m.motor, [x, y, 0]))
  g.add(mesh('Inverter', roundedBox(0.34, 0.15, 0.34, 0.02), m.inverter, [x + 0.02, y + 0.31, 0]))
  const shaft = (z0: number, z1: number) => cylinder(0.02, Math.abs(z1 - z0), 0.003, 16).rotateX(Math.PI / 2).translate(0, 0, Math.min(z0, z1))
  g.add(mesh('Halfshafts', merge(shaft(halfLength + 0.25, 0.7), shaft(-halfLength - 0.05, -0.7)), m.steel, [x, y, 0]))
  return g
}

function frontEnd(m: ReturnType<typeof mats>): Object3D {
  const g = group('FrontEnd')
  const r = L.radiator
  const fins = Array.from({ length: 8 }, (_, i) => roundedBox(0.05, 0.008, r.halfWidth * 2 - 0.1, 0.002).translate(0, -r.halfHeight + 0.05 + i * ((r.halfHeight * 2 - 0.1) / 7), 0))
  const core = merge(roundedBox(0.04, r.halfHeight * 2 - 0.04, r.halfWidth * 2 - 0.1, 0.005), ...fins)
  g.add(mesh('Radiator', merge(core, roundedBox(0.07, r.halfHeight * 2, 0.05, 0.01).translate(0, 0, r.halfWidth - 0.025), roundedBox(0.07, r.halfHeight * 2, 0.05, 0.01).translate(0, 0, -r.halfWidth + 0.025)), m.radiator, [r.x, r.y, 0]))
  // fan in a shroud: blades are tilted plates round a hub, turning about the x axis
  const fan = group('Fan')
  const blades: BufferGeometry[] = []
  for (let k = 0; k < 7; k++) blades.push(roundedBox(0.012, 0.125, 0.055, 0.004).rotateY(0.45).translate(0, 0.12, 0).rotateX((k / 7) * Math.PI * 2))
  fan.add(mesh('Fan_Blades', merge(...blades, cylinder(0.05, 0.05, 0.008, 24).rotateZ(-Math.PI / 2).translate(-0.025, 0, 0)), m.fan))
  fan.position.set(L.fan.x, L.fan.y, 0)
  const shroud = lathe([[0.19, -0.04], [0.203, -0.04], [0.203, 0.04], [0.19, 0.04], [0.19, -0.04]], 40).rotateZ(-Math.PI / 2)
  g.add(fan, mesh('Shroud', shroud, m.fan, [L.fan.x, L.fan.y, 0]))
  const h = L.heatPump
  g.add(mesh('HeatPump', merge(roundedBox(0.42, 0.2, 0.34, 0.025), cylinder(0.075, 0.2, 0.01, 28).translate(0.0, 0.1, 0.0), roundedBox(0.3, 0.05, 0.28, 0.01).translate(0, -0.12, 0)), m.heatPump, [h.x, h.y, h.z]))
  return g
}

/** The pack's modules and the cells in each (the middle of every cell's top), from the layout: ten modules, two rows of five. */
export function carPackModules() {
  const P = L.pack
  const len = P.x1 - P.x0, w = P.halfWidth * 2
  const mw = (len - 0.1) / 5, md = (w - 0.1) / 2, mh = 0.075
  const pitch = 0.0225, row = (pitch * Math.sqrt(3)) / 2
  const top = P.y0 + 0.02 + mh
  const modules: { x: number; z: number; w: number; d: number; h: number; y: number; cells: Vec3[] }[] = []
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) {
    const x = P.x0 + 0.05 + mw * (i + 0.5), z = (j - 0.5) * (md + 0.012)
    const nx = Math.floor((mw - 0.03) / pitch), nz = Math.floor((md - 0.03) / row)
    const cells: Vec3[] = []
    for (let a = 0; a < nz; a++) for (let b = 0; b < nx; b++) cells.push([x + (b - (nx - 1) / 2) * pitch + (a % 2 ? pitch / 4 : -pitch / 4), top + 0.0012, z + (a - (nz - 1) / 2) * row])
    modules.push({ x, z, w: mw - 0.012, d: md - 0.01, h: mh, y: P.y0 + 0.02 + mh / 2, cells })
  }
  return modules
}

/** The module and the cell of it that the zoom ends in: the middle of the pack's first row, the cell nearest its middle. */
export function carHero() {
  const modules = carPackModules()
  const module = 5 // 0-based: the third module along the car, second row
  const mod = modules[module]!
  let cell = 0, best = Infinity
  mod.cells.forEach((c, k) => { const d = Math.hypot(c[0] - mod.x, c[2] - mod.z); if (d < best) { best = d; cell = k } })
  return { module, cell, position: mod.cells[cell]!, count: mod.cells.length, size: mod }
}

function packModel(m: ReturnType<typeof mats>, hero = false): Object3D {
  const P = L.pack
  const len = P.x1 - P.x0, cx = (P.x0 + P.x1) / 2, w = P.halfWidth * 2
  const g = group('Pack')
  const wall = 0.012
  const tray = merge(roundedBox(len, 0.02, w, 0.006).translate(0, 0.01, 0), extrude(frameShape(len, w, wall, 0.01), P.y1 - P.y0 - 0.032, 0.002, 6).translate(0, 0.02, 0))
  g.add(mesh('PackTray', tray, m.tray, [cx, P.y0, 0]))
  g.add(mesh('PackLid', roundedBox(len, 0.014, w, 0.006), m.lid, [cx, P.y1 - 0.007 + 0.004, 0]))
  // ten modules in two rows of five, each carrying its cells as round tops
  const modules = carPackModules()
  const h = hero ? carHero() : null
  const boxOf = (q: (typeof modules)[number]) => roundedBox(q.w, q.h, q.d, 0.004).translate(q.x, q.y, q.z)
  const top = new CircleGeometry(0.0098, 14).rotateX(-Math.PI / 2)
  const instanced = (name: string, at: Vec3[]): InstancedMesh => {
    const im = new InstancedMesh(top, m.cell, at.length)
    at.forEach((c, i) => im.setMatrixAt(i, new Matrix4().makeTranslation(...c)))
    im.instanceMatrix.needsUpdate = true
    im.name = name
    return im
  }
  g.add(mesh('Modules', merge(...modules.filter((_, k) => !h || k !== h.module).map(boxOf)), m.module))
  g.add(instanced('Cells', modules.flatMap((q, k) => (h && k === h.module ? [] : q.cells))))
  if (h) {
    // the module the zoom ends in, its cells, and its middle cell as a part of its own (the detailed cell takes its place)
    const q = modules[h.module]!
    g.add(mesh('HeroModule', boxOf(q), m.module))
    g.add(instanced('HeroCells', q.cells.filter((_, k) => k !== h.cell)))
    g.add(instanced('HeroTop', [h.position]))
    g.add(mesh('HeroSocket', new CircleGeometry(0.0105, 24).rotateX(-Math.PI / 2), m.socket, [h.position[0], h.position[1] - 0.0004, h.position[2]]))
  }
  g.add(mesh('PackPlate', roundedBox(len - 0.1, 0.012, w - 0.1, 0.004), m.steel, [cx, P.y0 - 0.006, 0]))
  return g
}

function chassis(m: ReturnType<typeof mats>): Object3D {
  const g = group('Chassis')
  const rails = merge(roundedBox(3.1, 0.07, 0.07, 0.015).translate(0, 0, 0.66), roundedBox(3.1, 0.07, 0.07, 0.015).translate(0, 0, -0.66))
  g.add(mesh('Rails', merge(rails, roundedBox(0.09, 0.06, 1.32, 0.012).translate(1.1, 0, 0), roundedBox(0.09, 0.06, 1.32, 0.012).translate(-1.15, 0, 0), roundedBox(0.09, 0.06, 1.32, 0.012).translate(0.0, 0, 0)), m.rail, [0, 0.18, 0]))
  // axle arms and springs: simple links from the rail to each wheel
  const arms: BufferGeometry[] = []
  for (const x of [AXLE_X, -AXLE_X]) for (const z of [-1, 1]) arms.push(roundedBox(0.04, 0.04, 0.2, 0.01).translate(x, 0.26, z * 0.7))
  g.add(mesh('Suspension', merge(...arms), m.steel))
  return g
}

function pipes(m: ReturnType<typeof mats>): Object3D {
  const g = group('Pipes')
  COOLANT_STAGES.forEach((st, i) => {
    const from = i === 0 ? 0 : COOLANT_STAGES[i - 1]!.to
    g.add(mesh(st.name, tube(COOLANT_PATH.slice(from, st.to + 1), 0.016, { bend: 0.06, radial: 14 }), m.pipe))
  })
  return g
}

/** Light strips that follow the surface: headlamps on the front corners, a tail light bar across the back. */
function lamps(m: ReturnType<typeof mats>): Object3D {
  const strip = (sign: 1 | -1, y: number, z0: number, z1: number, n = 24): Vec3[] => {
    const out: Vec3[] = []
    for (let i = 0; i <= n; i++) {
      const z = z0 + ((z1 - z0) * i) / n
      const x = frontSurface(y, z, sign)
      if (x !== null) out.push([x - sign * 0.002, y, z])
    }
    return out
  }
  const g = group('Lamps')
  const head = (side: 1 | -1) => strip(1, 0.66, side * 0.3, side * 0.8)
  const tube2 = (pts: Vec3[], r: number) => tube(pts, r, { bend: 0.05, radial: 10 })
  g.add(mesh('Headlamps', merge(tube2(head(1), 0.012), tube2(head(-1), 0.012)), m.lampWhite))
  g.add(mesh('Taillights', tube2(strip(-1, 0.74, -0.8, 0.8, 32), 0.011), m.lampRed))
  return g
}

/** Door shut lines, handles and mirrors, put on the body where the body actually is. */
function bodyDetails(m: ReturnType<typeof mats>): Object3D {
  const g = group('BodyDetails')
  const lines: BufferGeometry[] = [], handles: BufferGeometry[] = [], mirrors: BufferGeometry[] = []
  for (const sign of [1, -1] as const) {
    for (const x0 of [0.7, -0.13, -1.02]) {
      const pts: Vec3[] = []
      for (let i = 0; i <= 14; i++) {
        const y = 0.31 + (0.62 * i) / 14
        const x = x0 + 0.05 * Math.sin((i / 14) * Math.PI * 0.5) * (x0 > 0 ? -1 : 1)
        const z = sideSurface(x, y, sign)
        if (z !== null) pts.push([x, y, z + sign * 0.001])
      }
      if (pts.length > 3) lines.push(tube(pts, 0.0022, { bend: 0.1, radial: 6 }))
    }
    for (const x0 of [0.12, -0.8]) {
      const pts: Vec3[] = []
      for (let i = 0; i <= 6; i++) {
        const x = x0 - 0.07 + (0.14 * i) / 6
        const z = sideSurface(x, 0.83, sign)
        if (z !== null) pts.push([x, 0.83, z + sign * 0.008])
      }
      if (pts.length > 3) handles.push(tube(pts, 0.008, { bend: 0.05, radial: 8 }))
    }
    const z0 = sideSurface(0.72, 0.9, sign) ?? sign * 0.85
    mirrors.push(roundedBox(0.09, 0.07, 0.13, 0.025).translate(0.72, 0.98, z0 + sign * 0.1))
    mirrors.push(roundedBox(0.035, 0.03, 0.16, 0.01).translate(0.7, 0.93, z0 + sign * 0.02))
  }
  g.add(mesh('ShutLines', merge(...lines), m.trim), mesh('Handles', merge(...handles), m.trim), mesh('Mirrors', merge(...mirrors), m.paint))
  return g
}

export interface CarParams { body?: boolean; detail?: number; /** Split the pack's middle module and cell out as their own parts, for the zoom (see `buildZoom`). */ hero?: boolean }

export function carParts(): PartMap {
  return {
    body: 'Body', trim: 'Trim', glass: 'Glass', roof: 'Roof', lamps: 'Lamps', details: 'BodyDetails',
    wheels: { each: 'Wheel_*' }, plinth: 'Plinth',
    pack: 'Pack', packLid: 'PackLid', packTray: 'PackTray', modules: 'Modules', cells: 'Cells', packPlate: 'PackPlate',
    driveUnit: 'DriveUnit', motor: 'Motor', inverter: 'Inverter', gearbox: 'Gearbox', windings: 'Windings', halfshafts: 'Halfshafts',
    frontEnd: 'FrontEnd', radiator: 'Radiator', fan: 'Fan', heatPump: 'HeatPump', shroud: 'Shroud',
    cabin: 'Cabin', seats: 'Seats', dashboard: 'Dashboard', steering: 'Steering',
    pipes: 'Pipes', pipe: { each: 'Pipe_*' }, chassis: 'Chassis',
  }
}

export function buildCar(params: CarParams = {}): Object3D {
  const m = mats()
  const root = group('Car')
  const detail = params.detail ?? 1
  if (params.body !== false) {
    const shell = surfaceNets(body, [-2.35, 0.12, -0.96], [2.35, 1.05, 0.96], 0.03 / detail)
    root.add(mesh('Body', shell, m.paint))
    // the dark sills and skirts: the lower strip of the body shell, lifted a little, cut along two straight lines (the flat underside is left out)
    const skirt = clipMesh(shell, [(p) => 0.29 - p[1], (p) => p[1] - 0.224]).tris
    root.add(mesh('Trim', thickenPatch(skirt, 0.003, 0.012), m.trim))
    const glass = surfaceNets(greenhouse, [-2.25, 0.8, -0.85], [1.0, 1.5, 0.85], 0.03 / detail)
    root.add(mesh('Glass', glass, m.glass))
    // the painted roof: the top of the glass house between the screens, cut out exactly along straight lines and made into a thin closed shell
    const roofPatch = clipMesh(glass, [(p) => p[1] - 1.28, (p) => 0.2 - p[0], (p) => p[0] + 1.58])
    root.add(mesh('Roof', thickenPatch(roofPatch.tris, 0.004, 0.012), m.roof))
    root.add(lamps(m), bodyDetails(m))
  }
  const wheels = group('Wheels')
  for (const [i, [x, z]] of ([[AXLE_X, 1], [AXLE_X, -1], [-AXLE_X, 1], [-AXLE_X, -1]] as const).entries()) {
    const w = wheel(m)
    w.name = `Wheel_${i + 1}`
    w.position.set(x, WHEEL_R, (z * CAR.track) / 2)
    if (z < 0) w.rotation.y = Math.PI
    wheels.add(w)
  }
  root.add(wheels, packModel(m, params.hero), driveUnit(m), frontEnd(m), chassis(m), pipes(m))
  if (params.body !== false) root.add(cabin(m))
  root.add(mesh('Plinth', roundedBox(4.95, 0.06, 2.35, 0.01), m.plinth, [0, -0.03, 0]))
  return root
}

// ---- the rig ----

export interface CarRigOptions { /** For `buildCar({ body: false })`: no body, glass, lamps or cabin to name. */ skateboard?: boolean; frame?: FrameInsets; temperatures?: { pipes: number[]; parts: Record<string, number>; range: [number, number] } }

/** What each state shows. `lift` raises the body, glass and everything bolted to it (the cabin) straight up. */
export function carRig(opts: CarRigOptions = {}) {
  const frame = opts.frame ? { frame: opts.frame } : {}
  const outside = opts.skateboard ? [] : ['body', 'trim', 'glass', 'roof', 'lamps', 'details']
  const insideBody = opts.skateboard ? [] : ['cabin']
  const gone = new Set(opts.skateboard ? ['body', 'trim', 'glass', 'roof', 'lamps', 'details', 'cabin', 'seats', 'dashboard', 'steering'] : [])
  const parts = Object.fromEntries(Object.entries(carParts()).filter(([k]) => !gone.has(k)))
  const hero = { position: [4.6, 1.9, 5.6] as Vec3, target: [0, 0.6, 0] as Vec3, fov: 22 }
  const view = { fit: 'all' as const, from: 'hero', yaw: 38, pitch: 12, margin: 1.0 }
  const T = opts.temperatures ?? { pipes: [310, 306, 308, 316, 326, 331, 331], parts: { radiator: 318, heatPump: 311, pack: 309, inverter: 330, motor: 336, fan: 306, modules: 309, cells: 309, packTray: 309, packLid: 309 }, range: [300, 340] as [number, number] }
  const pipeHeat = Object.fromEntries(T.pipes.map((t, i) => [`pipe.${i + 1}`, t]))
  const rise = 1.5
  return defineRig({
    parts,
    cameras: { hero },
    states: {
      whole: { camera: view, ...frame },
      rear: { camera: { ...view, yaw: -145, pitch: 10 }, ...frame },
      side: { camera: { ...view, yaw: 0, pitch: 1 }, ...frame },
      front: { camera: { ...view, yaw: 70, pitch: 6 }, ...frame },
      top: { camera: { ...view, yaw: 20, pitch: 60 }, ...frame },
      xray: { camera: { ...view, yaw: 36, pitch: 28 }, ghost: [...outside, 'wheels'], hide: insideBody, ...frame },
      cooling: { camera: { ...view, yaw: 28, pitch: 26 }, ghost: outside, hide: ['wheels', ...insideBody, 'plinth'], heat: { parts: { ...T.parts, ...pipeHeat }, range: T.range, ramp: 'thermal' }, ...frame },
      pack: { camera: { fit: ['pack', 'packPlate'], from: 'hero', yaw: 30, pitch: 58, margin: 1.15 }, via: 'dive', ghost: ['frontEnd', 'chassis'], hide: ['packLid', 'wheels', 'driveUnit', 'pipes', ...insideBody, 'plinth', ...outside], ...frame },
      lift: { camera: { fit: 'all', box: [[-2.5, -0.1, -1.3], [2.5, 2.0 + rise, 1.3]], from: 'hero', yaw: 38, pitch: 12, margin: 1.02 }, move: Object.fromEntries([...outside, ...insideBody].map((n) => [n, [0, rise, 0] as Vec3])), ...frame },
    },
  })
}
