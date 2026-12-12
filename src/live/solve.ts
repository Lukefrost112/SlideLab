// Fixed-step Runge-Kutta 4 for things that develop in time. Pure: the same arguments always give the same numbers.

export interface SolveOptions<Y> {
  /** State at time 0. */
  y0: Y
  /** End time, in the same unit as `dt`. */
  t: number
  /** Step. The last step is shortened to land exactly on `t`. */
  dt: number
}
/** Samples at t = 0, dt, 2 dt, ... and at the end. `y[k]` is the state at `t[k]`. Do not change it: results are shared through the memo. */
export interface Solution<Y> { t: number[]; y: Y[] }

type Scalar = (t: number, y: number) => number
type Vector = (t: number, y: number[]) => number[]

const MEMO_PER_FUNCTION = 24
const memo = new WeakMap<object, Map<string, Solution<unknown>>>()

function check(o: SolveOptions<unknown>): void {
  if (!(o.dt > 0) || !Number.isFinite(o.dt)) throw new Error(`solve: dt must be a positive number, got ${o.dt}`)
  if (!(o.t >= 0) || !Number.isFinite(o.t)) throw new Error(`solve: t must be zero or more, got ${o.t}`)
  if (o.t / o.dt > 5e6) throw new Error(`solve: ${Math.ceil(o.t / o.dt)} steps is too many; use a larger dt`)
}

function stepVector(f: Vector, t: number, y: number[], h: number): number[] {
  const n = y.length
  const add = (a: number[], k: number[], s: number) => a.map((v, i) => v + s * k[i]!)
  const k1 = f(t, y)
  const k2 = f(t + h / 2, add(y, k1, h / 2))
  const k3 = f(t + h / 2, add(y, k2, h / 2))
  const k4 = f(t + h, add(y, k3, h))
  const out = new Array<number>(n)
  for (let i = 0; i < n; i++) out[i] = y[i]! + (h / 6) * (k1[i]! + 2 * k2[i]! + 2 * k3[i]! + k4[i]!)
  return out
}

function run<Y>(f: Vector, y0: number[], o: SolveOptions<Y>): { t: number[]; y: number[][] } {
  check(o)
  const n = Math.max(1, Math.ceil(o.t / o.dt - 1e-9))
  const t = [0]
  const y = [y0]
  if (o.t === 0) return { t, y }
  for (let k = 0; k < n; k++) {
    const t0 = k * o.dt
    const h = k === n - 1 ? o.t - t0 : o.dt
    y.push(stepVector(f, t0, y[k]!, h))
    t.push(k === n - 1 ? o.t : t0 + h)
  }
  return { t, y }
}

/**
 * Solve dy/dt = f(t, y) with fixed-step RK4 (error shrinks with dt^4).
 * `y0` a number: `f` takes and returns numbers and `y` is a list of numbers; `y0` a list: the same with lists.
 * Results are remembered by the identity of `f` and the options (24 per function), so a derivative defined once
 * and called with the same values again costs nothing. A closure made on every call is a new function each time and is simply not remembered.
 */
export function solve(f: Scalar, o: SolveOptions<number>): Solution<number>
export function solve(f: Vector, o: SolveOptions<number[]>): Solution<number[]>
export function solve(f: Scalar | Vector, o: SolveOptions<number | number[]>): Solution<number> | Solution<number[]> {
  const key = `${JSON.stringify(o.y0)}|${o.t}|${o.dt}`
  let table = memo.get(f)
  const hit = table?.get(key)
  if (hit) return hit as Solution<number> | Solution<number[]>
  const scalar = typeof o.y0 === 'number'
  const g: Vector = scalar ? (t, y) => [(f as Scalar)(t, y[0]!)] : (f as Vector)
  const r = run(g, scalar ? [o.y0 as number] : (o.y0 as number[]), o)
  const sol = scalar ? { t: r.t, y: r.y.map((v) => v[0]!) } : r
  if (!table) memo.set(f, (table = new Map()))
  if (table.size >= MEMO_PER_FUNCTION) table.delete(table.keys().next().value!) // oldest first: a drag feeds it new values all the time
  table.set(key, sol)
  return sol
}
