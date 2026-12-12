import { C, fluid, K, OutOfRange } from './fluids.ts'
import type { Fluid, FluidId, Phase, State } from './fluids.ts'

// The simple vapour-compression cycle: evaporator, compressor, condenser, expansion valve. One function, checked.
// Leaves out: pressure drop in pipes and heat exchangers, heat loss from the compressor, oil, the motor's own efficiency
// (efficiency is isentropic, the compressor's), glide of mixtures (all fluids here are pure or azeotrope-like).

export interface RefrigerationInput {
  /** Fluid name: `R134a`, `R1234yf`, `R290`, `R744` (subcritical only), `water`. */
  fluid: string | Fluid
  /** Evaporating (dew point) temperature, degC. */
  evaporating: number
  /** Condensing (dew point) temperature, degC. Must be above `evaporating` and below the critical temperature. */
  condensing: number
  /** Superheat at the compressor inlet, K. Default 5. */
  superheat?: number
  /** Subcooling at the condenser outlet, K. Default 5. */
  subcooling?: number
  /** Isentropic efficiency of the compressor, 0 to 1. Default 0.7. */
  efficiency?: number
  /** Refrigerant mass flow, kg/s. Default 0.02. */
  massFlow?: number
}

export interface CyclePoint extends State {
  /** 1 compressor inlet, 2 discharge, 3 condenser outlet, 4 valve outlet */
  n: 1 | 2 | 3 | 4
}

export interface Refrigeration {
  fluid: Fluid
  input: Required<Omit<RefrigerationInput, 'fluid'>> & { fluid: FluidId }
  /** The four state points, in the order the fluid meets them. */
  states: [CyclePoint, CyclePoint, CyclePoint, CyclePoint]
  /** State after an ideal (isentropic) compression, for drawing the ideal line. */
  state2s: State
  pEvap: number
  pCond: number
  pressureRatio: number
  /** Heat taken in by the evaporator, heat given out by the condenser, compressor work, all in W. */
  qEvap: number
  qCond: number
  work: number
  /** Cooling COP = qEvap / work, heating COP = qCond / work. */
  copCooling: number
  copHeating: number
  /** Carnot COPs between the dew-point temperatures: a simple yardstick that real cycles stay under. */
  carnotCooling: number
  carnotHeating: number
  /** Mean temperatures at which heat is taken in and given out (K): q / (entropy change). The strict second-law bound uses these. */
  meanTevap: number
  meanTcond: number
  /** The checks that were run, as numbers. */
  checks: { firstLawResidual: number; secondLawMargin: number; carnotMargin: number }
}

export class CycleError extends Error {}

const POSITIVE = (name: string, v: number | undefined, fallback: number, allowZero = true): number => {
  const x = v ?? fallback
  if (!Number.isFinite(x) || x < 0 || (!allowZero && x === 0)) throw new CycleError(`refrigeration: ${name} must be ${allowZero ? 'zero or more' : 'above zero'}, got ${String(v)}`)
  return x
}

