import { WATER } from './tables/water.ts'
import { R134A } from './tables/r134a.ts'
import { R1234YF } from './tables/r1234yf.ts'
import { R290 } from './tables/r290.ts'
import { R744 } from './tables/r744.ts'
import type { FluidTable } from './tables/types.ts'

// Property functions for a few fluids, interpolated from tables made with CoolProp (lab/data/make-tables.py).
// SI units everywhere in this file: Pa, K, J/kg, J/(kg K), m3/kg. Cubic (4 point) interpolation in ln(p) and in the
// distance from the saturation line, so the dome edge is exact. Leaves out: transport properties, the critical region
// (pressures above 97 % of critical), liquids colder than the table's lowest temperature.

export const FLUID_IDS = ['water', 'r134a', 'r1234yf', 'r290', 'r744'] as const
export type FluidId = (typeof FLUID_IDS)[number]
export type Phase = 'liquid' | 'mix' | 'vapour'

const TABLES: Record<FluidId, FluidTable> = { water: WATER, r134a: R134A, r1234yf: R1234YF, r290: R290, r744: R744 }
const ALIASES: Record<string, FluidId> = { water: 'water', h2o: 'water', r718: 'water', r134a: 'r134a', r1234yf: 'r1234yf', 'hfo-1234yf': 'r1234yf', r290: 'r290', propane: 'r290', r744: 'r744', co2: 'r744' }

export interface State {
  /** pressure Pa */
  p: number
  /** temperature K */
  T: number
  /** specific enthalpy J/kg */
  h: number
  /** specific entropy J/(kg K) */
  s: number
  /** specific volume m3/kg */
  v: number
  /** vapour fraction 0..1 inside the dome, 0 for liquid, 1 for vapour */
  x: number
  phase: Phase
}

export interface Saturation { T: number; p: number; hf: number; hg: number; sf: number; sg: number; vf: number; vg: number }

export class OutOfRange extends Error {}

// ---- interpolation ----

/** Cubic Lagrange through the 4 nodes around x on a sorted grid (nodes may be unevenly spaced). Outside the grid it throws. */
function weights(xs: readonly number[], x: number, what: string): { i0: number; w: [number, number, number, number] } {
  const n = xs.length
  const lo = xs[0]!, hi = xs[n - 1]!
  const tol = 1e-9 * Math.max(1, Math.abs(hi - lo))
  if (!(x >= lo - tol && x <= hi + tol)) throw new OutOfRange(`${what} = ${x} is outside the table (${lo} to ${hi})`)
  let a = 0, b = n - 1
  while (b - a > 1) { const m = (a + b) >> 1; if (xs[m]! <= x) a = m; else b = m }
  const i0 = Math.min(Math.max(a - 1, 0), n - 4)
  const w: [number, number, number, number] = [0, 0, 0, 0]
  for (let j = 0; j < 4; j++) {
    let l = 1
    for (let k = 0; k < 4; k++) if (k !== j) l *= (x - xs[i0 + k]!) / (xs[i0 + j]! - xs[i0 + k]!)
    w[j] = l
  }
  return { i0, w }
}

function interp1(xs: readonly number[], ys: readonly number[], x: number, what: string): number {
  const { i0, w } = weights(xs, x, what)
  return w[0] * ys[i0]! + w[1] * ys[i0 + 1]! + w[2] * ys[i0 + 2]! + w[3] * ys[i0 + 3]!
}

function interp2(rows: readonly number[], cols: readonly number[], z: readonly (readonly number[])[], r: number, c: number, whatR: string, whatC: string): number {
  const wr = weights(rows, r, whatR)
  const wc = weights(cols, c, whatC)
  let sum = 0
  for (let i = 0; i < 4; i++) {
    const row = z[wr.i0 + i]!
    let rs = 0
    for (let j = 0; j < 4; j++) rs += wc.w[j]! * row[wc.i0 + j]!
    sum += wr.w[i]! * rs
  }
  return sum
}

/** The table's own end nodes are reachable by rounding error of ln p: pull such values in. Anything really outside still throws. */
function clampLn(g: readonly number[], x: number): number {
  return x > g[g.length - 1]! && x < g[g.length - 1]! + 1e-6 ? g[g.length - 1]! : x < g[0]! && x > g[0]! - 1e-6 ? g[0]! : x
}

function bisect(f: (x: number) => number, lo: number, hi: number, target: number): number {
  let a = lo, b = hi
  const fa = f(a) - target
  const rising = f(b) - target > fa
  for (let i = 0; i < 60; i++) {
    const m = 0.5 * (a + b)
    const above = f(m) - target > 0
    if (above === rising) b = m; else a = m
  }
  return 0.5 * (a + b)
}

// ---- the fluid ----

