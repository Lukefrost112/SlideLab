import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Mesh, Object3D, Vector3 } from 'three'
import type { Material } from 'three'
import { bolt, boltRect, cylinder, extrude, frameShape, instances, lathe, merge, rectShape, roundedBox, sleeve, tube, withHoles } from '../blocks.ts'
import type { Vec3 } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import { pcmGeometry, pcmMaterial } from './pcm.ts'
import type { PartMap } from '../rig/types.ts'

// An electric-vehicle battery pack, made in code from the building blocks. Y is up, X is the long side, units are metres,
// the pack is centred on the origin with its underside at y = 0. Every size is a parameter; the defaults are those of a
// car pack with 21 x 70 mm cells. Parts touch where they touch in a real pack: the layout below is computed from the
// sizes, never placed by eye, and tests/unit/battery-pack.test.ts checks the contacts and that nothing intersects.

export interface PackParams {
  cell: { diameter: number; height: number }
  pitch: number // centre distance of neighbouring cells
  cellsPerRow: number
  rows: number // rows of cells in a module (hexagonal packing: every other row is shifted half a pitch)
  modulesX: number
  modulesZ: number
  /** A layer of phase change material round the cells (as `Pcm_N`, one per module). Off by default. Its melt is the rig param `melt` (0 to 1): see `pcmParts` and `meltHook`. */
  pcm?: { height?: number }
}
export const defaultPack: PackParams = {
  cell: { diameter: 0.021, height: 0.07 },
  pitch: 0.0225,
  cellsPerRow: 11,
  rows: 21,
  modulesX: 5,
  modulesZ: 2,
}

const T = {
  floor: 0.004, wall: 0.004, plate: 0.012, pad: 0.002, holder: 0.006, side: 0.003, strip: 0.0004, post: 0.003, bar: 0.003,
  flange: 0.006, flangeWidth: 0.022, gasket: 0.0035, lid: 0.003, cross: 0.012, clear: 0.003, margin: 0.003,
}

/** Sizes and positions worked out from the parameters. */
export function packLayout(p: PackParams) {
  const rowPitch = (p.pitch * Math.sqrt(3)) / 2
  const cellsW = (p.cellsPerRow - 1) * p.pitch + p.pitch / 2 + p.cell.diameter // x extent of the cells of one module
  const cellsD = (p.rows - 1) * rowPitch + p.cell.diameter
  const holderW = cellsW + 2 * T.margin
  const holderD = cellsD + 2 * T.margin
  const moduleW = holderW + 2 * T.side
  const moduleD = holderD
  const channel = 0.04 // between the two rows of modules: the cables and the cross link run here
  const electronicsW = 0.2
  const modulesZone = p.modulesX * moduleW + (p.modulesX - 1) * (T.cross + 2 * T.clear)
  const innerX = modulesZone + 2 * T.clear + 0.012 + electronicsW
  const innerZ = p.modulesZ * moduleD + (p.modulesZ - 1) * channel + 2 * T.clear
  const outerX = innerX + 2 * T.wall
  const outerZ = innerZ + 2 * T.wall
  const flangeX = outerX + 2 * T.flangeWidth
  const flangeZ = outerZ + 2 * T.flangeWidth
  const y = {
    floorTop: T.plate + T.floor, // the cooling plate is under the tray floor
    padTop: T.plate + T.floor + T.pad,
    cellsTop: 0,
    stripTop: 0,
    postTop: 0,
    barTop: 0,
    flangeBottom: 0,
    flangeTop: 0,
    gasketTop: 0,
    lidTop: 0,
  }
  y.cellsTop = y.padTop + p.cell.height
  y.stripTop = y.cellsTop + T.strip
  y.postTop = y.stripTop + T.post
  y.barTop = y.postTop + T.bar
  y.flangeTop = 0.112
  y.flangeBottom = y.flangeTop - T.flange
  y.gasketTop = y.flangeTop + T.gasket
  y.lidTop = y.gasketTop + T.lid
  // module columns, left to right, then the electronics at the +x end
  const x0 = -innerX / 2 + T.clear
  const colCentre = (i: number) => x0 + moduleW / 2 + i * (moduleW + T.cross + 2 * T.clear)
  const rowCentre = (k: number) => -innerZ / 2 + T.clear + moduleD / 2 + k * (moduleD + channel)
  const crossCentre = (i: number) => colCentre(i) + moduleW / 2 + T.clear + T.cross / 2 // after column i
  const electronicsX = innerX / 2 - T.clear - electronicsW / 2
  const rowPitchZ = rowPitch
  return {
    ...p, rowPitch: rowPitchZ, cellsW, cellsD, holderW, holderD, moduleW, moduleD, channel, electronicsW, modulesZone, innerX, innerZ, outerX, outerZ, flangeX, flangeZ, y,
    colCentre, rowCentre, crossCentre, electronicsX,
    cellCentres(): [number, number][] {
      const out: [number, number][] = []
      for (let r = 0; r < p.rows; r++) {
        for (let c = 0; c < p.cellsPerRow; c++) {
          out.push([(c - (p.cellsPerRow - 1) / 2) * p.pitch + (r % 2 ? p.pitch / 4 : -p.pitch / 4), (r - (p.rows - 1) / 2) * rowPitchZ])
        }
      }
      return out
    },
  }
}
export type PackLayout = ReturnType<typeof packLayout>

