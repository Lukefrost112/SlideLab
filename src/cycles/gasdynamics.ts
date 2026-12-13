// One-dimensional, steady, isentropic flow of an ideal gas with constant specific heats, through a duct whose area changes:
// the nozzle and diffuser formulas of the textbooks. Everything is in SI (Pa, K, m/s, m2, kg/s).
//
// What it leaves out: friction, heat transfer, shocks inside the duct (the flow is the shock-free design flow: the exit pressure is whatever
// the area ratio gives), real-gas effects, condensation. Fine for air and for steam well above saturation at moderate Mach numbers.

export interface Gas {
  /** Ratio of specific heats cp/cv. */
  k: number
  /** Specific gas constant, J/(kg K). */
  R: number
}
export const AIR: Gas = { k: 1.4, R: 287.05 }
/** Superheated steam treated as an ideal gas: a rough model, good to a few percent far from saturation. */
export const STEAM_IDEAL: Gas = { k: 1.3, R: 461.5 }

const check = (name: string, v: number, ok: boolean) => {
  if (!Number.isFinite(v) || !ok) throw new RangeError(`Gas dynamics: ${name} is ${v}, which is not allowed`)
}

/** T0/T: how much the gas cooled when it sped up to Mach M. */
export const totalTempRatio = (M: number, k: number): number => 1 + ((k - 1) / 2) * M * M
/** T/T0 */
export const tempRatio = (M: number, k: number): number => 1 / totalTempRatio(M, k)
/** p/p0 */
export const pressureRatio = (M: number, k: number): number => Math.pow(tempRatio(M, k), k / (k - 1))
/** rho/rho0 */
export const densityRatio = (M: number, k: number): number => Math.pow(tempRatio(M, k), 1 / (k - 1))
/** A/A*: the area needed to pass the flow, relative to the area at Mach 1. Has its minimum, 1, at M = 1. */
export function areaRatio(M: number, k: number): number {
  check('Mach number', M, M > 0)
  return (1 / M) * Math.pow((2 / (k + 1)) * totalTempRatio(M, k), (k + 1) / (2 * (k - 1)))
}

/** The Mach number at area ratio A/A* >= 1, on the subsonic or the supersonic branch. */
export function machFromAreaRatio(ar: number, k: number, branch: 'subsonic' | 'supersonic'): number {
  check('area ratio A/A*', ar, ar >= 1 - 1e-12)
  if (ar <= 1 + 1e-12) return 1
  let lo = branch === 'subsonic' ? 1e-6 : 1, hi = branch === 'subsonic' ? 1 : 60
  // A/A* falls with M on the subsonic side and rises on the supersonic side
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2
    const a = areaRatio(m, k)
    if ((branch === 'subsonic') === (a > ar)) lo = m
    else hi = m
  }
  return (lo + hi) / 2
}

/** Mass flow per unit of throat area through a choked throat, kg/(s m2), for stagnation conditions p0, T0. */
export function chokedFlux(gas: Gas, p0: number, T0: number): number {
  const { k, R } = gas
  return (p0 / Math.sqrt(R * T0)) * Math.sqrt(k) * Math.pow(2 / (k + 1), (k + 1) / (2 * (k - 1)))
}

export interface NozzleInput {
  gas?: Gas
  /** Stagnation pressure, Pa, and temperature, K, of the gas in the reservoir. */
  p0: number
  T0: number
  /** Inlet area over throat area (> 1). Default 2.5. */
  inletToThroat?: number
  /** Exit area over throat area (> 1). Default 3. */
  exitToThroat?: number
  /** Throat area, m2. Default 1e-3. */
  throatArea?: number
  /** Where the throat is along the length, 0 to 1. Default 0.4. */
  throatAt?: number
  /** Mach number at the throat. 1 (default) is the choked nozzle, supersonic after the throat; below 1 is a venturi, subsonic everywhere and the flow below the choking rate. */
  throatMach?: number
}

