import { useId } from 'react'
import { FitBox } from '../components/chart/FitBox.tsx'
import { linearTicks, makeScale } from '../components/chart/scales.ts'
import { pickByStep, useStepIds } from '../components/util.ts'
import { useStep } from '../core/steps.ts'
import { AXES, dome, toXY } from './plotMath.ts'
import { useMarker } from './Loop.tsx'
import { clamp01, pathSamples, useAmount } from './draw.tsx'
import type { Amount } from './draw.tsx'
import type { Fluid, State } from './fluids.ts'
import type { Rankine } from './rankine.ts'

// The temperature-entropy diagram of a Rankine cycle: the saturation dome drawn from the fluid's data, the cycle on it (pump, boiler, turbine,
// condenser), the ideal turbine as a dashed vertical line. The area inside the cycle is the net work per kilogram.

export interface RankinePlotProps {
  cycle: Rankine
  /** What is drawn: `dome` only, or `cycle` too (it draws itself once round when the step arrives). Per step. Default `cycle`. */
  show?: 'dome' | 'cycle' | Record<string, 'dome' | 'cycle'>
  /** The dashed ideal (isentropic) expansion beside the real one. */
  ideal?: boolean
  /** Names of the four processes. Default true. */
  labels?: boolean
  /** The dot that runs round the cycle (the same clock as a Loop's marker). Per step. */
  marker?: boolean | Record<string, boolean>
  /** Fixed axis ranges, kJ/(kg K) and degC. Default: the whole dome up to a rounded height above the hottest state. Fix it when a slider moves the cycle. */
  domain?: { x?: [number, number]; y?: [number, number] }
  width?: number
  height?: number
  title?: string
}

export function RankinePlot(props: RankinePlotProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

/** States along a line of constant pressure from enthalpy hFrom to hTo, with the places where it crosses the dome included. */
export function isobarStates(f: Fluid, p: number, hFrom: number, hTo: number, n = 24): State[] {
  const e = f.edge(p)
  const hs = [hFrom, ...[e.hf, e.hg].filter((h) => (h - hFrom) * (h - hTo) < 0).sort((a, b) => (hTo > hFrom ? a - b : b - a)), hTo]
  const out: State[] = [f.ph(p, hFrom)]
  for (let k = 1; k < hs.length; k++) {
    const h0 = hs[k - 1]!, h1 = hs[k]!
    const m = Math.max(2, Math.round((n * Math.abs(h1 - h0)) / Math.abs(hTo - hFrom)))
    for (let i = 1; i <= m; i++) out.push(f.ph(p, h0 + ((h1 - h0) * i) / m))
  }
  return out
}

/** The four processes as states: pump, boiler, turbine (real), condenser. */
export function rankineProcesses(c: Rankine, n = 28): State[][] {
  const f = c.fluid
  const [s1, s2, s3, s4] = c.states
  const eta = c.input.turbineEfficiency
  const turbine: State[] = [s3]
  for (let i = 1; i < n; i++) {
    const p = c.pBoiler * Math.pow(c.pCondenser / c.pBoiler, i / n)
    turbine.push(f.ph(p, s3.h - eta * (s3.h - f.ps(p, s3.s).h)))
  }
  turbine.push(s4)
  return [[s1, s2], isobarStates(f, c.pBoiler, s2.h, s3.h), turbine, isobarStates(f, c.pCondenser, s4.h, s1.h)]
}

function useFlag(v: boolean | Record<string, boolean> | undefined, fallback: boolean): number {
  const map: Amount = typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, b]) => [k, b ? 1 : 0])) : v === undefined ? (fallback ? 1 : 0) : v ? 1 : 0
  return useAmount(map, fallback ? 1 : 0)
}

const NAMES = ['Pump', 'Boiler', 'Turbine', 'Condenser'] as const

