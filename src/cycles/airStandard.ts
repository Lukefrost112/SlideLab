import { AIR } from './gasdynamics.ts'
import type { Gas } from './gasdynamics.ts'

// Air-standard engine cycles: the working fluid is an ideal gas with constant specific heats, every process is reversible, and heat is added
// from outside. Otto (spark ignition: heat added at constant volume), Diesel (heat added at constant pressure) and Brayton (gas turbine).
// Leaves out: friction, heat loss to the walls, the gas exchange, the change of the fluid in the combustion, variable specific heats.
// So the efficiencies are the upper limits that the real engines are measured against, and all of them stay under Carnot.

export type EngineKind = 'otto' | 'diesel'

export interface AirStandardInput {
  kind: EngineKind
  /** Volume at the bottom of the stroke over volume at the top (2 to 30). */
  compressionRatio: number
  /** Highest temperature of the cycle, degC (after the heat is added). Must be above the temperature the compression itself reaches. */
  maxTemp: number
  /** Air temperature at the bottom of the stroke, degC. Default 27. */
  inletTemp?: number
  /** Air pressure at the bottom of the stroke, bar. Default 1. */
  inletBar?: number
  gas?: Gas
}

export interface EnginePoint { n: 1 | 2 | 3 | 4; p: number; T: number; v: number; s: number }
/** A point of a process drawn on a p-v diagram (SI). */
export interface PVPoint { p: number; v: number; T: number }

export interface AirStandard {
  input: Required<AirStandardInput>
  /** 1 bottom of the stroke before compression, 2 top of the stroke after compression, 3 after heat is added, 4 end of the expansion. */
  states: [EnginePoint, EnginePoint, EnginePoint, EnginePoint]
  /** Compression, heat addition, expansion, heat rejection, each as points along the process (SI). */
  processes: [PVPoint[], PVPoint[], PVPoint[], PVPoint[]]
  /** Volume at state 3 over volume at state 2: 1 for the Otto cycle. */
  cutoffRatio: number
  /** J/kg */
  qIn: number
  qOut: number
  work: number
  efficiency: number
  /** The pressure that, acting over the whole stroke, would do the net work: net work over the swept volume. Pa. */
  mep: number
  carnot: number
  checks: { firstLawResidual: number; formulaResidual: number; carnotMargin: number }
}

export class EngineError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EngineError'
  }
}

const K = 273.15
const lerp = (a: number, b: number, f: number) => a + (b - a) * f

