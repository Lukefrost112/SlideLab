// The thermometer's scale in stage pixels, so a chart can line up with it: 0 degrees and 20 to 40 sit at the same height
// on the slide as on the thermometer in the master. Keep in sync with Thermometer.tsx (LO, HI, TOP, BOTTOM).
export const SCALE = { lo: -20, hi: 80, top: 112, bottom: 936 }
export const yOfTemp = (t: number) => SCALE.bottom - ((t - SCALE.lo) / (SCALE.hi - SCALE.lo)) * (SCALE.bottom - SCALE.top)
