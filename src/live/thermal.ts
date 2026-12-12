// Thermal physics for slides about batteries, electronics and cooling. Plain functions, SI units inside:
//   power W, energy J, temperature degC (only differences matter; kelvin steps are the same size), time s, mass kg,
//   heat capacity J/K (mass x specific heat), conductance W/K (h x A), flow kg/s.
// Convert only for display (minutes, litres per minute). Every function says what it leaves out.
import { solve } from './solve.ts'

// ---- heat in a resistor ----

/**
 * Joule heat in a resistor: Q = I^2 R. current A, resistance ohm, result W.
 * Leaves out: resistance changing with temperature, and any heat that is not resistive (reaction heat in a cell).
 */
export function jouleHeat(current: number, resistance: number): number {
  return current * current * resistance
}

// ---- one lump of material that warms and cools ----

/** A body at one temperature: m c dT/dt = Q - G (T - ambient), where G = h A. */
export interface LumpedBody {
  /** m c, J/K */
  capacity: number
  /** h A, W/K. Zero: perfectly insulated. */
  conductance: number
  /** Surroundings, degC */
  ambient: number
  /** Temperature at time 0, degC. Default: ambient. */
  start?: number
}

/** Time constant m c / (h A), s. Infinity when nothing leaves. */
export function timeConstant(capacity: number, conductance: number): number {
  return conductance > 0 ? capacity / conductance : Infinity
}

/** Temperature the body would settle at for constant heat Q: ambient + Q / (h A), degC. Infinity without loss and with heat. */
export function steadyTemperature(body: LumpedBody, heat: number): number {
  if (body.conductance > 0) return body.ambient + heat / body.conductance
  return heat > 0 ? Infinity : heat < 0 ? -Infinity : (body.start ?? body.ambient)
}

/**
 * Closed form for constant heat Q (W) from time 0: T = T_inf + (T_start - T_inf) e^(-t/tau), tau = m c / (h A).
 * With no loss it is the straight line T_start + Q t / (m c).
 * Leaves out: temperature differences inside the body (valid while h L / k is small, Biot number below about 0.1).
 */
export function lumpedTemperature(body: LumpedBody, heat: number, t: number): number {
  const t0 = body.start ?? body.ambient
  if (body.conductance <= 0) return t0 + (heat * t) / body.capacity
  const inf = steadyTemperature(body, heat)
  return inf + (t0 - inf) * Math.exp((-t * body.conductance) / body.capacity)
}

/**
 * Time at which the body first reaches `limit` for constant heat, s; `null` when it never does
 * (it settles below the limit, or the heat is zero). 0 when it starts at or above the limit.
 */
export function lumpedTimeToReach(body: LumpedBody, heat: number, limit: number): number | null {
  const t0 = body.start ?? body.ambient
  if (t0 >= limit) return 0
  if (body.conductance <= 0) return heat > 0 ? (body.capacity * (limit - t0)) / heat : null
  const inf = steadyTemperature(body, heat)
  if (!(inf > limit)) return null
  return -(body.capacity / body.conductance) * Math.log((limit - inf) / (t0 - inf))
}

export interface Curve { t: number[]; temperature: number[] }

/**
 * The same body integrated numerically (RK4), for heat that changes in time. `heat` is W, or a function of time in s.
 * For constant heat it agrees with `lumpedTemperature` to the accuracy of RK4 (error ~ dt^4).
 */
export function lumpedCurve(body: LumpedBody, heat: number | ((t: number) => number), o: { t: number; dt: number }): Curve {
  const q = typeof heat === 'number' ? () => heat : heat
  const f = (t: number, T: number) => (q(t) - body.conductance * (T - body.ambient)) / body.capacity
  const s = solve(f, { y0: body.start ?? body.ambient, t: o.t, dt: o.dt })
  return { t: s.t, temperature: s.y }
}

// ---- coolant ----

/** Heat carried away by a coolant stream: temperature rise dT = Q / (mdot c). Q W, mdot kg/s, c J/(kg K); result K. Infinity when nothing flows and Q > 0. */
export function coolantRise(heat: number, flow: number, specificHeat: number): number {
  const mc = flow * specificHeat
  return mc > 0 ? heat / mc : heat > 0 ? Infinity : 0
}

/**
 * Effective conductance of a body cooled by a stream, W/K: G = mdot c (1 - e^(-NTU)), NTU = UA / (mdot c).
 * A stream at inlet temperature T_in leaves a body at T with T - (T - T_in) e^(-NTU), so the heat it takes is G (T - T_in).
 * G rises with flow and saturates at UA: past some flow, more water does little.
 * Leaves out: the body is at one temperature, UA does not change with flow (in reality the film coefficient rises with flow, so this is on the cautious side).
 */
export function coolingConductance(ua: number, flow: number, specificHeat: number): number {
  const mc = flow * specificHeat
  if (!(mc > 0)) return 0
  return -mc * Math.expm1(-ua / mc)
}

/**
 * Temperature of each of `cells` identical cells in a row along one coolant channel, steady state, degC.
 * Each makes `heatPerCell` W; the coolant gains heatPerCell / (mdot c) in every cell, and a cell sits `heatPerCell / cellConductance`
 * above the coolant around it (taken as the average of the coolant going in and out of that cell).
 * Leaves out: heat conducted between neighbouring cells, and the change of coolant properties with temperature.
 */
