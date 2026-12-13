import { compressedState, compressorRig, compressorStreamlines } from 'slidelab'

// Sample data: air at 300 K and 100 kPa drawn in, pressure ratio 3, efficiency 0.8.
export const GAS = { t1: 300, p1: 100e3, pressureRatio: 3, efficiency: 0.8 }
export const OUT = compressedState(GAS)
export const T_RANGE: [number, number] = [300, 450]
export const FLOW = compressorStreamlines(GAS)
export const FRAME = { left: 0.3, right: 0.17, top: 0.04, bottom: 0.06 }
export const compressor = compressorRig({ frame: FRAME, turns: 1 })
