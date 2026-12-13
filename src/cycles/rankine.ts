import { C, fluid, K, OutOfRange } from './fluids.ts'
import type { Fluid, State } from './fluids.ts'
import { CycleError } from './refrigeration.ts'

// The simple Rankine cycle: pump, boiler (with superheater), turbine, condenser. One function, checked.
// Leaves out: pressure drops in the boiler and condenser, heat loss, reheat and regeneration, the pump and turbine motors' own losses
// (the efficiencies are isentropic ones), wetness damage in the turbine.

export interface RankineInput {
  /** Working fluid. Default `water`. */
  fluid?: string | Fluid
  /** Boiler pressure, bar. */
  boilerBar: number
  /** Condenser pressure, bar (the fluid leaves it as saturated liquid). */
  condenserBar: number
  /** Turbine inlet temperature, degC. Must be at or above the saturation temperature at the boiler pressure; left out, the steam enters as saturated vapour. */
  inletTemp?: number
  /** Isentropic efficiency of the turbine, 0 to 1. Default 0.85. */
  turbineEfficiency?: number
  /** Isentropic efficiency of the pump, 0 to 1. Default 0.85. */
  pumpEfficiency?: number
  /** kg/s. Default 1. */
  massFlow?: number
}

export interface RankinePoint extends State { n: 1 | 2 | 3 | 4 }

export interface Rankine {
  fluid: Fluid
  input: Required<Omit<RankineInput, 'fluid' | 'inletTemp'>> & { fluid: string; inletTemp: number | null }
  /** 1 pump inlet (saturated liquid), 2 pump outlet, 3 turbine inlet, 4 turbine outlet. */
  states: [RankinePoint, RankinePoint, RankinePoint, RankinePoint]
  /** After an ideal (isentropic) expansion, for drawing the ideal line. */
  state4s: State
  pBoiler: number
  pCondenser: number
  /** W */
  turbineWork: number
  pumpWork: number
  netWork: number
  heatIn: number
  heatOut: number
  /** Net work over heat in. */
  efficiency: number
  /** Pump work over turbine work. */
  backWorkRatio: number
  /** Carnot efficiency between the highest and lowest temperatures of the cycle: the limit this cycle may not pass. */
  carnot: number
  /** Dryness of the steam leaving the turbine, 1 if it is still superheated. */
  exitQuality: number
  checks: { firstLawResidual: number; secondLawMargin: number; carnotMargin: number }
}

export function rankine(input: RankineInput): Rankine {
  const f = fluid(input.fluid ?? 'water')
  const turbineEfficiency = input.turbineEfficiency ?? 0.85
  const pumpEfficiency = input.pumpEfficiency ?? 0.85
  const massFlow = input.massFlow ?? 1
  for (const [name, v] of [['boilerBar', input.boilerBar], ['condenserBar', input.condenserBar]] as const) {
    if (!Number.isFinite(v) || !(v > 0)) throw new CycleError(`rankine: ${name} is a pressure in bar and must be above zero; got ${v}`)
  }
  if (!(turbineEfficiency > 0 && turbineEfficiency <= 1)) throw new CycleError(`rankine: turbineEfficiency is above 0 and at most 1; got ${turbineEfficiency}`)
  if (!(pumpEfficiency > 0 && pumpEfficiency <= 1)) throw new CycleError(`rankine: pumpEfficiency is above 0 and at most 1; got ${pumpEfficiency}`)
  if (!(massFlow > 0)) throw new CycleError(`rankine: massFlow is above 0 kg/s; got ${massFlow}`)
  const pb = input.boilerBar * 1e5, pc = input.condenserBar * 1e5
  if (pb <= pc) throw new CycleError(`rankine: the boiler pressure (${input.boilerBar} bar) must be above the condenser pressure (${input.condenserBar} bar), or the turbine has nothing to expand through`)
  if (pb >= f.pMax) throw new CycleError(`rankine: ${f.name} at ${input.boilerBar} bar is above 97 % of the critical pressure (${(f.pMax / 1e5).toFixed(0)} bar). Supercritical boilers are not supported.`)
  try {
    const s1 = f.px(pc, 0)
    const wps = s1.v * (pb - pc) // isentropic pump work of an incompressible liquid, J/kg
    const h2 = s1.h + wps / pumpEfficiency
    const s2 = f.ph(pb, h2)
    const Tsat = f.satP(pb)
    let s3: State
    if (input.inletTemp === undefined) s3 = f.px(pb, 1)
    else {
      if (K(input.inletTemp) < Tsat - 1e-6) throw new CycleError(`rankine: the turbine inlet temperature (${input.inletTemp} degC) is below the boiling point at ${input.boilerBar} bar (${C(Tsat).toFixed(1)} degC): that is liquid, not steam. Raise it, or leave inletTemp out for saturated steam.`)
      s3 = K(input.inletTemp) - Tsat < 1e-6 ? f.px(pb, 1) : f.pT(pb, K(input.inletTemp))
    }
    const s4s = f.ps(pc, s3.s)
    const h4 = s3.h - turbineEfficiency * (s3.h - s4s.h)
    const s4 = f.ph(pc, h4)
    const turbineWork = massFlow * (s3.h - s4.h)
    const pumpWork = massFlow * (s2.h - s1.h)
    const heatIn = massFlow * (s3.h - s2.h)
    const heatOut = massFlow * (s4.h - s1.h)
    const netWork = turbineWork - pumpWork
    const efficiency = netWork / heatIn
    const Thi = Math.max(s3.T, s2.T), Tlo = Math.min(s1.T, s4.T)
    const carnot = 1 - Tlo / Thi
    const firstLawResidual = Math.abs(heatIn - heatOut - netWork) / heatIn
    const secondLawMargin = (s4.s - s3.s) + (s2.s - s1.s) // entropy made in turbine and pump, per kg: not negative
    const checks = { firstLawResidual, secondLawMargin, carnotMargin: carnot - efficiency }
    if (!(firstLawResidual < 1e-9)) throw new CycleError(`rankine: the first law does not close (residual ${firstLawResidual.toExponential(2)})`)
    if (!(secondLawMargin > -1e-6 * Math.abs(s3.s))) throw new CycleError('rankine: the turbine or pump would destroy entropy: the inputs are not physical')
    if (!(efficiency < carnot)) throw new CycleError(`rankine: efficiency ${(efficiency * 100).toFixed(1)} % is above the Carnot limit ${(carnot * 100).toFixed(1)} %`)
    const pts = [s1, s2, s3, s4].map((s, i) => ({ ...s, n: (i + 1) as 1 | 2 | 3 | 4 })) as Rankine['states']
    return {
      fluid: f,
      input: { fluid: f.id, boilerBar: input.boilerBar, condenserBar: input.condenserBar, inletTemp: input.inletTemp ?? null, turbineEfficiency, pumpEfficiency, massFlow },
      states: pts, state4s: s4s, pBoiler: pb, pCondenser: pc,
      turbineWork, pumpWork, netWork, heatIn, heatOut, efficiency, backWorkRatio: pumpWork / turbineWork, carnot, exitQuality: s4.phase === 'vapour' ? 1 : s4.x, checks,
    }
  } catch (e) {
    if (e instanceof OutOfRange) throw new CycleError(`rankine: ${e.message}`)
    throw e
  }
}
