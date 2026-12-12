import { FitBox } from '../components/chart/FitBox.tsx'
import { linearTicks, makeScale } from '../components/chart/scales.ts'
import { oneOf, pickByStep, useStepIds } from '../components/util.ts'
import { useStep } from '../core/steps.ts'
import { useId } from 'react'
import { AXES, PLOT_KINDS, cycleProcesses, defaultDomain, dome, idealCompression, logTicks125, toXY } from './plotMath.ts'
import type { PlotKind } from './plotMath.ts'
import { useMarker } from './Loop.tsx'
import { clamp01, pathSamples, useAmount } from './draw.tsx'
import type { Amount } from './draw.tsx'
import type { Refrigeration } from './refrigeration.ts'

// A property diagram with the saturation dome drawn from the fluid's data, and the cycle on it. The state numbers are the same as in the Loop,
// and the marker that runs round the Loop runs round the plot at the same moment.

export interface PropertyPlotProps {
  cycle: Refrigeration
  /** `ph` (pressure on a log axis against enthalpy), `ts` (temperature against entropy) or `pv` (both log). Default `ph`. */
  kind?: PlotKind
  /** What is drawn: `dome` only, or `cycle` too (it draws itself once round when the step arrives). Per step. Default `cycle`. */
  show?: 'dome' | 'cycle' | Record<string, 'dome' | 'cycle'>
  /** Lines of constant temperature, in degC. */
  isotherms?: number[]
  /** Lines of constant vapour fraction inside the dome, e.g. `[0.25, 0.5, 0.75]`. */
  quality?: number[]
  /** Bars under a `ph` plot: heat in, work, heat out, as lengths along the enthalpy axis (COP is the ratio of two of them). Per step. */
  energy?: boolean | Record<string, boolean>
  /** The dashed ideal (isentropic) compression next to the real one. */
  ideal?: boolean
  /** Names of the four processes next to the lines. Default true. */
  labels?: boolean
  /** The words liquid, liquid + vapour and vapour inside and beside the dome. Default true. */
  regions?: boolean
  /** The dot that runs round the cycle in step with the Loop. Per step. */
  marker?: boolean | Record<string, boolean>
  /** Fixed axis ranges in plot units (kJ/kg or kJ/(kg K), bar, degC, m3/kg). Default: a window round the cycle, rounded. Fix it when a slider moves the cycle. */
  domain?: { x?: [number, number]; y?: [number, number] }
  width?: number
  height?: number
  /** One sentence for screen readers. */
  title?: string
}

export function PropertyPlot(props: PropertyPlotProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <PlotSvg {...props} width={w} height={h} />}</FitBox>
}

const NAMES = { compression: 'Compression', condensation: 'Condensation', expansion: 'Expansion', evaporation: 'Evaporation' } as const

function useFlag(v: boolean | Record<string, boolean> | undefined, fallback: boolean): number {
  const map: Amount = typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).map(([k, b]) => [k, b ? 1 : 0])) : v === undefined ? (fallback ? 1 : 0) : v ? 1 : 0
  return useAmount(map, fallback ? 1 : 0)
}