export class Fluid {
  readonly id: FluidId
  readonly name: string
  /** critical temperature K, pressure Pa */
  readonly Tc: number
  readonly pc: number
  /** molar mass kg/mol */
  readonly M: number
  /** lowest temperature K and pressure Pa the tables cover; highest pressure of the single-phase tables */
  readonly Tmin: number
  readonly pMin: number
  readonly pMax: number
  /** the critical point, SI */
  readonly crit: { T: number; p: number; h: number; s: number; v: number }
  private t: FluidTable
  private edgeCache = new Map<number, Edge>()

  constructor(id: FluidId) {
    const t = TABLES[id]
    this.id = id; this.t = t
    this.name = t.name
    this.Tc = t.tc; this.pc = t.pc * 1000; this.M = t.M / 1000
    this.Tmin = t.tlo; this.pMin = t.plo * 1000; this.pMax = t.ptop * 1000
    this.crit = { T: t.crit.T, p: t.crit.p * 1000, h: t.crit.h * 1000, s: t.crit.s * 1000, v: t.crit.v }
  }

  /** Highest condensing (saturation) temperature the tables reach, K. */
  get TmaxSat(): number { return this.satP(this.pMax) }

  /** Saturation line at temperature T (K). */
  satT(T: number): Saturation {
    const s = this.t.sat
    const last = s.T[s.T.length - 1]!
    if (T > last && T < last + 1e-6) T = last // the grid's end is rounded
    if (T > last) throw new OutOfRange(`${this.name}: ${(T - 273.15).toFixed(1)} degC is above the critical temperature (${(this.Tc - 273.15).toFixed(1)} degC)`)
    const f = (a: readonly number[]) => interp1(s.T, a, T, 'temperature')
    const lp = interp1(s.T, s.p.map(Math.log), T, 'temperature')
    return { T, p: Math.exp(lp) * 1000, hf: f(s.hf) * 1000, hg: f(s.hg) * 1000, sf: f(s.sf) * 1000, sg: f(s.sg) * 1000, vf: f(s.vf), vg: f(s.vg) }
  }

  /** The whole saturation line on the table's own temperature grid (dense near the critical point), from the lowest temperature up to just under critical. */
  dome(): Saturation[] {
    return this.t.sat.T.map((T) => this.satT(T))
  }

  /** Saturation temperature (K) at pressure p (Pa). */
  satP(p: number): number {
    const lp = Math.log(p)
    if (p > this.pMax * 1.0000001) throw new OutOfRange(`${this.name}: ${(p / 1e5).toFixed(1)} bar is above the highest pressure supported (${(this.pMax / 1e5).toFixed(1)} bar, 97 % of critical)`)
    if (p < this.pMin * 0.9999999) throw new OutOfRange(`${this.name}: ${(p / 1e5).toFixed(3)} bar is below the lowest pressure supported (${(this.pMin / 1e5).toFixed(3)} bar)`)
    return interp1(this.t.lnp, this.t.tsat, clampLn(this.t.lnp, lp), 'ln p')
  }

  /** Saturated liquid and vapour at pressure p, from the single-phase tables' own edge, so it matches `at()` exactly. */
  edge(p: number): Edge {
    const hit = this.edgeCache.get(p)
    if (hit) return hit
    const t = this.t
    const lp = clampLn(t.lnp, Math.log(p))
    this.satP(p) // range check with a good message
    const col = (z: number[][], c: number) => z.map((r) => r[c]!)
    const e: Edge = {
      Ts: interp1(t.lnp, t.tsat, lp, 'ln p'),
      hg: interp1(t.lnp, col(t.vap.h, 0), lp, 'ln p') * 1000, sg: interp1(t.lnp, col(t.vap.s, 0), lp, 'ln p') * 1000, vg: interp1(t.lnp, col(t.vap.v, 0), lp, 'ln p'),
      hf: interp1(t.lnp, col(t.liq.h, t.dtl.length - 1), lp, 'ln p') * 1000, sf: interp1(t.lnp, col(t.liq.s, t.dtl.length - 1), lp, 'ln p') * 1000, vf: interp1(t.lnp, col(t.liq.v, t.dtl.length - 1), lp, 'ln p'),
    }
    if (this.edgeCache.size > 200) this.edgeCache.clear()
    this.edgeCache.set(p, e)
    return e
  }

  private single(kind: 'vap' | 'liq', p: number, dT: number): { h: number; s: number; v: number } {
    const t = this.t
    const lp = clampLn(t.lnp, Math.log(p))
    const g = kind === 'vap' ? t.dtv : t.dtl
    const z = t[kind]
    const f = (m: number[][]) => interp2(t.lnp, g, m, lp, dT, 'ln p', kind === 'vap' ? 'superheat' : 'subcooling')
    return { h: f(z.h) * 1000, s: f(z.s) * 1000, v: f(z.v) }
  }

