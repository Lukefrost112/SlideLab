// Isentropic flow of an ideal gas through a duct, one dimension. Pure functions, no three.js: the nozzle model takes its shape from them
// and the slide draws its curves from them, so the picture and the numbers cannot disagree.
// Standard relations (gamma = 1.4, M = 2): A/A* = 1.6875, T/T0 = 0.5556, p/p0 = 0.1278.

export const GAMMA_AIR = 1.4
export const R_AIR = 287 // J/(kg K)

/** T/T0 at Mach M. */
export function temperatureRatio(m: number, gamma = GAMMA_AIR): number {
  return 1 / (1 + ((gamma - 1) / 2) * m * m)
}
/** p/p0 at Mach M. */
export function pressureRatio(m: number, gamma = GAMMA_AIR): number {
  return temperatureRatio(m, gamma) ** (gamma / (gamma - 1))
}
/** rho/rho0 at Mach M. */
export function densityRatio(m: number, gamma = GAMMA_AIR): number {
  return temperatureRatio(m, gamma) ** (1 / (gamma - 1))
}
/** A/A* at Mach M: the duct area needed, in units of the throat (M = 1) area. */
export function areaRatio(m: number, gamma = GAMMA_AIR): number {
  if (m <= 0) return Infinity
  const k = (gamma + 1) / (2 * (gamma - 1))
  return (1 / m) * ((2 / (gamma + 1)) * (1 + ((gamma - 1) / 2) * m * m)) ** k
}

/** The Mach number for an area ratio A/A* >= 1 on the subsonic or the supersonic branch (bisection: areaRatio falls then rises with M). */
export function machFromAreaRatio(ratio: number, branch: 'subsonic' | 'supersonic', gamma = GAMMA_AIR): number {
  if (ratio <= 1) return 1
  let lo = branch === 'subsonic' ? 1e-6 : 1
  let hi = branch === 'subsonic' ? 1 : 60
  for (let i = 0; i < 90; i++) {
    const mid = (lo + hi) / 2
    const a = areaRatio(mid, gamma)
    // subsonic: the area falls as M grows; supersonic: it grows
    if ((a > ratio) === (branch === 'subsonic')) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

/** Speed of sound (m/s) at static temperature T (K). */
export const soundSpeed = (t: number, gamma = GAMMA_AIR, r = R_AIR): number => Math.sqrt(gamma * r * t)

export interface Stagnation { t0: number; p0: number; gamma?: number; r?: number }
export interface GasState { mach: number; t: number; p: number; velocity: number; density: number }
/** Static temperature, pressure, speed and density at Mach M for a gas at rest at (T0, p0). */
export function gasState(m: number, s: Stagnation): GasState {
  const gamma = s.gamma ?? GAMMA_AIR, r = s.r ?? R_AIR
  const t = s.t0 * temperatureRatio(m, gamma)
  const p = s.p0 * pressureRatio(m, gamma)
  return { mach: m, t, p, velocity: m * soundSpeed(t, gamma, r), density: p / (r * t) }
}

/** Smooth step with zero slope at both ends. */
const smooth = (s: number): number => s * s * (3 - 2 * s)

export interface NozzleShape {
  /** Throat radius (m). */
  throatRadius: number
  /** Mach number the duct is drawn for at the inlet (subsonic) and at the outlet (supersonic). */
  inletMach: number
  exitMach: number
  /** Length of the converging and the diverging part (m). */
  convergeLength: number
  divergeLength: number
  gamma: number
}
export const defaultNozzle: NozzleShape = { throatRadius: 0.04, inletMach: 0.2, exitMach: 2, convergeLength: 0.17, divergeLength: 0.2, gamma: GAMMA_AIR }

/** Radii that the isentropic relations fix at the two ends: A/A* of the inlet and the outlet, turned into radii. */
export function nozzleEnds(s: NozzleShape): { inletRadius: number; exitRadius: number } {
  return {
    inletRadius: s.throatRadius * Math.sqrt(areaRatio(s.inletMach, s.gamma)),
    exitRadius: s.throatRadius * Math.sqrt(areaRatio(s.exitMach, s.gamma)),
  }
}

/** Radius of the gas passage at x (0 at the inlet, convergeLength at the throat). Smooth, with zero slope at the inlet, at the throat and at the outlet. */
export function nozzleRadius(x: number, s: NozzleShape = defaultNozzle): number {
  const { inletRadius, exitRadius } = nozzleEnds(s)
  if (x <= s.convergeLength) return s.throatRadius + (inletRadius - s.throatRadius) * (1 - smooth(Math.max(0, x) / s.convergeLength))
  return s.throatRadius + (exitRadius - s.throatRadius) * smooth(Math.min(1, (x - s.convergeLength) / s.divergeLength))
}

/** Mach number at x: the branch of A/A* that belongs to the side of the throat. */
export function nozzleMach(x: number, s: NozzleShape = defaultNozzle): number {
  const ratio = (nozzleRadius(x, s) / s.throatRadius) ** 2
  if (Math.abs(x - s.convergeLength) < 1e-9) return 1
  return machFromAreaRatio(ratio, x < s.convergeLength ? 'subsonic' : 'supersonic', s.gamma)
}

export const nozzleLength = (s: NozzleShape = defaultNozzle): number => s.convergeLength + s.divergeLength

/** One station along the nozzle: where, how wide, and what the gas does there. */
export function nozzleStation(x: number, gas: Stagnation, s: NozzleShape = defaultNozzle): GasState & { x: number; radius: number; areaRatio: number } {
  const radius = nozzleRadius(x, s)
  return { x, radius, areaRatio: (radius / s.throatRadius) ** 2, ...gasState(nozzleMach(x, s), { gamma: s.gamma, ...gas }) }
}

/** `n + 1` stations from the inlet to the outlet. */
export function nozzleStations(n: number, gas: Stagnation, s: NozzleShape = defaultNozzle) {
  return Array.from({ length: n + 1 }, (_, i) => nozzleStation((i / n) * nozzleLength(s), gas, s))
}
