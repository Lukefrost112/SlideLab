import { batteryPackParts, defineRig } from 'slidelab'
import { L } from './pack.ts'

// Camera moves with a vertical character, on the same pack: the model does not change, only the way the camera gets from one state to the next.
const frame = { left: 0.3, right: 0.04, top: 0.06, bottom: 0.06 }
const window: [[number, number, number], [number, number, number]] = [
  [-L.outerX / 2 - 0.01, -0.004, L.rowCentre(1) - 0.03],
  [-L.outerX / 2 + 0.17, L.y.flangeTop + 0.012, L.rowCentre(1) + 0.03],
]
const cut = { normal: [0, 0, 1] as [number, number, number], at: L.rowCentre(1), cap: 'solid' as const }

export const moves = defineRig({
  parts: batteryPackParts,
  cameras: { hero: { position: [1.2, 1.25, 1.9], target: [0, 0.03, 0], fov: 28 }, front: { position: [0.45, 1.0, 1.9], target: [0, 0.03, 0], fov: 28 } },
  states: {
    hero: { frame, camera: { fit: 'all', from: 'hero', yaw: 34, margin: 1.04 } },
    // up and over the lid, to look straight down on it
    over: { frame, via: { kind: 'lift', amount: 30 }, camera: { fit: 'all', from: 'hero', yaw: 0, pitch: 82, margin: 1.04 } },
    // climb, then drop onto the section
    dive: { frame: { left: 0.38, right: 0.04, top: 0.04, bottom: 0.04 }, via: { kind: 'dive', amount: 32 }, cut, camera: { fit: 'all', box: window, from: 'front', yaw: -16, pitch: 10, margin: 1.3 } },
    // round and under: the underside of the pack, with the cooling plate
    below: { frame, via: { kind: 'under', amount: 22, turn: 360 }, camera: { fit: 'all', from: 'hero', yaw: 150, pitch: -32, margin: 1.04 } },
  },
})
