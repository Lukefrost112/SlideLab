import * as ramp from '../live/ramp.ts'

// The theme's sequential heat ramp, shared with the live components. It is called `rampColor` in older checkouts of the live module and
// `seqColor` in newer ones; this file is the only place in the cycles code that knows, so a merge never breaks the machines.
const pick = ramp as unknown as Record<string, ((f: number) => string) | undefined>
const impl = pick.seqColor ?? pick.rampColor
if (!impl) throw new Error('src/live/ramp.ts exports neither seqColor nor rampColor')

/** CSS colour on the heat ramp for fraction f (0 coolest, 1 hottest). */
export const heatColor: (f: number) => string = impl
/** CSS gradient along the whole ramp, left to right. */
export const HEAT_GRADIENT = ramp.RAMP_GRADIENT
