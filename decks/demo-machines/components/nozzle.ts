import { buildNozzle, defaultNozzle, gasSliceTemperatures, nozzleLength, nozzleMach, nozzleRig, nozzleStations, stagePoints } from 'slidelab'

// Sample data: air, gamma 1.4, at rest at 600 K and 500 kPa in front of the nozzle, expanding to Mach 2 at the outlet.
export const GAS = { t0: 600, p0: 500e3 }
export const T_RANGE: [number, number] = [300, 600]
export const LENGTH = nozzleLength(defaultNozzle)
export const THROAT_U = defaultNozzle.convergeLength / LENGTH
export const STATIONS = nozzleStations(120, GAS)
export const TEMPERATURES = gasSliceTemperatures(GAS)
export const MACH = { inlet: nozzleMach(0), exit: nozzleMach(LENGTH) }

/** The stage the nozzle's picture leaves for labels (right) and the curves (below). */
export const FRAME = { left: 0.32, right: 0.2, top: 0.03, bottom: 0.44 }

export const nozzle = nozzleRig({ temperatures: TEMPERATURES, range: T_RANGE, frame: FRAME })

/** Stage pixels (x) of the inlet face, the throat and the outlet face on the axis, in the steps that show the curves. */
export function axisPx(): { x0: number; x1: number } {
  const [a, b] = stagePoints(nozzle, buildNozzle(), 'flow', [[0, 0, 0], [LENGTH, 0, 0]], { frame: FRAME })
  return { x0: a![0], x1: b![0] }
}