export function airStandard(input: AirStandardInput, samples = 36): AirStandard {
  const gas = input.gas ?? AIR
  const { k, R } = gas
  const cv = R / (k - 1), cp = k * cv
  const r = input.compressionRatio
  const T1 = (input.inletTemp ?? 27) + K, p1 = (input.inletBar ?? 1) * 1e5
  const T3 = input.maxTemp + K
  if (input.kind !== 'otto' && input.kind !== 'diesel') throw new EngineError(`airStandard: kind is 'otto' or 'diesel'; got ${JSON.stringify(input.kind)}`)
  if (!Number.isFinite(r) || r < 2 || r > 30) throw new EngineError(`airStandard: the compression ratio must be between 2 and 30; got ${r}`)
  if (!Number.isFinite(T1) || T1 <= 0 || !(p1 > 0)) throw new EngineError('airStandard: the inlet temperature and pressure must be above absolute zero')
  const v1 = (R * T1) / p1, v2 = v1 / r
  const T2 = T1 * Math.pow(r, k - 1), p2 = p1 * Math.pow(r, k)
  if (!(T3 > T2)) throw new EngineError(`airStandard: the compression alone already heats the air to ${(T2 - K).toFixed(0)} degC, so a highest temperature of ${input.maxTemp} degC leaves no room to add heat. Raise maxTemp or lower the compression ratio.`)
  const diesel = input.kind === 'diesel'
  const cutoff = diesel ? T3 / T2 : 1
  if (diesel && !(cutoff < r)) throw new EngineError(`airStandard: with a cut-off ratio of ${cutoff.toFixed(1)} the heat would still be going in when the piston reaches the bottom (compression ratio ${r}). Lower maxTemp or raise the compression ratio.`)
  const v3 = v2 * cutoff, p3 = diesel ? p2 : (p2 * T3) / T2
  const T4 = T3 * Math.pow(v3 / v1, k - 1), p4 = (p1 * T4) / T1
  const s = (T: number, p: number) => cp * Math.log(T / T1) - R * Math.log(p / p1)
  const states: AirStandard['states'] = [
    { n: 1, p: p1, T: T1, v: v1, s: 0 },
    { n: 2, p: p2, T: T2, v: v2, s: s(T2, p2) },
    { n: 3, p: p3, T: T3, v: v3, s: s(T3, p3) },
    { n: 4, p: p4, T: T4, v: v1, s: s(T4, p4) },
  ]
  const qIn = diesel ? cp * (T3 - T2) : cv * (T3 - T2)
  const qOut = cv * (T4 - T1)
  const work = qIn - qOut
  const efficiency = work / qIn
  const formula = diesel
    ? 1 - (1 / Math.pow(r, k - 1)) * ((Math.pow(cutoff, k) - 1) / (k * (cutoff - 1)))
    : 1 - 1 / Math.pow(r, k - 1)
  const carnot = 1 - T1 / T3
  const checks = { firstLawResidual: Math.abs(work - (cv * (T3 - T2) * (diesel ? k : 1) - cv * (T4 - T1))) / qIn, formulaResidual: Math.abs(efficiency - formula), carnotMargin: carnot - efficiency }
  if (!(checks.formulaResidual < 1e-9)) throw new EngineError(`airStandard: the efficiency from the states (${efficiency}) does not match the textbook formula (${formula})`)
  if (!(efficiency < carnot)) throw new EngineError(`airStandard: efficiency ${(efficiency * 100).toFixed(1)} % is above the Carnot limit ${(carnot * 100).toFixed(1)} %`)
  // processes: v goes geometrically so that the curves are smooth on a log axis
  const geo = (a: number, b: number, i: number) => a * Math.pow(b / a, i / samples)
  const comp: PVPoint[] = Array.from({ length: samples + 1 }, (_, i) => { const v = geo(v1, v2, i); return { v, p: p1 * Math.pow(v1 / v, k), T: T1 * Math.pow(v1 / v, k - 1) } })
  const heat: PVPoint[] = Array.from({ length: 13 }, (_, i) => (diesel
    ? { v: lerp(v2, v3, i / 12), p: p2, T: lerp(T2, T3, i / 12) }
    : { v: v2, p: lerp(p2, p3, i / 12), T: lerp(T2, T3, i / 12) }))
  const expa: PVPoint[] = Array.from({ length: samples + 1 }, (_, i) => { const v = geo(v3, v1, i); return { v, p: p3 * Math.pow(v3 / v, k), T: T3 * Math.pow(v3 / v, k - 1) } })
  const rej: PVPoint[] = Array.from({ length: 13 }, (_, i) => ({ v: v1, p: lerp(p4, p1, i / 12), T: lerp(T4, T1, i / 12) }))
  return {
    input: { kind: input.kind, compressionRatio: r, maxTemp: input.maxTemp, inletTemp: input.inletTemp ?? 27, inletBar: input.inletBar ?? 1, gas },
    states, processes: [comp, heat, expa, rej], cutoffRatio: cutoff, qIn, qOut, work, efficiency, mep: work / (v1 - v2), carnot, checks,
  }
}

export interface BraytonInput {
  /** Pressure ratio of the compressor (above 1). */
  pressureRatio: number
  /** Turbine inlet temperature, degC. */
  maxTemp: number
  /** Air temperature into the compressor, degC. Default 27. */
  inletTemp?: number
  gas?: Gas
}

export interface Brayton {
  /** Temperatures K: 1 compressor inlet, 2 compressor outlet, 3 turbine inlet, 4 turbine outlet. */
  T: [number, number, number, number]
  /** J/kg */
  compressorWork: number
  turbineWork: number
  netWork: number
  qIn: number
  qOut: number
  efficiency: number
  /** Compressor work over turbine work: how much of what the turbine makes goes into the compressor. */
  backWorkRatio: number
  carnot: number
}

/** The ideal gas turbine cycle (Joule-Brayton): isentropic compressor and turbine, heat added and rejected at constant pressure. */
export function brayton(input: BraytonInput): Brayton {
  const gas = input.gas ?? AIR
  const { k, R } = gas
  const cp = (k * R) / (k - 1)
  const rp = input.pressureRatio
  if (!Number.isFinite(rp) || rp <= 1) throw new EngineError(`brayton: the pressure ratio must be above 1; got ${rp}`)
  const T1 = (input.inletTemp ?? 27) + K, T3 = input.maxTemp + K
  const T2 = T1 * Math.pow(rp, (k - 1) / k)
  if (!(T3 > T2)) throw new EngineError(`brayton: the compressor alone heats the air to ${(T2 - K).toFixed(0)} degC, so a turbine inlet temperature of ${input.maxTemp} degC leaves nothing to add. Lower the pressure ratio or raise the temperature.`)
  const T4 = T3 / Math.pow(rp, (k - 1) / k)
  const compressorWork = cp * (T2 - T1), turbineWork = cp * (T3 - T4), qIn = cp * (T3 - T2), qOut = cp * (T4 - T1)
  return { T: [T1, T2, T3, T4], compressorWork, turbineWork, netWork: turbineWork - compressorWork, qIn, qOut, efficiency: (turbineWork - compressorWork) / qIn, backWorkRatio: compressorWork / turbineWork, carnot: 1 - T1 / T3 }
}