/** The cooling plate's channels: one lane per pass, in at the first lane and out at the last, both at the -x end. Shared by the plate and by anything that flows through it. */
export function coolantLanes(L: PackLayout, lanes = 12) {
  const plateW = L.outerX - 0.03
  const plateD = L.outerZ - 0.03
  const wall = 0.008, rib = 0.01
  const inner = plateD - 2 * wall
  const channel = (inner - (lanes - 1) * rib) / lanes
  const z = Array.from({ length: lanes }, (_, k) => -plateD / 2 + wall + channel / 2 + k * (channel + rib))
  return { lanes, plateW, plateD, wall, rib, channel, z, y: T.plate / 2, xMin: -plateW / 2 + wall, xMax: plateW / 2 - wall, height: T.plate }
}

/** Friendly part names for rigs (see `defineRig`). Pack-level parts plus a family per module part, so one module can be taken apart on its own. */
export const batteryPackParts: PartMap = {
  coolantPlate: 'CoolantPlate',
  plateTop: 'Plate_Top',
  coolantPorts: 'CoolantPorts',
  tray: 'Tray',
  crossMembers: 'CrossMembers',
  modules: { each: 'Module_*' },
  pads: { each: 'Pad_*' },
  cells: { each: 'Cells_*' },
  cans: { each: 'Cans_*' },
  windings: { each: 'Windings_*' },
  holders: { each: 'Holders_*' },
  strips: { each: 'Strips_*' },
  sidePlates: { each: 'SidePlates_*' },
  terminals: { each: 'Terminals_*' },
  busbars: 'Busbars',
  electronics: 'Electronics',
  servicePlug: 'ServicePlug',
  seal: 'Seal',
  lid: 'Lid',
  ventValve: 'VentValve',
  bolts: 'Bolts',
}

/** Part names of the phase change layer, to merge into a rig's `parts` when the pack was built with `pcm`. */
export const pcmParts: PartMap = { pcm: { each: 'Pcm_*' } }

function mesh(name: string, g: BufferGeometry, m: Material, at: Vec3 = [0, 0, 0]): Mesh {
  const o = new Mesh(g, m)
  o.name = name
  o.position.set(...at)
  return o
}
function group(name: string, ...children: Object3D[]): Object3D {
  const o = new Object3D()
  o.name = name
  for (const c of children) o.add(c)
  return o
}
const flat = (w: number, d: number, h: number, r = 0.004, bevel?: number) => extrude(rectShape(w, d, r), h, bevel)

