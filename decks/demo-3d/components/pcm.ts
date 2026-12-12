import { batteryPackParts, defineRig, packLayout, pcmParts } from 'slidelab'

// A module with a layer of phase change material between its cells. The states differ in one number only: the liquid fraction.
/** A smaller module with room between its cells, so that the wax is wide enough to see melt. */
export const PCM_PACK = { cell: { diameter: 0.021, height: 0.07 }, pitch: 0.034, cellsPerRow: 7, rows: 9, modulesX: 3, modulesZ: 1, pcm: {} }
const L = packLayout(PCM_PACK)
export const PCM_MODULE = 2
const outside = ['lid', 'seal', 'bolts', 'ventValve']
const others = Array.from({ length: 3 }, (_, i) => `modules.${i + 1}`).filter((n) => n !== `modules.${PCM_MODULE}`)
const hidden = [...outside, ...others.flatMap((n) => [n, n.replace('modules', 'pcm')]), 'busbars', 'electronics', 'servicePlug', 'crossMembers', 'tray', 'coolantPlate', 'coolantPorts', 'holders', 'strips', 'terminals']
const view = { frame: { left: 0.3, right: 0.05, top: 0.06, bottom: 0.06 }, hide: hidden, camera: { fit: `modules.${PCM_MODULE}`, from: 'top', yaw: -12, margin: 1.02 } } as const

export const MELT_STEPS = { solid: 0, starting: 0.3, melting: 0.65, liquid: 1 } as const

export const pcm = defineRig({
  parts: { ...batteryPackParts, ...pcmParts },
  cameras: { top: { position: [0.25, 1.1, 0.55], target: [0, 0, 0], fov: 28 } },
  states: {
    solid: { ...view, params: { melt: MELT_STEPS.solid } },
    starting: { ...view, params: { melt: MELT_STEPS.starting } },
    melting: { ...view, params: { melt: MELT_STEPS.melting } },
    liquid: { ...view, params: { melt: MELT_STEPS.liquid } },
  },
})
export { L as pcmLayout }
