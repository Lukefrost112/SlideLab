import { batteryPackParts, coolantLanes, defaultPack, defineRig, packLayout } from 'slidelab'
import type { HeatField } from 'slidelab'

// One rig for the whole deck. Cameras are named shots; states say what the model does in each step.
export const L = packLayout(defaultPack)
export const C = coolantLanes(L)

// One ramp for every temperature in the deck, heat and flow alike: deep blue, pale, amber, red.
export const TEMPERATURE = { range: [25, 55] as [number, number], ramp: 'thermal' as const, unit: '°C' }
export const COOLANT = { range: [22, 38] as [number, number], ramp: 'thermal' as const }

/** Cell temperatures: warmer toward the outlet end, hot spots in the middle modules, cooler near the plate. */
const field: HeatField = {
  base: 30,
  axis: { dir: [1, 0, 0], from: -0.8, to: 0.8, low: 0, high: 6 },
  spots: [
    { at: [-0.1, L.y.cellsTop, L.rowCentre(0)], radius: 0.24, value: 17 },
    { at: [0.28, L.y.cellsTop, L.rowCentre(1)], radius: 0.22, value: 22 },
    { at: [-0.45, L.y.cellsTop, L.rowCentre(1)], radius: 0.16, value: 9 },
  ],
}

const outside = ['lid', 'seal', 'bolts', 'ventValve']

/** A window at the -x end of the pack, across the cut: the layers from the cooling plate up to the lid, about a dozen cells wide. */
const detail: [[number, number, number], [number, number, number]] = [
  [-L.outerX / 2 - 0.01, -0.004, L.rowCentre(1) - 0.03],
  [-L.outerX / 2 + 0.17, L.y.flangeTop + 0.012, L.rowCentre(1) + 0.03],
]

/**
 * Where the close-up labels point: on the cut face, in the first cells at the -x end, from the top of a cell down to the plate.
 * The middle row of a module is cut through the middle of its cells, so the wall of a cell is at its centre plus or minus the radius.
 */
const cellX = (c: number) => L.colCentre(0) + (c - (L.cellsPerRow - 1) / 2) * L.pitch - L.pitch / 4
const radius = L.cell.diameter / 2
const cutZ = L.rowCentre(1)
export const detailPoints = {
  can: [cellX(2) - radius + 0.00015, L.y.padTop + L.cell.height * 0.88, cutZ] as [number, number, number],
  winding: [cellX(3) - radius + 0.0011, L.y.padTop + L.cell.height * 0.52, cutZ] as [number, number, number],
  pad: [cellX(1), L.y.padTop - 0.001, cutZ] as [number, number, number],
  plate: [cellX(0), 0.006, cutZ] as [number, number, number],
}

export const pack = defineRig({
  parts: batteryPackParts,
  cameras: {
    hero: { position: [1.2, 1.25, 1.9], target: [0, 0.03, 0], fov: 28 },
    low: { position: [1.5, 0.75, 1.9], target: [0, 0.03, 0], fov: 28 },
    front: { position: [0.45, 1.0, 1.9], target: [0, 0.03, 0], fov: 28 },
    top: { position: [0.35, 2.3, 1.2], target: [0, 0.03, 0], fov: 28 },
  },
  states: {
    assembled: { frame: { left: 0, right: 0, top: 0.2, bottom: 0.03 }, camera: { fit: 'all', from: 'hero', yaw: 34, margin: 1.04 } },
    exploded: {
      frame: { left: 0.06, right: 0.24, top: 0.3, bottom: 0.04 },
      camera: { fit: 'all', from: 'low', yaw: -14, margin: 1.0 },
      explode: { axis: 'y', gap: 0.11, stagger: 0.5, follow: { servicePlug: 'tray', coolantPorts: 'coolantPlate' } },
    },
    cutaway: { frame: { left: 0, right: 0, top: 0.24, bottom: 0.03 }, camera: { fit: 'all', from: 'front', yaw: 14, pitch: 28, margin: 1.06 }, cut: { normal: [0, 0, 1], at: L.rowCentre(1), cap: 'solid' } },
    detail: { frame: { left: 0.38, right: 0.04, top: 0.04, bottom: 0.04 }, camera: { fit: 'all', box: detail, from: 'front', yaw: -16, pitch: 10, margin: 1.3 }, cut: { normal: [0, 0, 1], at: L.rowCentre(1), cap: 'solid' } },
    temperatures: {
      frame: { left: 0.25, right: 0.05, top: 0.06, bottom: 0.06 }, hide: outside, focus: 'cells', camera: { fit: 'cells', from: 'top', yaw: 34, margin: 1.22 },
      heat: { field, range: TEMPERATURE.range, ramp: TEMPERATURE.ramp },
    },
    coolant: {
      frame: { left: 0.25, right: 0.05, top: 0.06, bottom: 0.06 }, hide: [...outside, 'modules', 'busbars', 'electronics', 'plateTop'], ghost: ['tray'],
      camera: { fit: ['coolantPlate'], from: 'top', yaw: -20, margin: 1.1 },
    },
  },
})

/** The coolant's way through the plate: in at one port, up and down the lanes, out at the other. Follows the ribs of the plate itself. */
export const coolantRoute: [number, number, number][] = (() => {
  const turn = C.channel * 1.3
  const out = -C.plateW / 2 - 0.045
  const pts: [number, number, number][] = [[out, C.y, C.z[0]!]]
  C.z.forEach((z, k) => {
    const [a, b] = k % 2 === 0 ? [k === 0 ? C.xMin : C.xMin + turn / 2, C.xMax - turn / 2] : [C.xMax - turn / 2, k === C.lanes - 1 ? C.xMin : C.xMin + turn / 2]
    pts.push([a, C.y, z], [b, C.y, z])
  })
  pts.push([out, C.y, C.z[C.lanes - 1]!])
  return pts
})()
export const coolantRadius = C.channel * 0.5 // the band is about 55% of the channel wide
export const coolantFlat = (C.height * 0.28) / coolantRadius