const mats = () => ({
  tray: makeMaterial('brushed', { color: '#aeb4bd', cap: '#7d8794' }),
  plate: makeMaterial('metal', { color: '#cdd2d9', cap: '#9aa6b6' }),
  pad: makeMaterial('rubber', { color: '#56708a', roughness: 0.7, cap: '#6a8cb2' }),
  holder: makeMaterial('plastic', { color: '#2c3138', cap: '#6d7683' }),
  can: makeMaterial('metal', { color: '#d4d8de', roughness: 0.28, cap: '#8f99a6' }),
  winding: makeMaterial('rubber', { color: '#3a2e27', roughness: 0.6, cap: '#a9835f' }),
  wrap: makeMaterial('plastic', { color: '#1b4f9c', roughness: 0.35, cap: '#2f62b0' }),
  cap: makeMaterial('metal', { color: '#eceef1', roughness: 0.2 }),
  nickel: makeMaterial('metal', { color: '#b9bec6', roughness: 0.38, cap: '#8f97a3' }),
  copper: makeMaterial('copper'),
  orange: makeMaterial('rubber', { color: '#f26b1d', roughness: 0.55 }),
  lid: makeMaterial('painted', { color: '#3b4452', cap: '#66738a' }),
  seal: makeMaterial('rubber'),
  steel: makeMaterial('metal', { color: '#9ea5af', roughness: 0.4, cap: '#7b848f' }),
  box: makeMaterial('painted', { color: '#242a33' }),
  connector: makeMaterial('plastic', { color: '#e9e7e2', roughness: 0.4 }),
  accent: makeMaterial('painted', { color: '#f26b1d' }),
})

const CUP_WALL = 0.0003

/** Draws nothing: stands in for a part that is too small to see. */
const EMPTY = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(new Float32Array(9), 3))

/** The steel can: a thin cup, open at the top where the cap button sits. */
function cupProfile(r: number, h: number): [number, number][] {
  const b = 0.0012
  const out: [number, number][] = [[0, 0]]
  for (let k = 0; k <= 3; k++) { const a = -Math.PI / 2 + (Math.PI / 2) * (k / 3); out.push([r - b + b * Math.cos(a), b + b * Math.sin(a)]) }
  for (let k = 0; k <= 3; k++) { const a = (Math.PI / 2) * (k / 3); out.push([r - b + b * Math.cos(a), h - b + b * Math.sin(a)]) }
  out.push([0.0042, h], [0.0042, h - CUP_WALL], [r - CUP_WALL, h - CUP_WALL], [r - CUP_WALL, CUP_WALL], [0, CUP_WALL])
  return out
}

