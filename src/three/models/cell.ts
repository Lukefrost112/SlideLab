import { BufferGeometry, Mesh, Object3D } from 'three'
import type { Material } from 'three'
import { cylinder, extrude, frameShape, lathe, merge, rectShape, roundedBox, sleeve } from '../blocks.ts'
import type { Vec3 } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import type { PartMap } from '../rig/types.ts'

// One battery cell, three shapes from one function. Y is up, metres, the cell stands on y = 0 and is centred on x = z = 0.
// Neutral: no brands, sizes are parameters (the defaults are those of common cells of each shape). Layers inside are thicker than
// real ones (a real separator is a few hundredths of a millimetre) so that a cut shows them; the order and the contacts are real:
// anode | separator | cathode | separator, copper foil inside the anode, aluminium foil inside the cathode, tabs from each foil
// to its terminal, a vent that opens before the case does. Every part is a closed solid, so a section shows solid faces.

export type CellKind = 'cylindrical' | 'prismatic' | 'pouch'
export interface CellParams {
  kind: CellKind
  /** Cylindrical: diameter and height. */
  diameter?: number
  /** Prismatic and pouch: width (x), height (y), thickness (z). Cylindrical: height only. */
  width?: number
  height?: number
  thickness?: number
}

export const defaultCell = {
  cylindrical: { diameter: 0.021, height: 0.07 },
  prismatic: { width: 0.12, height: 0.09, thickness: 0.028 },
  pouch: { width: 0.1, height: 0.14, thickness: 0.009 },
} as const

/** Friendly part names for rigs: the same names in every shape that has the part. */
export function cellParts(kind: CellKind): PartMap {
  const common: PartMap = {
    electrodes: 'Electrodes', anode: 'Anode', separator: 'Separator', cathode: 'Cathode', anodeFoil: 'AnodeFoil', cathodeFoil: 'CathodeFoil',
    positiveTerminal: 'PositiveTerminal', negativeTerminal: 'NegativeTerminal',
  }
  if (kind === 'cylindrical') return { ...common, can: 'Can', insulator: 'Insulator', vent: 'Vent', mandrel: 'Mandrel' }
  if (kind === 'prismatic') return { ...common, can: 'Can', lid: 'Lid', insulator: 'Insulator', vent: 'Vent' }
  return { ...common, pouch: 'Pouch', insulator: 'Tape' }
}

const mats = () => ({
  can: makeMaterial('metal', { color: '#d4d8de', roughness: 0.28, cap: '#8f99a6' }),
  lid: makeMaterial('metal', { color: '#c4c9d1', roughness: 0.3, cap: '#8f99a6' }),
  pouch: makeMaterial('metal', { color: '#aeb7c4', roughness: 0.45, cap: '#6c7a90' }),
  anode: makeMaterial('rubber', { color: '#2b2e33', roughness: 0.8, cap: '#3d4047' }),
  cathode: makeMaterial('rubber', { color: '#3c3550', roughness: 0.8, cap: '#7467a6' }),
  separator: makeMaterial('plastic', { color: '#ece6d6', roughness: 0.6, cap: '#f1ecde' }),
  anodeFoil: makeMaterial('copper', { cap: '#f0b08a' }),
  cathodeFoil: makeMaterial('metal', { color: '#d9dde3', cap: '#e1e4e9' }),
  positive: makeMaterial('metal', { color: '#e6e8ec', roughness: 0.2, cap: '#e1e4e9' }),
  negative: makeMaterial('copper', { cap: '#f0b08a' }),
  insulator: makeMaterial('plastic', { color: '#1d2026', cap: '#6d7683' }),
  vent: makeMaterial('painted', { color: '#f26b1d', cap: '#f59a63' }),
  tape: makeMaterial('plastic', { color: '#d9c58b', roughness: 0.5, cap: '#e7dbb0' }),
  mandrel: makeMaterial('plastic', { color: '#8b929e', cap: '#c3c8d0' }),
})

function node(name: string, ...children: Object3D[]): Object3D {
  const o = new Object3D()
  o.name = name
  for (const c of children) o.add(c)
  return o
}
const mesh = (name: string, g: BufferGeometry, m: Material): Mesh => { const o = new Mesh(g, m); o.name = name; return o }

/** A box from its extents: x0..x1, y0..y1, z0..z1. */
function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BufferGeometry {
  return roundedBox(x1 - x0, y1 - y0, z1 - z0, 0.00004).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
}

/** Layers across a thickness: n repeats of anode coat, copper foil, anode coat, separator, cathode coat, aluminium foil, cathode coat, separator. */
const RATIOS = [['anode', 0.19], ['anodeFoil', 0.053], ['anode', 0.19], ['separator', 0.064], ['cathode', 0.19], ['cathodeFoil', 0.053], ['cathode', 0.19], ['separator', 0.064]] as const
type Layer = 'anode' | 'anodeFoil' | 'cathode' | 'cathodeFoil' | 'separator'
function flatLayers(z0: number, z1: number, units: number): { kind: Layer; a: number; b: number }[] {
  const u = (z1 - z0) / units
  const out: { kind: Layer; a: number; b: number }[] = []
  let z = z0
  for (let n = 0; n < units; n++) for (const [kind, k] of RATIOS) { out.push({ kind, a: z, b: z + k * u }); z += k * u }
  return out
}