function PlotSvg(props: PropertyPlotProps & { width: number; height: number }) {
  const kind = oneOf('PropertyPlot', 'kind', props.kind, PLOT_KINDS, 'ph')
  const { cycle, width, height } = props
  const step = useStep()
  const ids = useStepIds()
  const showRaw = props.show ?? 'cycle'
  const show = typeof showRaw === 'object' ? pickByStep(showRaw, ids, step.index) : showRaw
  oneOf('PropertyPlot', 'show', show, ['dome', 'cycle'] as const, 'cycle')
  const drawn = useAmount({ [step.id]: show === 'cycle' ? 1 : 0 }, 0, 2.2)
  const energy = useFlag(props.energy, false)
  const markerOn = useFlag(props.marker, false)
  const marker = useMarker()
  const uid = 'pp' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const f = cycle.fluid
  const ax = AXES[kind]
  if (props.energy !== undefined && props.energy !== false && kind !== 'ph') throw new Error(`<PropertyPlot> energy bars need kind="ph", not "${kind}"`)

  const dd = defaultDomain(cycle, kind)
  const dx = props.domain?.x ?? dd.x, dy = props.domain?.y ?? dd.y
  const wantBars = props.energy !== undefined && props.energy !== false
  const left = 130, top = 64, right = 44
  const bottom = 62 + 46 + (wantBars ? 190 : 0)
  const w = width - left - right, h = height - top - bottom
  const sx = makeScale(ax.x.log ? 'log' : 'linear', dx, [left, left + w])
  const sy = makeScale(ax.y.log ? 'log' : 'linear', dy, [top + h, top])
  const P = (xy: readonly [number, number]): [number, number] => [sx(xy[0]), sy(xy[1])]
  const path = (pts: readonly (readonly [number, number])[]) => pts.map((q, i) => `${i ? 'L' : 'M'}${P(q as [number, number]).map((v) => v.toFixed(1)).join(' ')}`).join('')

  const D = dome(f, kind)
  const domePath = path(D.liquid) + path([...D.vapour].reverse()).replace('M', 'L') + 'Z'
  const processes = cycleProcesses(cycle)
  const procXY = processes.map((p) => p.states.map((s) => toXY(kind, s)))
  const cyclePath = procXY.map((pts, i) => path(pts).replace(i ? /^M/ : /^$/, 'L')).join('')
  const xTicks = ax.x.log ? logTicks125(dx[0], dx[1]) : linearTicks(dx[0], dx[1], 7)
  const yTicks = ax.y.log ? logTicks125(dy[0], dy[1]) : linearTicks(dy[0], dy[1], 6)
  const fmt = (v: number) => (v >= 1000 ? String(Math.round(v)) : v >= 10 ? String(Number(v.toFixed(0))) : v >= 1 ? String(Number(v.toFixed(1))) : String(Number(v.toPrecision(2))))
  const states = cycle.states.map((s) => ({ n: s.n, xy: P(toXY(kind, s)) }))

  // constant-temperature lines and constant-quality lines
  const isoLines = (props.isotherms ?? []).map((Tc) => {
    const T = Tc + 273.15
    const pts: [number, number][] = []
    const psat = f.satT(T).p
    const grid = Array.from({ length: 80 }, (_, i) => f.pMin * Math.pow(f.pMax / f.pMin, i / 79))
    for (const p of grid) {
      if (p < psat) { try { pts.push(toXY(kind, f.pT(p, T))) } catch { /* outside the tables */ } }
    }
    const sat = f.satT(T)
    pts.push(toXY(kind, { T, p: sat.p, h: sat.hg, s: sat.sg, v: sat.vg }), toXY(kind, { T, p: sat.p, h: sat.hf, s: sat.sf, v: sat.vf }))
    for (const p of grid) if (p > psat) { try { pts.push(toXY(kind, f.pT(p, T))) } catch { /* outside */ } }
    return { Tc, pts }
  })
  const qLines = (props.quality ?? []).map((x) => ({ x, pts: D.liquid.slice(0, -1).map((_, i) => { const d = f.dome()[i]!; return toXY(kind, f.Tx(d.T, x)) }) }))

  // marker: leg k runs along process k, in plot pixels
  const k = Math.min(3, Math.floor(marker * 4)), u = marker * 4 - k
  const mpos = pathSamples(procXY[k]!.map((q) => P(q)), 0).at(u)

  // bars of heat and work along the enthalpy axis, in kJ/kg
  const [st1, st2, st3, st4] = cycle.states
  const hk = (s: { h: number }) => s.h / 1000
  const barY = top + h + 62 + 46 + 14
  const bars = [
    { key: 'qin', label: 'Heat in', a: hk(st4), b: hk(st1), cls: 'cy-heat' },
    { key: 'w', label: 'Work', a: hk(st1), b: hk(st2), cls: 'cy-work' },
    { key: 'qout', label: 'Heat out', a: hk(st3), b: hk(st2), cls: 'cy-heat' },
  ]

  // words in the regions: at the pressure in the middle of the window
  const regionAt = (() => {
    const mid = ax.y.log ? dy[0] * Math.pow(dy[1] / dy[0], 0.12) : dy[0] + (dy[1] - dy[0]) * 0.12 // low in the window, where the cycle is not
    const pick = (arr: [number, number][]) => arr.reduce((best, q) => (Math.abs(q[1] - mid) < Math.abs(best[1] - mid) ? q : best), arr[0]!)
    return { l: P(pick(D.liquid)), v: P(pick(D.vapour)) }
  })()

  const labelAt = (name: keyof typeof NAMES, pts: [number, number][][]): { x: number; y: number; anchor: 'start' | 'middle' | 'end' } => {
    const pr = processes.findIndex((p) => p.name === name)
    const q = pathSamples(pts[pr]!, 0).at(0.5)
    if (name === 'compression') return { x: q.x + 30, y: q.y + 14, anchor: 'start' }
    if (name === 'condensation') return { x: q.x, y: q.y - 20, anchor: 'middle' }
    if (name === 'expansion') return { x: q.x - 26, y: q.y + 6, anchor: 'end' }
    return { x: q.x, y: q.y - 20, anchor: 'middle' }
  }
  const procPx = procXY.map((pts) => pts.map((q) => P(q)))

  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `${f.name} ${kind === 'ph' ? 'pressure-enthalpy' : kind === 'ts' ? 'temperature-entropy' : 'pressure-volume'} diagram with the cycle`}>
      <defs><clipPath id={`${uid}c`}><rect x={left} y={top - 10} width={w + 10} height={h + 10} /></clipPath></defs>
      {yTicks.map((t) => <line key={`gy${t}`} className="cy-grid" x1={left} x2={left + w} y1={sy(t)} y2={sy(t)} />)}
      {xTicks.map((t) => <line key={`gx${t}`} className="cy-grid" x1={sx(t)} x2={sx(t)} y1={top} y2={top + h} />)}
      <g clipPath={`url(#${uid}c)`}>
        <path d={domePath} className="cy-dome" />
        {isoLines.map(({ Tc, pts }) => <path key={Tc} d={path(pts)} className="cy-iso" />)}
        {qLines.map(({ x, pts }) => <path key={x} d={path(pts)} className="cy-iso" />)}
        <path d={path(D.liquid)} className="cy-dome-edge" style={{ stroke: 'var(--cy-liquid)' }} />
        <path d={path(D.vapour)} className="cy-dome-edge" style={{ stroke: 'var(--cy-vapour)' }} />
        {props.ideal && <path d={path(idealCompression(cycle).map((s) => toXY(kind, s)))} className="cy-ideal" />}
        {drawn > 0 && <path d={cyclePath + 'Z'} className="cy-cycle" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - drawn} />}
      </g>
      <line className="cy-axis" x1={left} x2={left + w} y1={top + h} y2={top + h} />
      <line className="cy-axis" x1={left} x2={left} y1={top} y2={top + h} />
      {yTicks.map((t) => <text key={`ty${t}`} className="cy-tick" x={left - 16} y={Math.min(sy(t), top + h - 24)} textAnchor="end" dominantBaseline="central">{fmt(t)}</text>)}
      {xTicks.map((t) => <text key={`tx${t}`} className="cy-tick" x={sx(t)} y={top + h + 40} textAnchor="middle">{fmt(t)}</text>)}
      <text className="cy-label" x={left} y={34}>{ax.y.label}<tspan className="cy-unit">{`  ${ax.y.unit}`}</tspan></text>
      <text className="cy-label" x={left + w} y={top + h + 96} textAnchor="end">{ax.x.label}<tspan className="cy-unit">{`  ${ax.x.unit}`}</tspan></text>
      {props.regions !== false && (
        <g className="cy-text cy-text-muted cy-halo" opacity={1 - clamp01(drawn * 1.2) * 0.0}>
          {regionAt.l[0] - left > 150 && <text x={regionAt.l[0] - 16} y={regionAt.l[1]} textAnchor="end">liquid</text>}
          {left + w - regionAt.v[0] > 170 && <text x={regionAt.v[0] + 16} y={regionAt.v[1]} textAnchor="start">vapour</text>}
        </g>
      )}
      {isoLines.map(({ Tc, pts }) => {
        const last = pts[Math.floor(pts.length * 0.12)]!
        return <text key={Tc} className="cy-tick cy-halo" x={P(last)[0] + 8} y={P(last)[1] - 8}>{`${Tc} °C`}</text>
      })}
      {drawn > 0.98 && props.labels !== false && (Object.keys(NAMES) as (keyof typeof NAMES)[]).map((name) => {
        const { x, y, anchor } = labelAt(name, procPx)
        return <text key={name} className="cy-text cy-halo" x={x} y={y} textAnchor={anchor}>{NAMES[name]}</text>
      })}
      {wantBars && energy > 0 && (
        <g opacity={energy}>
          {[st1, st2, st3].map((s, i) => <line key={i} className="cy-guide" x1={sx(hk(s))} x2={sx(hk(s))} y1={sy(s.p / 1e5)} y2={barY + 3 * 54 - 20} />)}
          {bars.map((b, i) => {
            const x0 = sx(b.a), x1 = sx(b.b), y = barY + i * 54
            const label = `${b.label}  ${Math.abs(b.b - b.a).toFixed(0)} kJ/kg`
            const toTheLeft = Math.max(x0, x1) + 18 + label.length * 15.5 > width - 64
            const tx = toTheLeft ? Math.min(x0, x1) - 18 : Math.max(x0, x1) + 18
            return (
              <g key={b.key}>
                <rect className={b.cls} x={Math.min(x0, x1)} y={y - 14} width={Math.abs(x1 - x0)} height={28} rx={3} />
                <text className="cy-text cy-halo" x={tx} y={y + 1} dominantBaseline="central" textAnchor={toTheLeft ? 'end' : 'start'}>{label}</text>
              </g>
            )
          })}
        </g>
      )}
      {drawn > 0.98 && states.map(({ n, xy }) => (
        <g key={n}>
          <circle className="cy-point" cx={xy[0]} cy={xy[1]} r={24} />
          <text className="cy-point-num" x={xy[0]} y={xy[1] + 1}>{n}</text>
        </g>
      ))}
      {markerOn > 0 && drawn > 0.5 && <circle cx={mpos.x} cy={mpos.y} r={15} className="cy-point" opacity={markerOn} style={{ fill: 'var(--color-accent)' }} />}
    </svg>
  )
}
