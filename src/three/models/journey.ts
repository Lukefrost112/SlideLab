import { Matrix4, Mesh, Object3D } from 'three'
import type { InstancedMesh } from 'three'
import { sleeve } from '../blocks.ts'
import { makeMaterial } from '../look/materials.ts'
import type { PartMap } from '../rig/types.ts'
import { batteryPackParts, buildBatteryPack, defaultPack, packLayout } from './battery-pack.ts'
import type { PackParams } from './battery-pack.ts'
import { buildCell, cellParts } from './cell.ts'

// One model for the journey from the whole pack to one cell: the battery pack, with one of its cells taken out of its module's
// instanced cells and replaced, in the same place, by a fully detailed cell (buildCell). Same size, same position, same sleeve:
// the cell you see at the end is the cell that sits in the module you saw before, not a look-alike next to it. Cells are
// numbered the way the module's own cells are (row by row), modules the way the pack numbers them (row by row, from 1).

export interface JourneyParams {
  pack?: Partial<PackParams>
  /** Which module holds the detailed cell (1-based, as `Module_N`). Default: the middle one of the second row, the row a section through the pack cuts. */
  module?: number
  /** Which cell of that module (row, column; 0-based). Default: the middle row, whose centre is on the module's centre line. */
  cell?: { row: number; col: number }
}

const CAP = (s: string) => s[0]!.toUpperCase() + s.slice(1)

/** Part names of the journey model: the pack's, plus `heroCell` and its parts as `cellCan`, `cellElectrodes`, ... */
export function journeyParts(): PartMap {
  const out: PartMap = { ...batteryPackParts, heroCell: 'HeroCell', cellWrap: 'Wrap' }
  for (const [k, v] of Object.entries(cellParts('cylindrical'))) out[`cell${CAP(k)}`] = v
  return out
}

/** Where the detailed cell is: the module it is in, its number among that module's cells, and its position in the pack (the middle of its base). */
export function journeyCell(params: JourneyParams = {}) {
  const p: PackParams = { ...defaultPack, ...params.pack, cell: { ...defaultPack.cell, ...params.pack?.cell } }
  const L = packLayout(p)
  const module = params.module ?? p.modulesX + Math.ceil(p.modulesX / 2)
  const row = params.cell?.row ?? Math.floor(L.rows / 2)
  const col = params.cell?.col ?? Math.floor(L.cellsPerRow / 2)
  if (module < 1 || module > p.modulesX * p.modulesZ) throw new Error(`journey: module must be 1 to ${p.modulesX * p.modulesZ}, not ${module}`)
  if (row < 0 || row >= L.rows || col < 0 || col >= L.cellsPerRow) throw new Error(`journey: cell row 0 to ${L.rows - 1} and column 0 to ${L.cellsPerRow - 1}, not ${row}, ${col}`)
  const index = row * L.cellsPerRow + col
  const [cx, cz] = L.cellCentres()[index]!
  const i = (module - 1) % p.modulesX, k = Math.floor((module - 1) / p.modulesX)
  const position: [number, number, number] = [L.colCentre(i) + cx, L.y.padTop, L.rowCentre(k) + cz]
  return { module, row, col, index, position, layout: L, params: p }
}

export function buildJourney(params: JourneyParams = {}): Object3D {
  const at = journeyCell(params)
  const root = buildBatteryPack(at.params)
  // The module's own copy of that cell is switched off (an instance with no size) ...
  const off = new Matrix4().makeScale(0, 0, 0)
  root.traverse((o) => {
    if (new RegExp(`^(Cans|Windings|Wraps|Caps)_${at.module}$`).test(o.name)) {
      const im = o as InstancedMesh
      im.setMatrixAt(at.index, off)
      im.instanceMatrix.needsUpdate = true
    }
  })
  // ... and the detailed one stands in its place, with the same blue sleeve.
  const { diameter, height } = at.params.cell
  const cell = buildCell({ kind: 'cylindrical', diameter, height })
  const wrap = new Mesh(sleeve(diameter / 2 + 0.00006, diameter / 2, height - 0.0016, 28).translate(0, 0.0008, 0), makeMaterial('plastic', { color: '#1b4f9c', roughness: 0.35, cap: '#2f62b0' }))
  wrap.name = 'Wrap'
  cell.add(wrap)
  cell.name = 'HeroCell'
  cell.position.set(...at.position)
  cell.traverse((o) => { if ((o as Mesh).isMesh) o.castShadow = true })
  root.add(cell)
  return root
}