/** The geometry of one module, built once and shared by all of them. */
function moduleGeometry(L: PackLayout, pcm?: { height?: number }) {
  const centres = L.cellCentres()
  const r = L.cell.diameter / 2
  const h = L.cell.height
  const holes = centres.map(([x, z]) => [x, z] as [number, number])
  const holderShape = () => withHoles(rectShape(L.holderW, L.holderD, 0.004), holes, r + 0.00012, 16)
  const canH = h - 0.0012
  const stripL = L.cellsW - L.cell.diameter / 2 // a strip runs along one row of cells
  const strips: BufferGeometry[] = []
  const flatStrips: BufferGeometry[] = []
  for (let row = 0; row < L.rows; row++) {
    const z = (row - (L.rows - 1) / 2) * L.rowPitch
    const shift = row % 2 ? L.pitch / 4 : -L.pitch / 4
    const len = (L.cellsPerRow - 1) * L.pitch + L.cell.diameter - 0.002
    strips.push(extrude(rectShape(len, 0.0165, 0.003), T.strip, 0.0001).translate(shift, 0, z))
    flatStrips.push(extrude(rectShape(len, 0.0165, 0), T.strip, 0, 1).translate(shift, 0, z))
  }
  void stripL
  return {
    can: lathe(cupProfile(r, canH), 20),
    winding: sleeve(r - CUP_WALL, 0.0016, canH - 2 * CUP_WALL, 20).translate(0, CUP_WALL, 0),
    wrap: sleeve(r + 0.00006, r, canH - 0.0016, 20).translate(0, 0.0008, 0),
    cap: cylinder(0.0039, 0.0012 + 0.0002, 0.0002, 16),
    // The same cell for when it is only a few pixels wide: fewer sides and no rounded edges. About a fifth of the triangles.
    far: {
      can: lathe([[0, 0], [r, 0], [r, canH], [0.0042, canH], [0.0042, canH - CUP_WALL], [r - CUP_WALL, canH - CUP_WALL], [r - CUP_WALL, CUP_WALL], [0, CUP_WALL]], 12),
      winding: sleeve(r - CUP_WALL, 0.0016, canH - 2 * CUP_WALL, 12).translate(0, CUP_WALL, 0),
      wrap: sleeve(r + 0.00006, r, canH - 0.0016, 12).translate(0, 0.0008, 0),
      cap: cylinder(0.0039, 0.0014, 0, 8),
    },
    // For cells that are a few pixels wide: a six-sided can; the winding, wrap and cap are inside or too small to see.
    far2: {
      can: lathe([[0, 0], [r, 0], [r, canH], [0, canH]], 6),
      winding: EMPTY,
      wrap: EMPTY,
      cap: EMPTY,
    },
    holderFar: [extrude(withHoles(rectShape(L.holderW, L.holderD, 0.004), holes, r + 0.00012, 8), T.holder, 0, 8), extrude(rectShape(L.holderW, L.holderD, 0.004), T.holder, 0, 4)] as const,
    pcm: pcm ? pcmGeometry(holes, L.holderW - 0.002, L.holderD - 0.002, r + 0.0003, pcm.height ?? L.cell.height * 0.78) : undefined,
    holderBottom: extrude(holderShape(), T.holder, 0.0006, 8),
    holderTop: extrude(holderShape(), T.holder, 0.0006, 8),
    strips: merge(...strips),
    stripsFar: merge(...flatStrips),
    side: roundedBox(T.side, h, L.holderD, 0.0008),
    centres,
  }
}

