// Thermal runaway jumping from cell to cell in a pack: a lumped network, calculated, not drawn.
//
// WHAT IS MODELLED
//   Cells sit on a grid (hexagonal rows like round cells packed together, or a square grid). Each cell is one temperature T_i with
//   a heat capacity C. Heat flows between touching neighbours (conductance G_n, W/K per touching pair) and from every cell to a
//   coolant plate at a fixed temperature (G_c, W/K per cell):
//       C dT_i/dt = q_i(t) + sum_j G_n (T_j - T_i) + G_c (T_coolant - T_i)
//   One cell is in runaway at t = 0. Any other cell that reaches the trigger temperature goes into runaway too, once, and releases a
//   fixed energy at a constant power over a fixed time (q_i above). That is all: no chemistry, no gas flow, no radiation.
//
// WHAT IT LEAVES OUT (on purpose: this is a teaching model, not a prediction)
//   - Temperature differences inside a cell (one temperature per cell, so Biot well below 0.1 is assumed).
//   - Heat that leaves the cell with vented gas and ejected material. That is real and large; it is handled by one number,
//     `ventedFraction`: this share of the total chemical heat never reaches the cells and is left out of the balance.
//     The rest, `releaseEnergy * (1 - ventedFraction)`, is what heats the cell and, through it, its neighbours.
//   - Radiation, hot gas reaching other cells, short circuits, flames, a trigger that depends on how fast a cell heats.
//   - Conductances that change with temperature (they are constants here). Real contact and air gaps change when cells swell and burst.
//   - Cell to cell differences: every cell is the same, so the pack is a clean pattern and the front is easy to see.
//   The barrier is a layer between neighbours that cuts the cell to cell conductance by a fraction `barrier` (0 = none, 1 = perfect).
//   It does not touch the path to the coolant.
//
// NUMBERS
//   Every default below is SAMPLE data: plausible for a round cell of about 50 g, invented for the demo, not measured on any product.
//   A typical round cell has C of 45 to 50 J/K and, once it fails, a surface temperature of several hundred degrees.
//
// NUMERICS
//   RK4 with a fixed step (default 0.25 s). The step is checked against C / (sum of the cell's conductances): it is shortened
//   to at most half of that, so the integration cannot blow up. The heat release of a step is its exact integral (the part of the
//   release window that overlaps the step), and the crossing of the trigger temperature is found by interpolation inside the step, so
//   trigger times are not snapped to the grid. The result is stored every 0.5 s: any time is then a lookup, not another integration.
//   Results are remembered per set of inputs. Nothing here reads a clock or a random number.

export type SpreadLayout = 'hex' | 'square'

export interface SpreadParams {
  rows: number
  cols: number
  /** `hex`: every other row shifted half a cell, six neighbours. `square`: four neighbours. */
  layout: SpreadLayout
  /** Index (row * cols + col) of the cell that is in runaway at t = 0. It starts at the trigger temperature. */
  first: number
  /** Heat capacity of one cell, J/K. */
  capacity: number
  /** Conductance between two touching cells, W/K, before any barrier. */
  neighbourConductance: number
  /** Conductance from one cell to the coolant, W/K. */
  coolantConductance: number
  /** Coolant temperature, degC. All cells start here, except the first. */
  coolantTemperature: number
  /** A cell that reaches this temperature goes into runaway, degC. */
  triggerTemperature: number
  /** Chemical heat of one cell in runaway, J (all of it, before venting). */
  releaseEnergy: number
  /** Share of `releaseEnergy` that leaves with gas and ejecta and never heats the cells, 0 to 1. */
  ventedFraction: number
  /** The time the heat is released over, s. */
  releaseTime: number
  /** Share of the cell to cell heat flow the barrier stops, 0 (no barrier) to 1. */
  barrier: number
  /** How long the run is, s. */
  horizon: number
  /** Wanted integration step, s. Shortened if the stability check needs it. */
  dt: number
}

