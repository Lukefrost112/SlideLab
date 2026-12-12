import { batteryPackParts, coolantLanes, defaultPack, defineRig, packLayout } from 'slidelab'
import type { HeatField, SceneProps } from 'slidelab'
import { rampStops } from './ramp.ts'

// One rig for the whole pack story: title (assembled) and the pack slide (assembled to law) share it, so the model never changes.
export const L = packLayout(defaultPack)
export const C = coolantLanes(L)

/** Cell temperatures: the colours are the deck's own thermal ramp between 20 and 60 degrees, the same colours as the thermometer. */
export const CELLS = { range: [20, 60] as [number, number], ramp: rampStops(20, 60), unit: '°C' }
/** The coolant warms by only 3 degrees, too little to read on the ramp above. It gets its own, labelled scale (the deck ramp stretched over 25 to 28). */
export const COOLANT = { range: [25, 28] as [number, number], ramp: rampStops(8, 44), unit: '°C' }
/** Plain liquid, before it carries a temperature: one calm blue from the ramp. */
export const LIQUID = [rampStops(10, 10)[0]!, rampStops(10, 10)[1]!]

/** Sample data. Hottest cell about 55, coolest about 26: warmer toward the outlet end, hot spots in the middle modules. */
const field: HeatField = {
  base: 26,
  axis: { dir: [1, 0, 0], from: -0.8, to: 0.8, low: 0, high: 4 },
  spots: [
    { at: [-0.1, L.y.cellsTop, L.rowCentre(0)], radius: 0.24, value: 26 },
    { at: [0.28, L.y.cellsTop, L.rowCentre(1)], radius: 0.22, value: 28 },
    { at: [-0.45, L.y.cellsTop, L.rowCentre(1)], radius: 0.16, value: 12 },
  ],
}

const outside = ['lid', 'seal', 'bolts', 'ventValve']

/** Names the pointer tip shows in live use. */
export const NAMES = { electronics: 'Control electronics', coolantPlate: 'Cooling plate', modules: 'Cell module', cans: 'Steel can', windings: 'Electrode winding', pads: 'Thermal pad', sidePlates: 'Side plate', strips: 'Nickel strip', holders: 'Cell holder', crossMembers: 'Cross member', plateTop: 'Plate top sheet', ventValve: 'Vent valve', servicePlug: 'Service plug', coolantPorts: 'Coolant port' }

const coolantView = { hide: [...outside, 'modules', 'busbars', 'electronics', 'plateTop'], ghost: ['tray'] }

/** The part of the stage kept free for text and labels, per step. The model is framed in what is left, so the pictures keep the model clear of the words.
 *  Each state carries its frame, and the frame moves with the camera between states. */
export const FRAMES: Record<string, NonNullable<SceneProps['frame']>> = {
  // title and assembled: the model fills the width under the headline, so a move from the title keeps it in place
  assembled: { left: 0.12, right: 0.03, top: 0.41, bottom: 0.04 },
  exploded: { left: 0.12, right: 0.2, top: 0.27, bottom: 0.05 },
  plate: { left: 0.12, right: 0.2, top: 0.27, bottom: 0.05 },
  cut: { left: 0.12, right: 0.2, top: 0.27, bottom: 0.05 },
  field: { left: 0.12, right: 0.21, top: 0.27, bottom: 0.11 },
  flow: { left: 0.12, right: 0.03, top: 0.27, bottom: 0.11 },
  warms: { left: 0.12, right: 0.21, top: 0.27, bottom: 0.11 },
  law: { left: 0.12, right: 0.21, top: 0.35, bottom: 0.11 },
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
    assembled: { frame: FRAMES.assembled, camera: { fit: 'all', from: 'hero', yaw: 34, margin: 0.97 } },
    exploded: { frame: FRAMES.exploded,
      camera: { fit: 'all', from: 'low', yaw: -14, margin: 1.0 },
      explode: { axis: 'y', gap: 0.11, stagger: 0.5, follow: { servicePlug: 'tray', coolantPorts: 'coolantPlate' } },
    },
    plate: { frame: FRAMES.plate, focus: 'coolantPlate', camera: { fit: 'all', from: 'low', yaw: -50, margin: 1.0 } },
    cutaway: { frame: FRAMES.cut, camera: { fit: 'all', from: 'front', yaw: 14, pitch: 28, margin: 1.0 }, cut: { normal: [0, 0, 1], at: L.rowCentre(1), cap: 'solid' } },
    field: { frame: FRAMES.field,
      hide: outside, focus: 'cells', camera: { fit: ['tray', 'modules'], from: 'top', yaw: 50, margin: 1.05 },
      heat: { field, range: CELLS.range, ramp: CELLS.ramp },
    },
    flow: { frame: FRAMES.flow, ...coolantView, camera: { fit: ['coolantPlate'], from: 'top', yaw: 0, margin: 1.05 } },
    warms: { frame: FRAMES.warms, ...coolantView, camera: { fit: ['coolantPlate'], from: 'top', yaw: -34, margin: 1.05 } },
    law: { frame: FRAMES.law, ...coolantView, camera: { fit: ['coolantPlate'], from: 'top', yaw: 14, margin: 1.05 } },
  },
})

/** The coolant's way through the plate: in at one port, up and down the lanes, out at the other. */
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
export const coolantRadius = C.channel * 0.5
export const coolantFlat = (C.height * 0.28) / coolantRadius