function Svg(props: RankinePlotProps & { width: number; height: number }) {
  const { cycle, width, height } = props
  const step = useStep()
  const ids = useStepIds()
  const showRaw = props.show ?? 'cycle'
  const show = typeof showRaw === 'object' ? pickByStep(showRaw, ids, step.index) : showRaw
  const drawn = useAmount({ [step.id]: show === 'cycle' ? 1 : 0 }, 0, 2.2)
  const markerOn = useFlag(props.marker, false)
  const marker = useMarker()
  const uid = 'rp' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const f = cycle.fluid
  const ax = AXES.ts
  const Tmax = Math.max(...cycle.states.map((s) => s.T)) - 273.15
  const dx = props.domain?.x ?? [0, 10], dy = props.domain?.y ?? [0, Math.ceil((Tmax + 60) / 100) * 100]
  const left = 130, top = 64, right = 44, bottom = 62 + 46
  const w = width - left - right, h = height - top - bottom
  const sx = makeScale('linear', dx, [left, left + w]), sy = makeScale('linear', dy, [top + h, top])
  const P = (xy: readonly [number, number]): [number, number] => [sx(xy[0]), sy(xy[1])]
  const path = (pts: readonly (readonly [number, number])[]) => pts.map((q, i) => `${i ? 'L' : 'M'}${P(q as [number, number]).map((v) => v.toFixed(1)).join(' ')}`).join('')
  const D = dome(f, 'ts')
  const domePath = path(D.liquid) + path([...D.vapour].reverse()).replace('M', 'L') + 'Z'
  const procs = rankineProcesses(cycle)
  const procXY = procs.map((p) => p.map((s) => toXY('ts', s)))
  const cyclePath = procXY.map((pts, i) => path(pts).replace(i ? /^M/ : /^$/, 'L')).join('')
  const ideal = Array.from({ length: 24 }, (_, i) => f.ps(cycle.pBoiler * Math.pow(cycle.pCondenser / cycle.pBoiler, i / 23), cycle.states[2].s)).map((s) => toXY('ts', s))
  const xTicks = linearTicks(dx[0], dx[1], 6), yTicks = linearTicks(dy[0], dy[1], 6)
  const fmt = (v: number) => String(Number(v.toFixed(v >= 10 ? 0 : 1)))
  const k = Math.min(3, Math.floor(marker * 4)), u = marker * 4 - k
  const mpos = pathSamples(procXY[k]!.map((q) => P(q)), 0).at(u)
  const labelAt = (i: number): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } => {
    const q = pathSamples(procXY[i]!.map((s) => P(s)), 0).at(0.5)
    if (i === 0) return { x: q.x + 40, y: q.y - 34, anchor: 'start' }
    if (i === 1) return { x: q.x - 28, y: q.y - 12, anchor: 'end' }
    if (i === 2) return { x: q.x + 34, y: q.y, anchor: 'start' }
    return { x: q.x, y: q.y + 38, anchor: 'middle' }
  }
  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `${f.name} temperature-entropy diagram with a Rankine cycle`}>
      <defs><clipPath id={`${uid}c`}><rect x={left} y={top - 10} width={w + 10} height={h + 10} /></clipPath></defs>
      {yTicks.map((t) => <line key={`gy${t}`} className="cy-grid" x1={left} x2={left + w} y1={sy(t)} y2={sy(t)} />)}
      {xTicks.map((t) => <line key={`gx${t}`} className="cy-grid" x1={sx(t)} x2={sx(t)} y1={top} y2={top + h} />)}
      <g clipPath={`url(#${uid}c)`}>
        <path d={domePath} className="cy-dome" />
        <path d={path(D.liquid)} className="cy-dome-edge" style={{ stroke: 'var(--cy-liquid)' }} />
        <path d={path(D.vapour)} className="cy-dome-edge" style={{ stroke: 'var(--cy-vapour)' }} />
        {props.ideal && <path d={path(ideal)} className="cy-ideal" />}
        {drawn > 0 && <path d={cyclePath + 'Z'} className="cy-cycle-fill" pathLength={1} style={{ opacity: clamp01(drawn - 0.6) * 0.5 }} />}
        {drawn > 0 && <path d={cyclePath + 'Z'} className="cy-cycle" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - drawn} />}
      </g>
      <line className="cy-axis" x1={left} x2={left + w} y1={top + h} y2={top + h} />
      <line className="cy-axis" x1={left} x2={left} y1={top} y2={top + h} />
      {yTicks.map((t) => <text key={`ty${t}`} className="cy-tick" x={left - 16} y={Math.min(sy(t), top + h - 24)} textAnchor="end" dominantBaseline="central">{fmt(t)}</text>)}
      {xTicks.map((t) => <text key={`tx${t}`} className="cy-tick" x={sx(t)} y={top + h + 40} textAnchor="middle">{fmt(t)}</text>)}
      <text className="cy-label" x={left} y={34}>{ax.y.label}<tspan className="cy-unit">{`  ${ax.y.unit}`}</tspan></text>
      <text className="cy-label" x={left + w} y={top + h + 96} textAnchor="end">{ax.x.label}<tspan className="cy-unit">{`  ${ax.x.unit}`}</tspan></text>
      {drawn > 0.98 && props.labels !== false && NAMES.map((name, i) => {
        const { x, y, anchor } = labelAt(i)
        return <text key={name} className="cy-text cy-halo" x={x} y={y} textAnchor={anchor}>{name}</text>
      })}
      {drawn > 0.98 && cycle.states.map((s) => {
        const [x0, y0] = P(toXY('ts', s))
        // states 1 and 2 are almost the same point on this diagram: the badges stand apart, a leader line joins each to its point
        const off: Record<number, [number, number]> = { 1: [6, 30], 2: [-34, -30] }
        const [dx0, dy0] = off[s.n] ?? [0, 0]
        const x = x0 + dx0, y = y0 + dy0
        return (
          <g key={s.n}>
            {(dx0 !== 0 || dy0 !== 0) && <line className="cy-guide" x1={x0} y1={y0} x2={x} y2={y} style={{ strokeDasharray: 'none', opacity: 0.9 }} />}
            {(dx0 !== 0 || dy0 !== 0) && <circle cx={x0} cy={y0} r={5} style={{ fill: 'var(--color-fg)' }} />}
            <circle className="cy-point" cx={x} cy={y} r={24} />
            <text className="cy-point-num" x={x} y={y + 1}>{s.n}</text>
          </g>
        )
      })}
      {markerOn > 0 && drawn > 0.5 && <circle cx={mpos.x} cy={mpos.y} r={15} className="cy-point" opacity={markerOn} style={{ fill: 'var(--color-accent)' }} />}
    </svg>
  )
}