/** SAMPLE data: a pack of round cells of about 50 g, 5 rows of 8, in hexagonal packing. Invented, not measured. */
export const SAMPLE_PACK: Readonly<SpreadParams> = {
  rows: 5,
  cols: 8,
  layout: 'hex',
  first: 2 * 8, // middle row, left end: three neighbours, and the whole pack to cross
  capacity: 48, // SAMPLE, J/K: about 50 g at 0.95 J/(g K)
  neighbourConductance: 0.2, // SAMPLE, W/K per touching pair (line contact plus a thin air gap)
  coolantConductance: 0.05, // SAMPLE, W/K per cell into a cold plate under the pack, through a thermal pad
  coolantTemperature: 25, // SAMPLE, degC
  triggerTemperature: 100, // SAMPLE, degC: where self-heating of the cell runs away
  releaseEnergy: 50000, // SAMPLE, J: chemical heat of a full cell, tens of kJ
  ventedFraction: 0.4, // SAMPLE: about two fifths leave with the gas and ejecta
  releaseTime: 20, // SAMPLE, s
  barrier: 0,
  horizon: 360,
  dt: 0.25,
}

/** SAMPLE: a layer between cells that stops this share of the heat flow between neighbours (an insulating sheet). */
export const SAMPLE_BARRIER = 0.9

/** Sampling interval of the stored history, s. */
export const SAMPLE_DT = 0.5

export interface Geometry {
  /** Centre of each cell in units of the cell pitch (centre to centre distance of touching cells). x to the right, y down. */
  centres: [number, number][]
  /** Touching pairs [i, j], i < j. */
  pairs: [number, number][]
  /** Width and height of the whole pack in pitches, measured between the outermost centres. */
  width: number
  height: number
}

/** Where the cells are and who touches whom. */
export function packGeometry(rows: number, cols: number, layout: SpreadLayout): Geometry {
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || cols < 1) throw new Error(`packGeometry: rows and cols must be whole numbers of at least 1, got ${rows} x ${cols}`)
  const centres: [number, number][] = []
  const pairs: [number, number][] = []
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= rows || c >= cols ? -1 : r * cols + c)
  const add = (i: number, j: number) => { if (j >= 0 && i !== j) pairs.push(i < j ? [i, j] : [j, i]) }
  const row = layout === 'hex' ? Math.sqrt(3) / 2 : 1
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shift = layout === 'hex' && r % 2 === 1 ? 0.5 : 0
      centres.push([c + shift, r * row])
      const i = at(r, c)
      add(i, at(r, c + 1))
      if (layout === 'square') add(i, at(r + 1, c))
      else {
        // odd rows are shifted right by half a pitch: below an even-row cell sit columns c-1 and c, below an odd-row cell c and c+1
        add(i, at(r + 1, r % 2 === 0 ? c - 1 : c))
        add(i, at(r + 1, r % 2 === 0 ? c : c + 1))
      }
    }
  }
  return { centres, pairs, width: cols - 1 + (layout === 'hex' && rows > 1 ? 0.5 : 0), height: (rows - 1) * row }
}

export interface SpreadEnergy {
  /** Heat released into the cells so far, J (after venting). */
  released: number
  /** Heat held in the cells now, relative to the start, J. */
  stored: number
  /** Heat given to the coolant so far, J. */
  lost: number
}

export interface SpreadRun {
  readonly params: Readonly<SpreadParams>
  readonly cells: number
  readonly geometry: Geometry
  /** The integration step really used, s (never longer than asked). */
  readonly step: number
  /** Time each cell went into runaway, s; null when it did not within the horizon. The first cell: 0. */
  readonly triggerTimes: readonly (number | null)[]
  /** Temperature of each cell at t seconds, degC (t is held inside 0..horizon). */
  temperatureAt(t: number): number[]
  /** Cells that have gone into runaway by t seconds. */
  countAt(t: number): number
  /** Cells in runaway against time as a step curve [seconds, count], from 0 to the horizon. */
  countCurve(): [number, number][]
  /** Where the heat is at t seconds: released = stored + lost. */
  energyAt(t: number): SpreadEnergy
}

