// A pump pushing coolant through a channel. In a turbulent channel the pressure drop grows with the square of the flow, the pump makes less
// pressure the more it delivers, and the pump power is flow times pressure drop divided by efficiency. Units: flow L/min, pressure kPa, power W.
// Model: the pump curve is dp0 * (1 - (Q/Qmax)^2); the channel has a fixed height so its drop goes with 1/width^2 at the same flow; the pump
// efficiency is constant. Leaves out: laminar flow, fittings that change with the flow, pump efficiency that depends on the flow and the speed.

export interface PumpCurveInput {
  /** Pressure the pump makes at zero flow, kPa. Default 80. */
  shutoffKPa?: number
  /** Flow at which the pump makes no pressure, L/min. Default 40. */
  maxFlow?: number
  /** Pressure drop of the channel at the reference width and `atFlow`, kPa. Default 40. */
  dropKPa?: number
  atFlow?: number
  /** Channel width now and the width the drop above belongs to, mm. Default 10 and 10. */
  widthMm?: number
  refWidthMm?: number
  /** The flow whose pressure drop and power are asked for, L/min. Default 12. */
  flow?: number
  /** Pump and motor together: electric power in to hydraulic power out. 0 to 1. Default 0.45. */
  efficiency?: number
}

export interface PumpCurveResult {
  input: Required<PumpCurveInput>
  /** Channel constant: drop = k * Q^2, kPa per (L/min)^2. */
  k: number
  /** Where the two curves meet: what the pump delivers into this channel at full speed. */
  operating: { flow: number; drop: number; hydraulicW: number; electricW: number }
  /** At the asked flow. `feasible` is false when the channel needs more pressure there than the pump makes. */
  atFlow: { flow: number; drop: number; hydraulicW: number; electricW: number; feasible: boolean; pumpDrop: number }
  /** Power at twice the flow over power at this flow (8 in this model). */
  doublingFactor: number
  system: [number, number][]
  pump: [number, number][]
}

export class PumpError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PumpError'
  }
}

export const systemDrop = (k: number, Q: number): number => k * Q * Q
export const pumpPressure = (dp0: number, Qmax: number, Q: number): number => dp0 * (1 - (Q / Qmax) ** 2)
/** Electric power, W, for flow in L/min and pressure drop in kPa: Q/60000 m3/s times dp*1000 Pa, over efficiency. */
export const pumpPower = (Q: number, dpKPa: number, efficiency: number): number => (Q * dpKPa) / (60 * efficiency)

export function pumpCurve(input: PumpCurveInput = {}, samples = 48): PumpCurveResult {
  const d: Required<PumpCurveInput> = { shutoffKPa: 80, maxFlow: 40, dropKPa: 40, atFlow: 20, widthMm: 10, refWidthMm: 10, flow: 12, efficiency: 0.45 }
  const i = Object.fromEntries(Object.keys(d).map((k) => [k, (input as Record<string, number | undefined>)[k] ?? d[k as keyof typeof d]])) as Required<PumpCurveInput>
  for (const [name, v] of Object.entries(i)) if (!Number.isFinite(v) || v <= 0) throw new PumpError(`pumpCurve: ${name} must be a number above zero; got ${v}`)
  if (i.efficiency > 1) throw new PumpError(`pumpCurve: efficiency is a share between 0 and 1; got ${i.efficiency} (a pump cannot give out more than it takes in)`)
  const k = (i.dropKPa / (i.atFlow * i.atFlow)) * (i.refWidthMm / i.widthMm) ** 2
  // dp0 (1 - Q^2/Qmax^2) = k Q^2
  const qStar = Math.sqrt(i.shutoffKPa / (k + i.shutoffKPa / (i.maxFlow * i.maxFlow)))
  const dpStar = systemDrop(k, qStar)
  const dp = systemDrop(k, i.flow)
  const top = Math.max(i.maxFlow, i.flow * 1.05)
  const grid = Array.from({ length: samples + 1 }, (_, n) => (top * n) / samples)
  return {
    input: i, k,
    operating: { flow: qStar, drop: dpStar, hydraulicW: (qStar * dpStar) / 60, electricW: pumpPower(qStar, dpStar, i.efficiency) },
    atFlow: { flow: i.flow, drop: dp, hydraulicW: (i.flow * dp) / 60, electricW: pumpPower(i.flow, dp, i.efficiency), feasible: dp <= pumpPressure(i.shutoffKPa, i.maxFlow, i.flow) + 1e-9, pumpDrop: pumpPressure(i.shutoffKPa, i.maxFlow, i.flow) },
    doublingFactor: pumpPower(2 * i.flow, systemDrop(k, 2 * i.flow), i.efficiency) / pumpPower(i.flow, dp, i.efficiency),
    system: grid.map((Q) => [Q, systemDrop(k, Q)]),
    pump: grid.filter((Q) => Q <= i.maxFlow).map((Q) => [Q, pumpPressure(i.shutoffKPa, i.maxFlow, Q)]),
  }
}