/** Solve the four states, the heats, the work and the COPs, and check the first and second laws. Throws a CycleError that says what is wrong with the input. */
export function refrigeration(input: RefrigerationInput): Refrigeration {
  const f = fluid(input.fluid)
  const { evaporating, condensing } = input
  if (!Number.isFinite(evaporating) || !Number.isFinite(condensing)) throw new CycleError('refrigeration: evaporating and condensing are temperatures in degC and must be numbers')
  const superheat = POSITIVE('superheat', input.superheat, 5)
  const subcooling = POSITIVE('subcooling', input.subcooling, 5)
  const efficiency = input.efficiency ?? 0.7
  if (!(efficiency > 0 && efficiency <= 1)) throw new CycleError(`refrigeration: efficiency is the isentropic efficiency, above 0 and at most 1; got ${efficiency}`)
  const massFlow = POSITIVE('massFlow', input.massFlow, 0.02, false)
  if (evaporating >= condensing) {
    throw new CycleError(`refrigeration: the evaporating temperature (${evaporating} degC) must be below the condensing temperature (${condensing} degC). Heat only flows uphill with a compressor if the evaporator is the colder side.`)
  }
  if (K(condensing) >= f.Tc) {
    throw new CycleError(`refrigeration: ${f.name} cannot condense at ${condensing} degC: its critical temperature is ${C(f.Tc).toFixed(1)} degC. Heat rejection above that is transcritical (a gas cooler, not a condenser), which is not supported.`)
  }
  let pEvap: number, pCond: number
  try {
    pEvap = f.satT(K(evaporating)).p
    pCond = f.satT(K(condensing)).p
  } catch (e) {
    if (e instanceof OutOfRange) throw new CycleError(`refrigeration: ${e.message}`)
    throw e
  }
  if (pCond > f.pMax) throw new CycleError(`refrigeration: ${f.name} at ${condensing} degC is above 97 % of the critical pressure (${(f.pMax / 1e5).toFixed(1)} bar), which the tables do not cover. Lower the condensing temperature (the highest is ${C(f.TmaxSat).toFixed(1)} degC).`)
  if (pEvap < f.pMin) throw new CycleError(`refrigeration: ${f.name} at ${evaporating} degC is below the lowest temperature of the tables (${C(f.Tmin).toFixed(0)} degC).`)

  try {
    const T1 = K(evaporating) + superheat
    const s1 = f.pT(pEvap, T1)
    const s2s = f.ps(pCond, s1.s)
    const h2 = s1.h + (s2s.h - s1.h) / efficiency
    const s2 = f.ph(pCond, h2)
    const T3 = K(condensing) - subcooling
    const s3 = subcooling === 0 ? f.px(pCond, 0) : f.pT(pCond, T3)
    const s4 = f.ph(pEvap, s3.h)
    const m = massFlow
    const qEvap = m * (s1.h - s4.h)
    const qCond = m * (s2.h - s3.h)
    const work = m * (s2.h - s1.h)
    const firstLawResidual = Math.abs(qCond - qEvap - work) / qCond
    // Mean temperatures: entropy exchanged with the surroundings is q/Tmean, and what the fluid's own entropy does between the same states.
    const meanTevap = m * (s1.h - s4.h) / (m * (s1.s - s4.s))
    const meanTcond = m * (s2.h - s3.h) / (m * (s2.s - s3.s))
    const copCooling = qEvap / work
    const copHeating = qCond / work
    const carnotCooling = K(evaporating) / (K(condensing) - K(evaporating))
    const carnotHeating = K(condensing) / (K(condensing) - K(evaporating))
    const carnotMean = meanTcond / (meanTcond - meanTevap)
    const secondLawMargin = (s2.s - s1.s) + (s4.s - s3.s) // entropy made in compressor and valve, per kg: must not be negative
    const checks = { firstLawResidual, secondLawMargin, carnotMargin: carnotMean - copHeating }
    if (!(firstLawResidual < 1e-9)) throw new CycleError(`refrigeration: the first law does not close (residual ${firstLawResidual.toExponential(2)})`)
    if (!(secondLawMargin > -1e-6 * Math.abs(s1.s))) throw new CycleError(`refrigeration: the compressor or valve would destroy entropy (${secondLawMargin.toFixed(3)} J/kgK): the inputs are not physical`)
    if (!(copHeating < carnotMean)) throw new CycleError(`refrigeration: COP ${copHeating.toFixed(2)} is above the Carnot limit ${carnotMean.toFixed(2)}`)
    const pts = [s1, s2, s3, s4].map((s, i) => ({ ...s, n: (i + 1) as 1 | 2 | 3 | 4 })) as Refrigeration['states']
    return {
      fluid: f,
      input: { fluid: f.id, evaporating, condensing, superheat, subcooling, efficiency, massFlow },
      states: pts, state2s: s2s, pEvap, pCond, pressureRatio: pCond / pEvap,
      qEvap, qCond, work, copCooling, copHeating, carnotCooling, carnotHeating, meanTevap, meanTcond, checks,
    }
  } catch (e) {
    if (e instanceof OutOfRange) throw new CycleError(`refrigeration: ${e.message}`)
    throw e
  }
}

export type { Phase }