function check(p: SpreadParams): void {
  const fail = (m: string): never => { throw new Error(`simulateSpread: ${m}`) }
  const positive = (name: keyof SpreadParams) => { if (!(typeof p[name] === 'number' && Number.isFinite(p[name] as number) && (p[name] as number) > 0)) fail(`${name} must be a number above 0, got ${String(p[name])}`) }
  const atLeastZero = (name: keyof SpreadParams) => { if (!(typeof p[name] === 'number' && Number.isFinite(p[name] as number) && (p[name] as number) >= 0)) fail(`${name} must be a number of 0 or more, got ${String(p[name])}`) }
  for (const k of ['capacity', 'releaseTime', 'horizon', 'dt'] as const) positive(k)
  for (const k of ['neighbourConductance', 'coolantConductance', 'releaseEnergy'] as const) atLeastZero(k)
  for (const k of ['ventedFraction', 'barrier'] as const) if (!(p[k] >= 0 && p[k] <= 1)) fail(`${k} must be between 0 and 1, got ${String(p[k])}`)
  for (const k of ['coolantTemperature', 'triggerTemperature'] as const) if (!Number.isFinite(p[k])) fail(`${k} must be a number, got ${String(p[k])}`)
  if (!(p.triggerTemperature > p.coolantTemperature)) fail(`triggerTemperature (${p.triggerTemperature}) must be above coolantTemperature (${p.coolantTemperature})`)
  if (!Number.isInteger(p.first) || p.first < 0 || p.first >= p.rows * p.cols) fail(`first must be a cell index from 0 to ${p.rows * p.cols - 1}, got ${String(p.first)}`)
  if (p.layout !== 'hex' && p.layout !== 'square') fail(`layout must be 'hex' or 'square', got ${String(p.layout)}`)
}

const cache = new Map<string, SpreadRun>()
const CACHE_SIZE = 48

/** Merge changes into the sample pack: `spreadParams({ barrier: 0.9 })`. */
export function spreadParams(changes: Partial<SpreadParams> = {}): SpreadParams {
  return { ...SAMPLE_PACK, ...changes }
}

/**
 * Run the pack. The same inputs give the same run object (remembered, the 48 most recent), and a run never integrates again after this call.
 * Throws an error that names the input when something is not a sensible number.
 */