export function buildBatteryPack(params: Partial<PackParams> = {}): Object3D {
  const p: PackParams = { ...defaultPack, ...params, cell: { ...defaultPack.cell, ...params.cell } }
  const L = packLayout(p)
  const m = mats()
  const y = L.y
  const root = new Object3D()
  root.name = 'BatteryPack'

  // ---- cooling plate under the tray floor: two sheets, a frame and ribs that make a serpentine channel; ports at the -x end ----
  const C = coolantLanes(L)
  const plate = group('CoolantPlate')
  const sheetT = 0.002
  const cavity = T.plate - 2 * sheetT
  plate.add(mesh('Plate_Bottom', flat(C.plateW, C.plateD, sheetT, 0.008, 0.0004), m.plate, [0, 0, 0]))
  plate.add(mesh('Plate_Top', flat(C.plateW, C.plateD, sheetT, 0.008, 0.0004), m.plate, [0, T.plate - sheetT, 0]))
  const box = (name: string, w: number, d: number, x: number, z: number) => mesh(name, roundedBox(w, cavity, d, 0.0004), m.plate, [x, sheetT + cavity / 2, z])
  const innerD = C.plateD - 2 * C.wall
  plate.add(box('Plate_Wall_N', C.plateW, C.wall, 0, -C.plateD / 2 + C.wall / 2), box('Plate_Wall_S', C.plateW, C.wall, 0, C.plateD / 2 - C.wall / 2))
  plate.add(box('Plate_End_W', C.wall, innerD, -C.plateW / 2 + C.wall / 2, 0), box('Plate_End_E', C.wall, innerD, C.plateW / 2 - C.wall / 2, 0))
  const innerL = C.xMax - C.xMin
  const turn = C.channel * 1.3
  for (let k = 0; k < C.lanes - 1; k++) {
    const z = (C.z[k]! + C.z[k + 1]!) / 2
    const len = innerL - turn // a rib stops short at the end where the flow turns round
    const x = k % 2 === 0 ? C.xMin + len / 2 : C.xMax - len / 2
    plate.add(box(`Plate_Rib_${k + 1}`, len, C.rib, x, z))
  }
  root.add(plate)
  const portR = 0.0055
  const ports = group('CoolantPorts')
  for (const [name, z] of [['Inlet', C.z[0]!], ['Outlet', C.z[C.lanes - 1]!]] as const) {
    const out = -C.plateW / 2 - 0.06
    ports.add(mesh(`Port_${name}`, tube([[-C.plateW / 2, C.y, z], [out, C.y, z]], portR, { radial: 24 }), m.steel))
    for (const dx of [0.012, 0.024]) {
      ports.add(mesh(`Port_${name}_Barb${dx}`, cylinder(portR + 0.0018, 0.004, 0.0008, 24).rotateZ(Math.PI / 2), m.steel, [out + dx, C.y, z]))
    }
  }
  root.add(ports)

  // ---- tray: floor, four walls, flange, and the cross members that stand on the floor between the module columns ----
  const floor = mesh('Tray_Floor', flat(L.outerX, L.outerZ, T.floor, 0.01), m.tray, [0, T.plate, 0])
  const wallH = y.flangeBottom - y.floorTop
  const longWall = (name: string, z: number) => mesh(name, roundedBox(L.outerX, wallH, T.wall, 0.001), m.tray, [0, y.floorTop + wallH / 2, z])
  const endZ = L.outerZ - 2 * T.wall
  const endWall = (name: string, x: number) => mesh(name, roundedBox(T.wall, wallH, endZ, 0.001), m.tray, [x, y.floorTop + wallH / 2, 0])
  const wallX = L.outerX / 2 - T.wall / 2
  const flange = mesh('Tray_Flange', extrude(frameShape(L.flangeX, L.flangeZ, T.flangeWidth + T.wall, 0.012), T.flange, 0.0008), m.tray, [0, y.flangeBottom, 0])
  const crossH = y.cellsTop - y.floorTop - 0.004
  const tray = group('Tray', floor, longWall('Tray_Wall_N', -L.outerZ / 2 + T.wall / 2), longWall('Tray_Wall_S', L.outerZ / 2 - T.wall / 2), endWall('Tray_Wall_W', -wallX), endWall('Tray_Wall_E', wallX), flange)
  const cross = group('CrossMembers')
  for (let i = 0; i < p.modulesX; i++) {
    cross.add(mesh(`CrossMember_${i + 1}`, roundedBox(T.cross, crossH, L.innerZ, 0.0012), m.tray, [L.crossCentre(i), y.floorTop + crossH / 2, 0]))
  }
  tray.add(cross)
  root.add(tray)

  // ---- modules ----
  const g = moduleGeometry(L, p.pcm)
  const pcmMat = p.pcm ? pcmMaterial({ pitch: L.pitch, rowPitch: L.rowPitch, cellsPerRow: L.cellsPerRow, rows: L.rows, radius: L.cell.diameter / 2, clearance: 0.0003, halfW: L.holderW / 2, halfD: L.holderD / 2 }) : undefined
  const cellMatrices = g.centres.map(([x, z]) => new Matrix4().makeTranslation(x, 0, z))
  const mkInstanced = (name: string, geo: BufferGeometry, mat: Material, dy = 0): InstancedMesh => {
    const im = new InstancedMesh(geo, mat, cellMatrices.length)
    cellMatrices.forEach((mx, i) => im.setMatrixAt(i, dy ? mx.clone().multiply(new Matrix4().makeTranslation(0, dy, 0)) : mx))
    im.instanceMatrix.needsUpdate = true
    im.name = name
    const key = name.split('_')[0]!.toLowerCase().replace(/s$/, '')
    const far = (g.far as Record<string, BufferGeometry>)[key]
    if (far) im.userData.lod = { far, far2: (g.far2 as Record<string, BufferGeometry>)[key], size: p.cell.diameter }
    return im
  }
  const midRow = Math.floor(L.rows / 2)
  const postZ = (midRow - (L.rows - 1) / 2) * L.rowPitch
  const postOffset = (midRow % 2 ? L.pitch / 4 : -L.pitch / 4)
  const postXs = [postOffset - ((L.cellsPerRow - 1) / 2) * L.pitch, postOffset + ((L.cellsPerRow - 1) / 2) * L.pitch]
  let n = 0
  const moduleNodes: Object3D[][] = []
  for (let k = 0; k < p.modulesZ; k++) {
    moduleNodes.push([])
    for (let i = 0; i < p.modulesX; i++) {
      n++
      const mod = group(`Module_${n}`)
      mod.position.set(L.colCentre(i), y.padTop, L.rowCentre(k))
      const cells = group(`Cells_${n}`, mkInstanced(`Cans_${n}`, g.can, m.can), mkInstanced(`Windings_${n}`, g.winding, m.winding), mkInstanced(`Wraps_${n}`, g.wrap, m.wrap), mkInstanced(`Caps_${n}`, g.cap, m.cap, p.cell.height - 0.0014))
      const holderLod = <M extends Object3D>(o: M): M => { o.userData.lod = { far: g.holderFar[0], far2: g.holderFar[1], size: p.cell.diameter }; return o }
      const holders = group(`Holders_${n}`, holderLod(mesh(`HolderBottom_${n}`, g.holderBottom, m.holder)), holderLod(mesh(`HolderTop_${n}`, g.holderTop, m.holder, [0, p.cell.height - T.holder, 0])))
      const strips = mesh(`Strips_${n}`, g.strips, m.nickel, [0, p.cell.height, 0])
      strips.userData.lod = { far: g.stripsFar, far2: g.stripsFar, size: p.cell.diameter }
      const sx = L.holderW / 2 + T.side / 2
      const side = group(`SidePlates_${n}`, mesh(`SidePlate_${n}_W`, g.side, m.tray, [-sx, p.cell.height / 2, 0]), mesh(`SidePlate_${n}_E`, g.side, m.tray, [sx, p.cell.height / 2, 0]))
      const terminals = group(`Terminals_${n}`)
      for (const [j, x] of postXs.entries()) {
        terminals.add(mesh(`Terminal_${n}_${j ? 'E' : 'W'}`, cylinder(0.0045, T.post, 0.0006, 24), m.copper, [x, p.cell.height + T.strip, postZ]))
      }
      if (g.pcm && pcmMat) mod.add(mesh(`Pcm_${n}`, g.pcm, pcmMat, [0, T.holder, 0]))
      mod.add(cells, holders, strips, side, terminals, mesh(`Pad_${n}`, flat(L.holderW, L.holderD, T.pad, 0.004, 0.0003), m.pad, [0, -T.pad, 0]))
      root.add(mod)
      moduleNodes[k]!.push(mod)
    }
  }

  // ---- high-voltage busbars between the modules (flat copper on the terminal posts) and cables to the electronics ----
  const bus = group('Busbars')
  const barY = y.postTop
  const barW = 0.018
  const terminalX = (col: number, j: 0 | 1) => L.colCentre(col) + postXs[j]!
  const barZ = (row: number) => L.rowCentre(row) + postZ
  let b = 0
  for (let k = 0; k < p.modulesZ; k++) {
    for (let i = 0; i < p.modulesX - 1; i++) {
      const xa = terminalX(i, 1), xb = terminalX(i + 1, 0)
      bus.add(mesh(`Bar_${++b}`, roundedBox(xb - xa + 0.009, T.bar, barW, 0.0008), m.copper, [(xa + xb) / 2, barY + T.bar / 2, barZ(k)]))
    }
  }
  // the first row meets the second at the far (+x) end
  const xe = terminalX(p.modulesX - 1, 1)
  const zA = barZ(0), zB = barZ(p.modulesZ - 1)
  bus.add(mesh('Bar_Link', roundedBox(barW, T.bar, zB - zA + barW, 0.0008), m.copper, [xe, barY + T.bar / 2, (zA + zB) / 2]))
  root.add(bus)

  // ---- electronics ----
  const ex = L.electronicsX
  const housingH = y.postTop + 0.004 - y.floorTop
  const housing = mesh('BMS_Housing', roundedBox(L.electronicsW - 0.02, housingH, L.innerZ * 0.72, 0.003), m.box, [ex, y.floorTop + housingH / 2, 0])
  const conn = (name: string, z: number) => mesh(name, roundedBox(0.02, 0.026, 0.06, 0.002), m.connector, [ex - (L.electronicsW - 0.02) / 2 - 0.005, y.floorTop + housingH * 0.55, z])
  const contactor = mesh('Contactor', roundedBox(0.09, 0.05, 0.09, 0.004), m.accent, [ex, y.floorTop + 0.025, L.innerZ / 2 - T.clear - 0.06])
  const electronics = group('Electronics', housing, conn('Connector_A', -0.15), conn('Connector_B', 0.1), contactor)
  root.add(electronics)

  // ---- service plug on the +x end wall ----
  const plug = group('ServicePlug')
  const plugY = y.floorTop + wallH / 2
  const px = L.outerX / 2
  plug.add(mesh('Plug_Base', cylinder(0.034, 0.012, 0.002, 36).rotateZ(-Math.PI / 2), m.box, [px, plugY, 0]))
  plug.add(mesh('Plug_Body', cylinder(0.026, 0.03, 0.004, 36).rotateZ(-Math.PI / 2), m.accent, [px + 0.012, plugY, 0]))
  plug.add(mesh('Plug_Handle', roundedBox(0.012, 0.012, 0.075, 0.003), m.accent, [px + 0.042 + 0.006, plugY, 0]))
  root.add(plug)

  // ---- seal, lid, vent, bolts ----
  root.add(mesh('Seal', extrude(frameShape(L.flangeX, L.flangeZ, T.flangeWidth + T.wall, 0.012), T.gasket, 0.0008), m.seal, [0, y.flangeTop, 0]))
  const lid = group('Lid', mesh('Lid_Plate', flat(L.flangeX, L.flangeZ, T.lid, 0.012, 0.0008), m.lid, [0, y.gasketTop, 0]))
  const ribW = 0.02, ribH = 0.003
  const ribs: [number, number, number, number][] = [] // x, z, length x, length z
  for (let i = 0; i < p.modulesX; i++) ribs.push([L.crossCentre(i), 0, ribW, L.innerZ - 0.1])
  ribs.push([0, 0, L.innerX - 0.1, ribW])
  ribs.forEach(([x, z, lx, lz], i) => lid.add(mesh(`Lid_Rib_${i + 1}`, flat(lx, lz, ribH, 0.006, 0.0008), m.lid, [x, y.lidTop, z])))
  root.add(lid)
  const vent = mesh('VentValve', lathe([[0, 0], [0.026, 0], [0.026, 0.003], [0.02, 0.005], [0.02, 0.008], [0.009, 0.0095], [0, 0.0095]], 40), m.connector, [-L.innerX * 0.28, y.lidTop, L.innerZ * 0.3])
  root.add(vent)
  const b0 = bolt(0.011, 0.0045, 0.0016)
  const boltPlaces = boltRect(L.flangeX - T.flangeWidth, L.flangeZ - T.flangeWidth, 0.095).map(([x, z]) => [x, y.lidTop, z] as [number, number, number])
  const bolts = instances(b0, m.steel, boltPlaces)
  bolts.name = 'Bolts'
  root.add(bolts)

  root.traverse((o) => {
    if ((o as Mesh).isMesh) o.castShadow = true
  })
  void Vector3
  return root
}
