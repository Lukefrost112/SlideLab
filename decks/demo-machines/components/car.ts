import { carRig, COOLANT_PATH, COOLANT_STAGES } from 'slidelab'

// Sample data: coolant temperatures round the loop, in degrees Celsius.
export const PIPE_T = [37, 33, 35, 43, 53, 58, 58]
export const T_RANGE: [number, number] = [25, 65]
export const FRAME = { left: 0.3, right: 0.17, top: 0.03, bottom: 0.04 }
export const car = carRig({ frame: FRAME, temperatures: { pipes: PIPE_T, range: T_RANGE, parts: { radiator: 45, heatPump: 38, pack: 36, modules: 36, cells: 36, packTray: 36, packLid: 36, packPlate: 36, inverter: 57, motor: 63, fan: 33, windings: 63, gearbox: 57 } } })

/** The coolant temperature at u (0 to 1 along the whole loop), from the temperature of each stage. */
export function coolantAt(u: number): number {
  const pts = COOLANT_PATH
  const len: number[] = [0]
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1], pts[i]![2] - pts[i - 1]![2]))
  const d = u * len[len.length - 1]!
  let from = 0
  for (let i = 0; i < COOLANT_STAGES.length; i++) {
    const to = COOLANT_STAGES[i]!.to
    if (d <= len[to]! || i === COOLANT_STAGES.length - 1) {
      const t = (d - len[from]!) / Math.max(1e-6, len[to]! - len[from]!)
      const t0 = i === 0 ? PIPE_T[PIPE_T.length - 1]! - 20 : PIPE_T[i - 1]!, t1 = PIPE_T[i]!
      return t0 + (t1 - t0) * Math.min(1, Math.max(0, t))
    }
    from = to
  }
  return PIPE_T[0]!
}