export function simulateSpread(changes: Partial<SpreadParams> = {}): SpreadRun {
  const p = spreadParams(changes)
  check(p)
  const key = JSON.stringify(p)
  const hit = cache.get(key)
  if (hit) {
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  const run = integrate(p)
  cache.set(key, run)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
  return run
}

function integrate(p: SpreadParams): SpreadRun {
  const geometry = packGeometry(p.rows, p.cols, p.layout)
  const n = p.rows * p.cols
  const nb: number[][] = Array.from({ length: n }, () => [])
  for (const [i, j] of geometry.pairs) { nb[i]!.push(j); nb[j]!.push(i) }
  const Gn = p.neighbourConductance * (1 - p.barrier)
  const Gc = p.coolantConductance
  const C = p.capacity
  const Tc = p.coolantTemperature

  // Stability: explicit RK4 needs dt below about 1.39 C / (2 sum G); keep to half of C / sum G, with the worst cell deciding.
  const worst = Math.max(...nb.map((l) => Gc + l.length * Gn))
  const safe = worst > 0 ? (0.5 * C) / worst : Infinity
  const sub = Math.max(1, Math.ceil(SAMPLE_DT / Math.min(p.dt, safe) - 1e-9))
  const dt = SAMPLE_DT / sub
  const samples = Math.floor(p.horizon / SAMPLE_DT + 1e-9) + 1
  const horizon = (samples - 1) * SAMPLE_DT

  const net = p.releaseEnergy * (1 - p.ventedFraction) // J that reach the cells
  const power = net / p.releaseTime // W while releasing

  const T = new Float64Array(n).fill(Tc)
  T[p.first] = p.triggerTemperature
  const trigger: (number | null)[] = new Array(n).fill(null)
  trigger[p.first] = 0
  const history = new Float64Array(samples * n)
  const lostHistory = new Float64Array(samples)
  let lost = 0
  history.set(T, 0)

  const q = new Float64Array(n) // W, constant over one step
  const k1 = new Float64Array(n), k2 = new Float64Array(n), k3 = new Float64Array(n), k4 = new Float64Array(n)
  const tmp = new Float64Array(n)
  const rate = (y: Float64Array, out: Float64Array): number => {
    let toCoolant = 0
    for (let i = 0; i < n; i++) {
      let s = q[i]! + Gc * (Tc - y[i]!)
      for (const j of nb[i]!) s += Gn * (y[j]! - y[i]!)
      out[i] = s / C
      toCoolant += Gc * (y[i]! - Tc)
    }
    return toCoolant
  }
  const overlap = (a: number, b: number, from: number, to: number) => Math.max(0, Math.min(b, to) - Math.max(a, from))

  let t = 0
  for (let s = 1; s < samples; s++) {
    for (let m = 0; m < sub; m++) {
      const t1 = t + dt
      for (let i = 0; i < n; i++) {
        const tt = trigger[i] ?? null
        q[i] = tt === null ? 0 : (power * overlap(t, t1, tt, tt + p.releaseTime)) / dt
      }
      const before = Float64Array.from(T)
      const l1 = rate(T, k1)
      for (let i = 0; i < n; i++) tmp[i] = T[i]! + 0.5 * dt * k1[i]!
      const l2 = rate(tmp, k2)
      for (let i = 0; i < n; i++) tmp[i] = T[i]! + 0.5 * dt * k2[i]!
      const l3 = rate(tmp, k3)
      for (let i = 0; i < n; i++) tmp[i] = T[i]! + dt * k3[i]!
      const l4 = rate(tmp, k4)
      for (let i = 0; i < n; i++) T[i] = T[i]! + (dt / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!)
      lost += (dt / 6) * (l1 + 2 * l2 + 2 * l3 + l4)
      // who crossed the trigger temperature in this step: the time is found inside the step, and the part of the release before the end of the step is added at once
      for (let i = 0; i < n; i++) {
        if (trigger[i] !== null || T[i]! < p.triggerTemperature) continue
        const f = (p.triggerTemperature - before[i]!) / (T[i]! - before[i]!)
        const tt = t + Math.min(1, Math.max(0, f)) * dt
        trigger[i] = tt
        T[i] = T[i]! + (power * overlap(tt, t1, tt, tt + p.releaseTime)) / C
      }
      t = t1
    }
    history.set(T, s * n)
    lostHistory[s] = lost
  }

  const clamp = (x: number) => Math.min(horizon, Math.max(0, Number.isFinite(x) ? x : 0))
  const look = (x: number) => {
    const u = clamp(x) / SAMPLE_DT
    const k = Math.min(samples - 2, Math.floor(u))
    return samples < 2 ? { k: 0, f: 0 } : { k, f: u - k }
  }
  const temperatureAt = (x: number): number[] => {
    const { k, f } = look(x)
    const out = new Array<number>(n)
    for (let i = 0; i < n; i++) out[i] = history[k * n + i]! * (1 - f) + history[Math.min(samples - 1, k + 1) * n + i]! * f
    return out
  }
  const countAt = (x: number) => trigger.reduce((c: number, tt) => c + (tt !== null && tt <= clamp(x) + 1e-9 ? 1 : 0), 0)
  const releasedAt = (x: number) => trigger.reduce((e: number, tt) => e + (tt === null ? 0 : net * Math.min(1, Math.max(0, (clamp(x) - tt) / p.releaseTime))), 0)
  const energyAt = (x: number): SpreadEnergy => {
    const { k, f } = look(x)
    let stored = 0
    const t0 = temperatureAt(x)
    for (let i = 0; i < n; i++) stored += C * (t0[i]! - (i === p.first ? p.triggerTemperature : Tc))
    return { released: releasedAt(x), stored, lost: lostHistory[k]! * (1 - f) + lostHistory[Math.min(samples - 1, k + 1)]! * f }
  }
  const countCurve = (): [number, number][] => {
    const times = trigger.filter((x): x is number => x !== null && x <= horizon).sort((a, b) => a - b)
    const out: [number, number][] = [[0, 0]]
    times.forEach((tt, i) => { out.push([tt, i], [tt, i + 1]) })
    out.push([horizon, times.length])
    return out
  }
  return { params: p, cells: n, geometry, step: dt, triggerTimes: trigger, temperatureAt, countAt, countCurve, energyAt }
}