export function coolantRow(o: { cells: number; heatPerCell: number; inlet: number; flow: number; specificHeat: number; cellConductance: number }): number[] {
  const rise = coolantRise(o.heatPerCell, o.flow, o.specificHeat)
  return Array.from({ length: o.cells }, (_, i) => o.inlet + rise * (i + 0.5) + o.heatPerCell / o.cellConductance)
}

// ---- melting at constant temperature: the enthalpy method ----

/**
 * A lump that contains a material melting at one temperature (a wax layer, a phase-change pad).
 * Everything is in terms of heat capacities so that body and material go together: capacity = m_body c_body + m_wax c_wax.
 */
export interface MeltingBody {
  /** J/K while solid */
  capacitySolid: number
  /** J/K while liquid */
  capacityLiquid: number
  /** m L, J: heat to melt all of the material */
  latent: number
  /** degC */
  meltAt: number
  /** h A, W/K */
  conductance: number
  /** degC */
  ambient: number
  /** degC at time 0. Default: ambient. */
  start?: number
}

/**
 * Enthalpy H (J, zero for the solid at the melting temperature) as the state: this makes T(H) a continuous, piecewise linear function,
 * and the plateau at the melting temperature comes out by itself instead of needing a special case.
 *   H < 0:            solid,   T = Tm + H / C_solid
 *   0 <= H <= m L:    melting, T = Tm, liquid fraction H / (m L)
 *   H > m L:          liquid,  T = Tm + (H - m L) / C_liquid
 */
export function temperatureAt(b: MeltingBody, H: number): number {
  if (H < 0) return b.meltAt + H / b.capacitySolid
  if (H <= b.latent) return b.meltAt
  return b.meltAt + (H - b.latent) / b.capacityLiquid
}
export function liquidFractionAt(b: MeltingBody, H: number): number {
  return b.latent > 0 ? Math.min(1, Math.max(0, H / b.latent)) : H > 0 ? 1 : 0
}
/** Enthalpy of the solid (T <= Tm) or the liquid (T > Tm) at temperature T; at exactly Tm it is the solid with no melted part. */
export function enthalpyAt(b: MeltingBody, T: number): number {
  return T <= b.meltAt ? b.capacitySolid * (T - b.meltAt) : b.latent + b.capacityLiquid * (T - b.meltAt)
}

export interface MeltingResult extends Curve {
  /** 0 solid ... 1 all melted */
  liquid: number[]
  /** Where the heat went, in J, over the whole run. */
  energy: { in: number; sensible: number; latent: number; lost: number }
}

/**
 * Heat a MeltingBody with `heat` W (a number, or a function of time in s) for `t` seconds, RK4 in enthalpy.
 * Three things are integrated together: enthalpy, the heat lost to the surroundings and the heat put in, so the balance
 *   in = sensible + latent + lost
 * can be checked against sensible and latent worked out from the end state alone.
 * Leaves out: temperature differences inside (one temperature for body and material), a melting range (it melts at one temperature),
 * supercooling, density change, convection in the melt, and heat capacity changing with temperature.
 * With the loss term on, melting only finishes when the heat is above G (Tm - ambient); below that the plateau never ends.
 */
export function simulateMelting(b: MeltingBody, heat: number | ((t: number) => number), o: { t: number; dt: number }): MeltingResult {
  const q = typeof heat === 'number' ? () => heat : heat
  const start = b.start ?? b.ambient
  const f = (t: number, y: number[]): number[] => {
    const loss = b.conductance * (temperatureAt(b, y[0]!) - b.ambient)
    return [q(t) - loss, loss, q(t)]
  }
  const H0 = enthalpyAt(b, start)
  const s = solve(f, { y0: [H0, 0, 0], t: o.t, dt: o.dt })
  const last = s.y.at(-1)!
  const Tend = temperatureAt(b, last[0]!)
  const f0 = liquidFractionAt(b, H0)
  const f1 = liquidFractionAt(b, last[0]!)
  const latent = b.latent * (f1 - f0)
  // sensible heat from the two temperatures alone, split at the melting point
  const below = (T: number) => Math.min(T, b.meltAt)
  const above = (T: number) => Math.max(T, b.meltAt)
  const sensible = b.capacitySolid * (below(Tend) - below(start)) + b.capacityLiquid * (above(Tend) - above(start))
  return {
    t: s.t,
    temperature: s.y.map((y) => temperatureAt(b, y[0]!)),
    liquid: s.y.map((y) => liquidFractionAt(b, y[0]!)),
    energy: { in: last[2]!, sensible, latent, lost: last[1]! },
  }
}

// ---- reading results ----

/**
 * First time the curve rises through `limit`, found by linear interpolation between samples (never snapped to the grid).
 * `null` when it never does. 0 when the first sample is already at or above it.
 */
export function crossingTime(t: readonly number[], y: readonly number[], limit: number): number | null {
  if (y.length === 0) return null
  if (y[0]! >= limit) return 0
  for (let i = 1; i < y.length; i++) {
    if (y[i]! >= limit) {
      const a = y[i - 1]!, b = y[i]!
      return t[i - 1]! + ((limit - a) / (b - a)) * (t[i]! - t[i - 1]!)
    }
  }
  return null
}

/** At most about `max` points of a curve, always keeping the first and the last. For drawing; compute with the full data. */
export function thin<T>(points: readonly T[], max: number): T[] {
  if (points.length <= max) return [...points]
  const k = Math.ceil((points.length - 1) / (max - 1))
  const out: T[] = []
  for (let i = 0; i < points.length - 1; i += k) out.push(points[i]!)
  out.push(points.at(-1)!)
  return out
}
