import { stageTemperatures, turbineRig, turbineStreamlines } from 'slidelab'

// Sample data: a gas that comes in at 900 K and expands by a pressure ratio of 1.6 in each of three stages.
export const GAS = { t0: 900, p0: 1.0e6 }
export const STAGE_TEMPS = stageTemperatures(GAS, 3)
export const T_RANGE: [number, number] = [Math.floor(STAGE_TEMPS.at(-1)! / 50) * 50, 900]
export const FLOW = turbineStreamlines(GAS)

export const FRAME = { left: 0.3, right: 0.17, top: 0.04, bottom: 0.06 }
export const turbine = turbineRig({ frame: FRAME, turns: 1 })
