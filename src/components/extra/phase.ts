// PhasePlot maths: processes between two states on a plane (x, y), the curve each one draws and the area under it, exactly.
// With x = volume and y = pressure, the area under a process is the work the gas does (+ when it expands). Pure, no React.

export type ProcessKind = 'line' | 'isobaric' | 'isochoric' | 'isothermal' | 'adiabatic'
export type Pt = readonly [x: number, y: number]
export const KINDS: readonly ProcessKind[] = ['line', 'isobaric', 'isochoric', 'isothermal', 'adiabatic']

/** Relative tolerance for "same value" when the numbers are typed by hand (a 0.5 % slip passes, a different process does not). */
export const TOL = 0.005

const near = (a: number, b: number, tol = TOL) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), Number.MIN_VALUE)

/**
 * Throws, naming the states and the numbers, unless the end states can really be joined by this kind of process.
 * isobaric: same y. isochoric: same x. isothermal: x*y equal (ideal gas, T constant). adiabatic: x^gamma * y equal, with gamma above 1.
 */
export function checkProcess(kind: ProcessKind, a: Pt, b: Pt, names: [string, string], gamma?: number): void {
  const [na, nb] = names
  const where = `process ${na} to ${nb} (${kind})`
  for (const v of [...a, ...b]) if (!Number.isFinite(v)) throw new Error(`<PhasePlot> ${where}: every coordinate must be a finite number`)
  if (kind === 'isobaric' && !near(a[1], b[1])) throw new Error(`<PhasePlot> ${where} keeps y fixed, but ${na} has y = ${a[1]} and ${nb} has y = ${b[1]}`)
  if (kind === 'isochoric' && !near(a[0], b[0])) throw new Error(`<PhasePlot> ${where} keeps x fixed, but ${na} has x = ${a[0]} and ${nb} has x = ${b[0]}`)
  if (kind === 'isothermal' || kind === 'adiabatic') {
    if (!(a[0] > 0 && a[1] > 0 && b[0] > 0 && b[1] > 0)) throw new Error(`<PhasePlot> ${where} needs x and y above 0 at both states (it follows a power law, which has no meaning at 0 or below)`)
  }
  if (kind === 'isothermal' && !near(a[0] * a[1], b[0] * b[1])) {
    throw new Error(`<PhasePlot> ${where} needs x * y equal at both states, but ${na} gives ${a[0] * a[1]} and ${nb} gives ${b[0] * b[1]}. Change a state, or use "line" if the path is not an isotherm.`)
  }
  if (kind === 'adiabatic') {
    if (gamma === undefined || !(gamma > 1) || !Number.isFinite(gamma)) throw new Error(`<PhasePlot> ${where} needs gamma above 1 (for example 1.4), got ${String(gamma)}`)
    const ca = a[1] * a[0] ** gamma, cb = b[1] * b[0] ** gamma
    if (!near(ca, cb)) throw new Error(`<PhasePlot> ${where} needs y * x^${gamma} equal at both states, but ${na} gives ${Number(ca.toPrecision(5))} and ${nb} gives ${Number(cb.toPrecision(5))}. Change a state, or use "line".`)
  }
  if (a[0] === b[0] && a[1] === b[1]) throw new Error(`<PhasePlot> ${where} starts and ends at the same point; there is no process between them`)
}

/** Points of the curve from a to b (both included). Straight kinds need two points; curved ones `n + 1`. */
export function processPoints(kind: ProcessKind, a: Pt, b: Pt, gamma = 1.4, n = 64): Pt[] {
  if (kind === 'line' || kind === 'isobaric' || kind === 'isochoric') return [a, b]
  const c = kind === 'isothermal' ? a[0] * a[1] : a[1] * a[0] ** gamma
  const k = kind === 'isothermal' ? 1 : gamma
  const pts: Pt[] = []
  for (let i = 0; i <= n; i++) {
    const x = i === n ? b[0] : a[0] + ((b[0] - a[0]) * i) / n
    pts.push([x, i === 0 ? a[1] : i === n ? b[1] : c / x ** k])
  }
  return pts
}

/** Signed area under the process, the integral of y dx from a to b. Exact for every kind. */
export function processArea(kind: ProcessKind, a: Pt, b: Pt, gamma = 1.4): number {
  const [x1, y1] = a, [x2, y2] = b
  switch (kind) {
    case 'isochoric': return 0
    case 'isobaric': return y1 * (x2 - x1)
    case 'line': return ((y1 + y2) / 2) * (x2 - x1)
    case 'isothermal': return x1 * y1 * Math.log(x2 / x1)
    case 'adiabatic': return (y2 * x2 - y1 * x1) / (1 - gamma)
  }
}

/** Area enclosed by a closed polygon, positive when it is walked clockwise on a plot (y up): this is the net work of the cycle. */
export function enclosedArea(poly: readonly Pt[]): number {
  let s = 0
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i]!, [x2, y2] = poly[(i + 1) % poly.length]!
    s += x1 * y2 - x2 * y1
  }
  return -s / 2
}

export interface ProcessInput { from: string; to: string; kind: ProcessKind; gamma?: number }
export interface Resolved { from: string; to: string; kind: ProcessKind; gamma: number; a: Pt; b: Pt; points: Pt[]; area: number; index: number }

/**
 * Checks and resolves the whole path: states exist and are unique, each process starts where the one before ended, every process is
 * possible between its two states. Returns the curves and areas, and whether the path closes on its first state.
 */
export function resolvePath(states: Record<string, Pt>, processes: readonly ProcessInput[], defaultGamma = 1.4): { steps: Resolved[]; closed: boolean; net: number } {
  const names = Object.keys(states)
  if (names.length < 2) throw new Error(`<PhasePlot> needs at least 2 states, got ${names.length}`)
  if (processes.length < 1) throw new Error('<PhasePlot> needs at least one process')
  const steps: Resolved[] = processes.map((p, index) => {
    if (!(KINDS as readonly string[]).includes(p.kind)) throw new Error(`<PhasePlot> process ${p.from} to ${p.to}: kind "${String(p.kind)}" is not one of ${KINDS.join(', ')}`)
    for (const s of [p.from, p.to]) if (!(s in states)) throw new Error(`<PhasePlot> process ${p.from} to ${p.to} names a state "${s}" that does not exist; the states are ${names.join(', ')}`)
    const a = states[p.from]!, b = states[p.to]!
    const gamma = p.gamma ?? defaultGamma
    checkProcess(p.kind, a, b, [p.from, p.to], gamma)
    return { from: p.from, to: p.to, kind: p.kind, gamma, a, b, points: processPoints(p.kind, a, b, gamma), area: processArea(p.kind, a, b, gamma), index }
  })
  steps.forEach((s, i) => {
    if (i > 0 && s.from !== steps[i - 1]!.to) throw new Error(`<PhasePlot> process ${i + 1} starts at ${s.from}, but the one before ended at ${steps[i - 1]!.to}; list the processes in the order the path runs`)
  })
  const closed = steps[steps.length - 1]!.to === steps[0]!.from
  return { steps, closed, net: steps.reduce((a, s) => a + s.area, 0) }
}
