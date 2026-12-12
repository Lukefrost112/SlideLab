import { defineRig, journeyCell, journeyParts } from 'slidelab'
import type { HeatField } from 'slidelab'
import { CELL_TEMPERATURE } from './cell.ts'

// The journey: the pack, a section through it, one module, one cell inside that module, the heat inside the cell. One rig, one model.
const at = journeyCell()
const L = at.layout
export const HERO = { module: at.module, name: `modules.${at.module}` }
const [hx, hy, hz] = at.position
const h = L.cell.height, d = L.cell.diameter

/** The core of the cell is hottest, the heat falls toward the can: a ridge of soft spots up the cell's axis. */
const field: HeatField = {
  base: 30,
  spots: Array.from({ length: 6 }, (_, i) => ({ at: [hx, hy + h * (0.16 + (0.68 * i) / 5), hz] as [number, number, number], radius: d * 0.55, value: 8 })),
}
const outside = ['lid', 'seal', 'bolts', 'ventValve']
const others = Array.from({ length: L.modulesX * L.modulesZ }, (_, i) => `modules.${i + 1}`).filter((n) => n !== HERO.name)
/** Everything of the pack: at the last scales it is out of the picture, the cell stays. */
const pack = ['modules', ...others, 'coolantPlate', 'plateTop', 'coolantPorts', 'tray', 'crossMembers', 'busbars', 'electronics', 'servicePlug', ...outside]
// What of the module is left after the cut: from its far wall to the plane, the whole height. The camera fits this box, not the whole module,
// otherwise it leaves room for the half that is cut away.
const mi = (at.module - 1) % at.params.modulesX, mk = Math.floor((at.module - 1) / at.params.modulesX)
const mc: [number, number] = [L.colCentre(mi), L.rowCentre(mk)]
const cutZ = L.rowCentre(1)
const moduleBox: [[number, number, number], [number, number, number]] = [
  [mc[0] - L.holderW / 2, 0, Math.min(mc[1] - L.holderD / 2, cutZ)],
  [mc[0] + L.holderW / 2, L.y.padTop + L.cell.height + 0.012, Math.min(mc[1] + L.holderD / 2, cutZ)],
]
const cut = { normal: [0, 0, 1] as [number, number, number], at: L.rowCentre(1), cap: 'solid' as const }

export const journey = defineRig({
  parts: journeyParts(),
  cameras: {
    hero: { position: [1.2, 1.25, 1.9], target: [0, 0.03, 0], fov: 28 },
    front: { position: [0.45, 1.0, 1.9], target: [0, 0.03, 0], fov: 28 },
    close: { position: [0.3, 0.35, 0.9], target: [0, 0, 0], fov: 28 },
  },
  states: {
    pack: { frame: { left: 0.05, right: 0, top: 0.31, bottom: 0.03 }, camera: { fit: 'all', from: 'hero', yaw: 34, margin: 1.04 } },
    section: { frame: { left: 0, right: 0, top: 0.24, bottom: 0.03 }, camera: { fit: 'all', from: 'front', yaw: 14, pitch: 28, margin: 1.06 }, cut },
    module: {
      frame: { left: 0.3, right: 0.2, top: 0.08, bottom: 0.08 }, hide: [...outside, ...others, 'busbars', 'electronics', 'servicePlug', 'crossMembers', 'tray', 'coolantPlate', 'coolantPorts'], cut,
      camera: { fit: HERO.name, box: moduleBox, from: 'front', yaw: -24, pitch: 34, margin: 1.0 },
    },
    cell: {
      frame: { left: 0.3, right: 0.2, top: 0.08, bottom: 0.08 }, hide: pack, cut,
      camera: { fit: 'heroCell', from: 'close', yaw: 4, pitch: 8, margin: 1.12 },
    },
    heat: {
      frame: { left: 0.3, right: 0.2, top: 0.08, bottom: 0.08 }, hide: pack, cut,
      camera: { fit: 'heroCell', from: 'close', yaw: 4, pitch: 8, margin: 1.12 },
      heat: { field, range: CELL_TEMPERATURE.range, ramp: CELL_TEMPERATURE.ramp },
    },
  },
})