const CUP_WALL = 0.0005

/** Cylindrical: a steel cup, a jelly roll (concentric layers here), collectors top and bottom, a vent disc, a gasket and a cap. */
function cylindrical(p: CellParams): Object3D {
  const d = p.diameter ?? defaultCell.cylindrical.diameter, h = p.height ?? defaultCell.cylindrical.height
  const r = d / 2, w = CUP_WALL, m = mats()
  const canH = h - 0.0015
  const b = Math.min(0.0012, r * 0.2)
  const profile: [number, number][] = [[0, 0]]
  for (let k = 0; k <= 3; k++) { const a = -Math.PI / 2 + (Math.PI / 2) * (k / 3); profile.push([r - b + b * Math.cos(a), b + b * Math.sin(a)]) }
  for (let k = 0; k <= 3; k++) { const a = (Math.PI / 2) * (k / 3); profile.push([r - b + b * Math.cos(a), canH - b + b * Math.sin(a)]) }
  profile.push([0.0042, canH], [0.0042, canH - w], [r - w, canH - w], [r - w, w], [0, w])
  const can = mesh('Can', lathe(profile, 28), m.can)
  const insulator = mesh('Insulator', sleeve(r - w, 0.0046, 0.0012, 28).translate(0, canH - 0.0016, 0), m.insulator)
  const positive = mesh('PositiveTerminal', cylinder(0.0039, 0.0017, 0.0003, 20).translate(0, canH - 0.0003, 0), m.positive)
  const negative = mesh('NegativeTerminal', cylinder(0.0055, 0.0004, 0.0001, 20).translate(0, -0.0004, 0), m.negative)
  const vent = mesh('Vent', cylinder(0.0034, 0.0004, 0.0001, 20).translate(0, canH - 0.0032, 0), m.vent)
  // The jelly roll: from the outside in, anode, separator, cathode, separator, round the centre pin.
  const ro = r - w - 0.0004, ri = 0.0022
  const y0 = w + 0.0007, y1 = canH - 0.0052
  const t = [['anode', 0.0006], ['separator', 0.00015], ['cathode', 0.0006], ['separator', 0.00015]] as const
  const rings: Record<string, BufferGeometry[]> = { anode: [], separator: [], cathode: [] }
  let at = ro, k = 0
  while (at - t[k % 4]![1] > ri) {
    const [kind, th] = t[k % 4]!
    rings[kind]!.push(sleeve(at, at - th, y1 - y0, 28).translate(0, y0, 0))
    at -= th
    k++
  }
  const winding = node('Electrodes',
    mesh('Anode', merge(...rings.anode!), m.anode), mesh('Separator', merge(...rings.separator!), m.separator), mesh('Cathode', merge(...rings.cathode!), m.cathode),
    mesh('Mandrel', sleeve(at, 0.0007, y1 - y0, 20).translate(0, y0, 0), m.mandrel),
    mesh('AnodeFoil', cylinder(ro, 0.0004, 0.0001, 28).translate(0, w + 0.0002, 0), m.anodeFoil),
    mesh('CathodeFoil', cylinder(ro, 0.0004, 0.0001, 28).translate(0, y1 + 0.0004, 0), m.cathodeFoil),
  )
  return node('Cell', can, winding, insulator, vent, positive, negative)
}

