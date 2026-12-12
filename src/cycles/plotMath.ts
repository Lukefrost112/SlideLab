import type { Fluid, State } from './fluids.ts'
import type { Refrigeration } from './refrigeration.ts'

// The numbers behind a PropertyPlot: which quantity goes on which axis, the dome, and the four processes of a cycle as lists of states.
// Pure: no React, so the tests can check that the dome comes from the data and that compression is at constant entropy.

export type PlotKind = 'ph' | 'ts' | 'pv'
export const PLOT_KINDS: readonly PlotKind[] = ['ph', 'ts', 'pv']

export interface AxisInfo { label: string; unit: string; log: boolean }
export const AXES: Record<PlotKind, { x: AxisInfo; y: AxisInfo }> = {
  ph: { x: { label: 'Enthalpy', unit: 'kJ/kg', log: false }, y: { label: 'Pressure', unit: 'bar', log: true } },
  ts: { x: { label: 'Entropy', unit: 'kJ/(kg K)', log: false }, y: { label: 'Temperature', unit: '°C', log: false } },
  pv: { x: { label: 'Specific volume', unit: 'm³/kg', log: true }, y: { label: 'Pressure', unit: 'bar', log: true } },
}

/** A state as a point of the plot, in the units of the axes. */
export function toXY(kind: PlotKind, s: Pick<State, 'p' | 'T' | 'h' | 's' | 'v'>): [number, number] {
  if (kind === 'ph') return [s.h / 1000, s.p / 1e5]
  if (kind === 'ts') return [s.s / 1000, s.T - 273.15]
  return [s.v, s.p / 1e5]
}

/** The dome: saturated liquid up the left, saturated vapour down the right, meeting at the critical point. In plot units. */
export function dome(f: Fluid, kind: PlotKind): { liquid: [number, number][]; vapour: [number, number][]; critical: [number, number] } {
  const sat = f.dome()
  const pt = (T: number, p: number, h: number, s: number, v: number) => toXY(kind, { T, p, h, s, v })
  const liquid = sat.map((d) => pt(d.T, d.p, d.hf, d.sf, d.vf))
  const vapour = sat.map((d) => pt(d.T, d.p, d.hg, d.sg, d.vg))
  const critical = pt(f.crit.T, f.crit.p, f.crit.h, f.crit.s, f.crit.v)
  liquid.push(critical)
  vapour.push(critical)
  return { liquid, vapour, critical }
}

export type ProcessName = 'compression' | 'condensation' | 'expansion' | 'evaporation'
export interface Process { name: ProcessName; from: 1 | 2 | 3 | 4; to: 1 | 2 | 3 | 4; states: State[] }
export const PROCESS_NAMES: readonly ProcessName[] = ['compression', 'condensation', 'expansion', 'evaporation']

/** The four processes of the cycle, each as states in order. Compression follows the isentropic curve scaled by the efficiency (the real, hotter path). */
export function cycleProcesses(c: Refrigeration, n = 28): Process[] {
  const f = c.fluid
  const [s1, s2, s3, s4] = c.states
  const eta = c.input.efficiency
  const compression: State[] = []
  for (let i = 0; i <= n; i++) {
    const p = i === n ? c.pCond : c.pEvap * Math.pow(c.pCond / c.pEvap, i / n)
    const hs = f.ps(p, s1.s).h
    compression.push(i === 0 ? s1 : i === n ? s2 : f.ph(p, s1.h + (hs - s1.h) / eta))
  }
  // along a line of constant pressure: add the states where the fluid meets the dome, so a T-s plot shows the corners
  const isobar = (p: number, hFrom: number, hTo: number): State[] => {
    const e = f.edge(p)
    const hs = [hFrom, ...[e.hg, e.hf].filter((h) => (h - hFrom) * (h - hTo) < 0).sort((a, b) => (hTo > hFrom ? a - b : b - a)), hTo]
    const out: State[] = []
    hs.forEach((h, k) => {
      if (k === 0) { out.push(f.ph(p, h)); return }
      const h0 = hs[k - 1]!
      const m = Math.max(2, Math.round((n * Math.abs(h - h0)) / Math.abs(hTo - hFrom)))
      for (let i = 1; i <= m; i++) out.push(f.ph(p, h0 + ((h - h0) * i) / m))
    })
    return out
  }
  const condensation = isobar(c.pCond, s2.h, s3.h)
  const evaporation = isobar(c.pEvap, s4.h, s1.h)
  const expansion: State[] = []
  for (let i = 0; i <= n; i++) {
    const p = c.pCond * Math.pow(c.pEvap / c.pCond, i / n)
    expansion.push(i === 0 ? s3 : f.ph(p, s3.h))
  }
  expansion[n] = s4
  return [
    { name: 'compression', from: 1, to: 2, states: compression },
    { name: 'condensation', from: 2, to: 3, states: condensation },
    { name: 'expansion', from: 3, to: 4, states: expansion },
    { name: 'evaporation', from: 4, to: 1, states: evaporation },
  ]
}

/** The ideal (isentropic) compression curve from state 1 to the condensing pressure. */
export function idealCompression(c: Refrigeration, n = 28): State[] {
  const f = c.fluid
  const s1 = c.states[0]
  const out: State[] = [s1]
  for (let i = 1; i <= n; i++) out.push(f.ps(c.pEvap * Math.pow(c.pCond / c.pEvap, i / n), s1.s))
  return out
}

/** Ticks 1, 2, 5, 10, 20, 50 ... inside a log axis. */
export function logTicks125(lo: number, hi: number): number[] {
  const out: number[] = []
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)); e++) for (const m of [1, 2, 5]) {
    const v = m * Math.pow(10, e)
    if (v >= lo * 0.9999 && v <= hi * 1.0001) out.push(Number(v.toPrecision(6)))
  }
  return out
}

const niceDown = (v: number, step: number) => Math.floor(v / step) * step
const niceUp = (v: number, step: number) => Math.ceil(v / step) * step
const log125 = (v: number, up: boolean): number => {
  const e = Math.floor(Math.log10(v))
  const ms = [1, 2, 5, 10]
  for (const m of up ? ms : [...ms].reverse()) {
    const x = m * Math.pow(10, e)
    if (up ? x >= v : x <= v) return x
  }
  return v
}

/** A window that holds the cycle with room round it. Rounded, so it does not wobble. */
export function defaultDomain(c: Refrigeration, kind: PlotKind): { x: [number, number]; y: [number, number] } {
  const st = c.states
  const xy = st.map((s) => toXY(kind, s))
  const xs = xy.map((p) => p[0]), ys = xy.map((p) => p[1])
  const lo = (a: number[]) => Math.min(...a), hi = (a: number[]) => Math.max(...a)
  if (kind === 'ph') {
    const span = hi(xs) - lo(xs)
    return { x: [niceDown(lo(xs) - 0.3 * span, 25), niceUp(hi(xs) + 0.25 * span, 25)], y: [log125(lo(ys) / 1.9, false), log125(hi(ys) * 1.9, true)] }
  }
  if (kind === 'ts') {
    const sp = hi(xs) - lo(xs)
    return { x: [niceDown(lo(xs) - 0.35 * sp, 0.1), niceUp(hi(xs) + 0.3 * sp, 0.1)], y: [niceDown(lo(ys) - 25, 10), niceUp(hi(ys) + 25, 10)] }
  }
  return { x: [log125(lo(xs) / 1.6, false), log125(hi(xs) * 1.8, true)], y: [log125(lo(ys) / 1.9, false), log125(hi(ys) * 1.9, true)] }
}
