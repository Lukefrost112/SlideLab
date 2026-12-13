// Heat made inside a battery cell, split in two parts.
//
// SIGN CONVENTION (the same in the code, the plot and the slide):
//   current I is positive on DISCHARGE and negative on CHARGE, in amperes;
//   heat is positive when the cell MAKES heat (the cell warms) and negative when it TAKES IN heat (the cell cools).
//   resistance part  Q_irr = I^2 R                 always positive, whichever way the current flows
//   reaction part    Q_rev = -I T dU/dT            changes sign with the current:
//                      dU/dT is the entropy coefficient, the change of the open-circuit voltage U with temperature, V/K.
//   With dU/dT < 0 the reaction part makes heat on discharge and takes it in on charge; with dU/dT > 0 it is the other way round.
//   Real cells: dU/dT depends on the state of charge and can have either sign. The demo value is invented.
// Total Q = Q_irr + Q_rev (Bernardi). Leaves out heat of mixing, side reactions, the change of R with temperature and state of charge.

export type Direction = 'charge' | 'discharge'

export interface HeatSplitInput {
  /** Cell capacity, Ah. The C-rate is current over capacity numerically: 1C = capacity in amperes. Default 60. */
  capacityAh?: number
  /** Internal resistance, milliohm. Default 1. */
  resistanceMOhm?: number
  /** Entropy coefficient dU/dT, mV/K. Default -0.1. */
  dUdTmVK?: number
  /** Cell temperature, degC. Default 25. */
  tempC?: number
  /** Charging or discharging speed, in C (above zero). */
  cRate: number
  direction: Direction
}

export interface HeatSplit {
  /** A, signed: positive on discharge, negative on charge. */
  current: number
  /** W, always positive. */
  resistive: number
  /** W, positive = heat made, negative = heat taken in. */
  reaction: number
  total: number
  /** Share of the heat flow that is reaction, in magnitude: |Q_rev| / (Q_irr + |Q_rev|). */
  reactionShare: number
  /** The C-rate at which the two parts are equal in size: T |dU/dT| / (R capacity). Below it the reaction part is the larger. */
  crossoverC: number
}

export class HeatSplitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'HeatSplitError'
  }
}

const K = 273.15

export function heatSplit(input: HeatSplitInput): HeatSplit {
  const cap = input.capacityAh ?? 60, rM = input.resistanceMOhm ?? 1, du = input.dUdTmVK ?? -0.1, tC = input.tempC ?? 25
  if (!(cap > 0)) throw new HeatSplitError(`heatSplit: capacity must be above zero; got ${cap} Ah`)
  if (!(rM > 0)) throw new HeatSplitError(`heatSplit: resistance must be above zero; got ${rM} mOhm`)
  if (!(input.cRate >= 0) || !Number.isFinite(input.cRate)) throw new HeatSplitError(`heatSplit: the C-rate is a speed, zero or more; got ${input.cRate}. Say charge or discharge with 'direction'`)
  if (input.direction !== 'charge' && input.direction !== 'discharge') throw new HeatSplitError(`heatSplit: direction is 'charge' or 'discharge'; got ${JSON.stringify(input.direction)}`)
  if (!(tC + K > 0)) throw new HeatSplitError(`heatSplit: temperature ${tC} degC is below absolute zero`)
  const T = tC + K, R = rM / 1000, dUdT = du / 1000
  const I = (input.direction === 'discharge' ? 1 : -1) * input.cRate * cap
  const resistive = I * I * R
  const reaction = -I * T * dUdT
  return { current: I, resistive, reaction, total: resistive + reaction, reactionShare: resistive + Math.abs(reaction) > 0 ? Math.abs(reaction) / (resistive + Math.abs(reaction)) : 0, crossoverC: (T * Math.abs(dUdT)) / (R * cap) }
}

/** The two parts against C-rate, 0 to `maxC`, for drawing. */
export function heatSplitCurve(input: Omit<HeatSplitInput, 'cRate'>, maxC = 3, n = 60): { c: number; resistive: number; reaction: number; total: number }[] {
  return Array.from({ length: n + 1 }, (_, i) => { const c = (maxC * i) / n; const s = heatSplit({ ...input, cRate: c }); return { c, resistive: s.resistive, reaction: s.reaction, total: s.total } })
}
