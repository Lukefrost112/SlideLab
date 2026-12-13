import { cellParts, defaultCell, defineRig } from 'slidelab'
import type { CellKind, HeatField, StateDef } from 'slidelab'

// One rig per cell shape: whole, taken apart, cut open, and with the heat inside.
export const CELL_TEMPERATURE = { range: [25, 60] as [number, number], ramp: 'thermal' as const, unit: '°C' }

/** Size of each shape (m), for the camera. */
export const cellSize = {
  cylindrical: { w: defaultCell.cylindrical.diameter, h: defaultCell.cylindrical.height, t: defaultCell.cylindrical.diameter },
  prismatic: { w: defaultCell.prismatic.width, h: defaultCell.prismatic.height, t: defaultCell.prismatic.thickness },
  pouch: { w: defaultCell.pouch.width, h: defaultCell.pouch.height, t: defaultCell.pouch.thickness },
} as const

/** The core is the hottest place and the heat falls off toward the case: a ridge of soft spots up the middle of the cell. */
export function coreHeat(kind: CellKind): HeatField {
  const s = cellSize[kind]
  const r = kind === 'cylindrical' ? s.w * 0.55 : s.t * 1.6
  const n = 6
  const spots = Array.from({ length: n }, (_, i) => ({ at: [0, s.h * (0.16 + (0.68 * i) / (n - 1)), 0] as [number, number, number], radius: r, value: 8 }))
  return { base: 30, spots }
}

/** Where parts go when the cell is taken apart, in millimetres [x, y, z]: the stack leaves the case upward, the parts of the top leave above it in the order they sit. */
const lift: Record<CellKind, Record<string, [number, number, number]>> = {
  cylindrical: { negativeTerminal: [-62, -10, 0], electrodes: [0, 64, 0], insulator: [30, 66, 0], vent: [52, 74, 0], positiveTerminal: [74, 82, 0] },
  prismatic: { negativeTerminal: [-30, 150, 0], positiveTerminal: [30, 150, 0], vent: [0, 130, 0], lid: [0, 112, 0], insulator: [0, 96, 0], electrodes: [0, 78, 0] },
  pouch: { negativeTerminal: [-30, 74, 0], positiveTerminal: [30, 74, 0], insulator: [0, 56, 0], electrodes: [0, 90, 0] },
}

export function cellRig(kind: CellKind) {
  const s = cellSize[kind]
  const d = Math.max(s.h, s.w) * 4.2
  const mv: Record<string, [number, number, number]> = {}
  for (const [k, v] of Object.entries(lift[kind])) mv[k] = [v[0] / 1000, v[1] / 1000, v[2] / 1000]
  const view = { position: [d * 0.55, s.h * 0.8 + d * 0.25, d * 0.85] as [number, number, number], target: [0, s.h * 0.48, 0] as [number, number, number], fov: 28 }
  const core = { normal: [0, 0, 1] as [number, number, number], at: 0 } // through the middle, front half removed
  // A round cell is cut down its axis. A flat cell is cut across its layers (a horizontal section), close up, so that the layers are wide enough to see.
  const flat = kind !== 'cylindrical'
  const y = s.h * 0.55
  const layers: StateDef = flat
    ? { camera: { fit: 'all', box: [[-s.w / 2 - 0.001, y - 0.004, -s.t / 2 - 0.001], [-s.w / 2 + 0.035, y + 0.012, s.t / 2 + 0.001]], from: 'hero', yaw: 10, pitch: 40, margin: 1.15 }, cut: { normal: [0, 1, 0], at: y, cap: 'solid' } }
    : { camera: { fit: 'all', from: 'hero', yaw: 8, pitch: 10, margin: 1.12 }, cut: { ...core, cap: 'solid' } }
  return defineRig({
    parts: cellParts(kind),
    cameras: { hero: view },
    states: {
      whole: { camera: { fit: 'all', from: 'hero', yaw: 18, margin: kind === 'cylindrical' ? 1.5 : 1.3 } }, // room for the measurements
      apart: { camera: { fit: 'all', from: 'hero', yaw: kind === 'cylindrical' ? 6 : 18, margin: kind === 'cylindrical' ? 0.97 : 1.06 }, move: mv },
      cut: layers,
      heat: { camera: { fit: 'all', from: 'hero', yaw: 8, pitch: 10, margin: 1.12 }, cut: { ...core, cap: 'solid' }, heat: { field: coreHeat(kind), range: CELL_TEMPERATURE.range, ramp: CELL_TEMPERATURE.ramp } },
    },
  })
}