  /** The state at pressure p (Pa) and temperature T (K). At exactly the saturation temperature this is saturated vapour; use `Tx` for a mixture. */
  pT(p: number, T: number): State {
    const e = this.edge(p)
    const dT = T - e.Ts
    if (T < this.Tmin - 1e-9) throw new OutOfRange(`${this.name}: ${(T - 273.15).toFixed(1)} degC is colder than the tables go (${(this.Tmin - 273.15).toFixed(1)} degC)`)
    if (dT >= 0) {
      if (dT > this.t.dtv[this.t.dtv.length - 1]!) this.outOfRangeSuper(dT)
      const r = this.single('vap', p, dT)
      return { p, T, ...r, x: 1, phase: 'vapour' }
    }
    const sub = -dT
    if (sub > -this.t.dtl[0]!) throw new OutOfRange(`${this.name}: ${sub.toFixed(0)} K of subcooling is more than the tables cover (${(-this.t.dtl[0]!).toFixed(0)} K)`)
    return { p, T, ...this.single('liq', p, dT), x: 0, phase: 'liquid' }
  }

  private outOfRangeSuper(dT: number): never {
    throw new OutOfRange(`${this.name}: ${dT.toFixed(0)} K of superheat is more than the tables cover (${this.t.dtv[this.t.dtv.length - 1]!.toFixed(0)} K). The discharge is too hot for this table: lower the pressure ratio.`)
  }

  /** Inside the dome: temperature T (K) and vapour fraction x. */
  Tx(T: number, x: number): State {
    const s = this.satT(T)
    const v = s.vf + x * (s.vg - s.vf)
    return { p: s.p, T, h: s.hf + x * (s.hg - s.hf), s: s.sf + x * (s.sg - s.sf), v, x, phase: x <= 0 ? 'liquid' : x >= 1 ? 'vapour' : 'mix' }
  }

  /** Pressure and quality: a point in the dome. */
  px(p: number, x: number): State {
    const e = this.edge(p)
    return { p, T: e.Ts, h: e.hf + x * (e.hg - e.hf), s: e.sf + x * (e.sg - e.sf), v: e.vf + x * (e.vg - e.vf), x, phase: x <= 0 ? 'liquid' : x >= 1 ? 'vapour' : 'mix' }
  }

  /** Solve for the state at pressure p with a given enthalpy (J/kg). */
  ph(p: number, h: number): State {
    return this.byProp(p, h, 'h')
  }

  /** Solve for the state at pressure p with a given entropy (J/(kg K)): the end of an isentropic move. */
  ps(p: number, s: number): State {
    return this.byProp(p, s, 's')
  }

  private byProp(p: number, value: number, k: 'h' | 's'): State {
    const e = this.edge(p)
    const hf = k === 'h' ? e.hf : e.sf, hg = k === 'h' ? e.hg : e.sg
    if (value > hf && value < hg) return this.px(p, (value - hf) / (hg - hf))
    const t = this.t
    if (value >= hg) {
      const top = t.dtv[t.dtv.length - 1]!
      const f = (d: number) => this.single('vap', p, d)[k]
      if (value > f(top)) throw new OutOfRange(`${this.name}: that ${k === 'h' ? 'enthalpy' : 'entropy'} at ${(p / 1e5).toFixed(2)} bar is hotter than the tables cover (${top.toFixed(0)} K of superheat). The discharge is too hot for this table: lower the pressure ratio.`)
      const dT = value === hg ? 0 : bisect(f, 0, top, value)
      const r = this.single('vap', p, dT)
      return { p, T: e.Ts + dT, ...r, x: 1, phase: 'vapour' }
    }
    const bottom = t.dtl[0]!
    const f = (d: number) => this.single('liq', p, d)[k]
    if (value < f(bottom)) throw new OutOfRange(`${this.name}: that liquid is colder than the tables cover (${(-bottom).toFixed(0)} K of subcooling)`)
    const dT = bisect(f, bottom, 0, value)
    return { p, T: e.Ts + dT, ...this.single('liq', p, dT), x: 0, phase: 'liquid' }
  }
}

interface Edge { Ts: number; hf: number; hg: number; sf: number; sg: number; vf: number; vg: number }

const cache = new Map<FluidId, Fluid>()
/** A fluid by name: `water`, `R134a`, `R1234yf`, `R290` (propane), `R744` (CO2). Case does not matter. */
export function fluid(name: string | Fluid): Fluid {
  if (name instanceof Fluid) return name
  const id = ALIASES[String(name).toLowerCase().replace(/[\s-]/g, '')] ?? ALIASES[String(name).toLowerCase()]
  if (!id) throw new Error(`Unknown fluid "${name}". Choose one of: water, R134a, R1234yf, R290, R744`)
  let f = cache.get(id)
  if (!f) { f = new Fluid(id); cache.set(id, f) }
  return f
}

export const K = (c: number): number => c + 273.15
export const C = (k: number): number => k - 273.15