export interface NozzlePoint {
  /** Position along the length, 0 to 1. */
  x: number
  /** Area and radius relative to the throat (radius 1 at the throat), and area in m2. */
  radius: number
  area: number
  M: number
  T: number
  p: number
  /** Speed, m/s. */
  v: number
  rho: number
}

export interface NozzleFlow {
  input: Required<Omit<NozzleInput, 'gas'>> & { gas: Gas }
  points: NozzlePoint[]
  /** kg/s, the same at every section (the test of the solution). */
  massFlow: number
  /** The exit values: the last point. */
  exit: NozzlePoint
  /** Specific stagnation enthalpy (cp T0 = cp T + v2/2) is the same everywhere: the largest relative departure found. */
  energyResidual: number
  choked: boolean
}

/** Radius of the duct (1 at the throat) at x: a smooth converging part, then a smooth diverging one (cosine blends: no kinks, slope zero at the throat). */
export function nozzleRadius(x: number, inputs: { inletToThroat: number; exitToThroat: number; throatAt: number }): number {
  const ri = Math.sqrt(inputs.inletToThroat), re = Math.sqrt(inputs.exitToThroat), xt = inputs.throatAt
  if (x <= xt) { const u = x / xt; return 1 + (ri - 1) * 0.5 * (1 + Math.cos(Math.PI * u)) }
  const u = (x - xt) / (1 - xt)
  return 1 + (re - 1) * 0.5 * (1 - Math.cos(Math.PI * u))
}

/** Solve the isentropic flow along the duct. Throws a RangeError with words for impossible input. */
export function nozzleFlow(input: NozzleInput, samples = 80): NozzleFlow {
  const gas = input.gas ?? AIR
  const inletToThroat = input.inletToThroat ?? 2.5, exitToThroat = input.exitToThroat ?? 3
  const throatAt = input.throatAt ?? 0.4, throatArea = input.throatArea ?? 1e-3, throatMach = input.throatMach ?? 1
  check('stagnation pressure p0', input.p0, input.p0 > 0)
  check('stagnation temperature T0', input.T0, input.T0 > 0)
  check('inlet-to-throat area ratio', inletToThroat, inletToThroat > 1)
  check('exit-to-throat area ratio', exitToThroat, exitToThroat > 1)
  check('throat position', throatAt, throatAt > 0.05 && throatAt < 0.95)
  check('throat Mach number', throatMach, throatMach > 0 && throatMach <= 1)
  if (!(gas.k > 1) || !(gas.R > 0)) throw new RangeError('Gas dynamics: the gas needs k > 1 and R > 0')
  const { k, R } = gas
  const cp = (k * R) / (k - 1)
  const choked = throatMach === 1
  // A*: the area at which this flow would be at Mach 1; the throat is bigger than that when the throat Mach number is below 1
  const aStar = throatArea / areaRatio(throatMach, k)
  const shape = { inletToThroat, exitToThroat, throatAt }
  const points: NozzlePoint[] = []
  let worst = 0
  for (let i = 0; i <= samples; i++) {
    const x = i / samples
    const radius = nozzleRadius(x, shape)
    const area = throatArea * radius * radius
    const ar = area / aStar
    const branch = x <= throatAt || !choked ? 'subsonic' : 'supersonic'
    const M = machFromAreaRatio(ar, k, branch)
    const T = input.T0 * tempRatio(M, k)
    const p = input.p0 * pressureRatio(M, k)
    const v = M * Math.sqrt(k * R * T)
    const rho = p / (R * T)
    worst = Math.max(worst, Math.abs((cp * T + (v * v) / 2) / (cp * input.T0) - 1))
    points.push({ x, radius, area, M, T, p, v, rho })
  }
  const mid = points.reduce((a, b) => (Math.abs(b.x - throatAt) < Math.abs(a.x - throatAt) ? b : a))
  return { input: { gas, p0: input.p0, T0: input.T0, inletToThroat, exitToThroat, throatArea, throatAt, throatMach }, points, massFlow: mid.rho * mid.v * mid.area, exit: points[points.length - 1]!, energyResidual: worst, choked }
}