/** Prismatic: a rectangular can with a lid, a flat stack of layers (tabs up to the terminals), two terminal posts and a vent plate in the lid. */
function prismatic(p: CellParams): Object3D {
  const W = p.width ?? defaultCell.prismatic.width, H = p.height ?? defaultCell.prismatic.height, T = p.thickness ?? defaultCell.prismatic.thickness
  const m = mats()
  const wall = 0.0008, lidT = 0.002, canH = H - lidT
  const corner = Math.min(0.003, T / 3)
  const canG = merge(extrude(frameShape(W, T, wall, corner), canH, 0.0003), extrude(rectShape(W, T, corner), wall, 0.0002))
  const can = mesh('Can', canG, m.can)
  const lid = mesh('Lid', extrude(rectShape(W, T, corner), lidT, 0.0003).translate(0, canH, 0), m.lid)
  const insulator = mesh('Insulator', extrude(rectShape(W - 2 * wall - 0.0004, T - 2 * wall - 0.0004, 0.002), 0.0012, 0.0002).translate(0, canH - 0.0012, 0), m.insulator)
  const x1 = W / 2 - wall - 0.0012, zz = T / 2 - wall - 0.0008
  const yb = wall + 0.0006, yt = canH - 0.0012 - 0.0065
  const groups: Record<Layer, BufferGeometry[]> = { anode: [], anodeFoil: [], cathode: [], cathodeFoil: [], separator: [] }
  for (const l of flatLayers(-zz, zz, 5)) {
    const foil = l.kind === 'anodeFoil' || l.kind === 'cathodeFoil'
    groups[l.kind].push(box(-x1, x1, yb, yt + (foil ? 0 : 0), l.a, l.b))
    // The foil goes on past the coating at one end, up to its terminal.
    if (l.kind === 'anodeFoil') groups.anodeFoil.push(box(-W * 0.3 - 0.009, -W * 0.3 + 0.009, yt, canH - 0.0012, l.a, l.b))
    if (l.kind === 'cathodeFoil') groups.cathodeFoil.push(box(W * 0.3 - 0.009, W * 0.3 + 0.009, yt, canH - 0.0012, l.a, l.b))
  }
  const stack = node('Electrodes', ...(Object.keys(groups) as Layer[]).map((k) => mesh(k[0]!.toUpperCase() + k.slice(1), merge(...groups[k]), m[k])))
  const post = (x: number, mat: Material, name: string) => mesh(name, merge(cylinder(0.0075, 0.0016, 0.0003, 24).translate(x, canH + lidT, 0), cylinder(0.0042, 0.0042, 0.0004, 20).translate(x, canH + lidT + 0.0016, 0)), mat)
  const vent = mesh('Vent', box(-0.016, 0.016, canH + lidT - 0.0003, canH + lidT + 0.0004, -0.005, 0.005), m.vent)
  return node('Cell', can, lid, insulator, stack, vent, post(W * 0.3, m.positive, 'PositiveTerminal'), post(-W * 0.3, m.negative, 'NegativeTerminal'))
}

/** Pouch: a thin foil envelope sealed on all sides, a flat stack inside, and two flat tabs out of the top seal. */
function pouch(p: CellParams): Object3D {
  const W = p.width ?? defaultCell.pouch.width, H = p.height ?? defaultCell.pouch.height, T = p.thickness ?? defaultCell.pouch.thickness
  const m = mats()
  const film = 0.0006, seal = 0.005, top = 0.008
  const shell = merge(
    box(-W / 2, W / 2, 0, H - top, -T / 2, -T / 2 + film), box(-W / 2, W / 2, 0, H - top, T / 2 - film, T / 2),
    box(-W / 2, -W / 2 + seal, 0, H - top, -T / 2, T / 2), box(W / 2 - seal, W / 2, 0, H - top, -T / 2, T / 2), box(-W / 2, W / 2, 0, seal, -T / 2, T / 2),
    box(-W / 2, W / 2, H - top - film, H - top, -T / 2, T / 2), // the body is closed at the top; above it the two films are pressed into one flat seam
    box(-W / 2, W / 2, H - top, H, -film * 1.2, film * 1.2),
  )
  const x1 = W / 2 - seal - 0.0006, zz = T / 2 - film - 0.0004
  const yb = seal + 0.0006, yt = H - top - 0.002
  const groups: Record<Layer, BufferGeometry[]> = { anode: [], anodeFoil: [], cathode: [], cathodeFoil: [], separator: [] }
  const tabW = 0.014, tx = W * 0.25
  for (const l of flatLayers(-zz, zz, 3)) {
    groups[l.kind].push(box(-x1, x1, yb, yt, l.a, l.b))
    if (l.kind === 'anodeFoil') groups.anodeFoil.push(box(-tx - tabW / 2, -tx + tabW / 2, yt, H - top + 0.003, l.a, l.b))
    if (l.kind === 'cathodeFoil') groups.cathodeFoil.push(box(tx - tabW / 2, tx + tabW / 2, yt, H - top + 0.003, l.a, l.b))
  }
  const stack = node('Electrodes', ...(Object.keys(groups) as Layer[]).map((k) => mesh(k[0]!.toUpperCase() + k.slice(1), merge(...groups[k]), m[k])))
  const tab = (x: number, mat: Material, name: string) => mesh(name, box(x - tabW / 2, x + tabW / 2, H - top + 0.002, H + 0.014, -0.0003, 0.0003), mat)
  const tape = mesh('Tape', merge(box(tx - 0.012, tx + 0.012, H - top - 0.001, H - 0.001, -film * 1.8, film * 1.8), box(-tx - 0.012, -tx + 0.012, H - top - 0.001, H - 0.001, -film * 1.8, film * 1.8)), m.tape)
  return node('Cell', mesh('Pouch', shell, m.pouch), stack, tape, tab(tx, m.positive, 'PositiveTerminal'), tab(-tx, m.negative, 'NegativeTerminal'))
}

/** One cell, cylindrical, prismatic or pouch. Parts are named as in `cellParts(kind)`. */
export function buildCell(params: CellParams): Object3D {
  switch (params.kind) {
    case 'cylindrical': return cylindrical(params)
    case 'prismatic': return prismatic(params)
    case 'pouch': return pouch(params)
    default: throw new Error(`buildCell: kind must be cylindrical, prismatic or pouch, not "${String((params as { kind: unknown }).kind)}"`)
  }
}
export type { Vec3 }
