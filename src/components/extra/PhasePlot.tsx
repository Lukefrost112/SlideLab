import { Plot, usePlot, xAt } from '../chart/Plot.tsx'
import type { AxisProps, Geometry } from '../chart/Plot.tsx'
import { clamp01, niceDomain } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { resolvePath } from './phase.ts'
import type { ProcessKind, Pt, Resolved } from './phase.ts'

export type { ProcessKind } from './phase.ts'

export interface PhaseProcess {
  from: string
  to: string
  /** `line` (straight), `isobaric` (y fixed), `isochoric` (x fixed), `isothermal` (x * y fixed), `adiabatic` (x^gamma * y fixed). The end states are checked against it. */
  kind: ProcessKind
  /** Only for `adiabatic`; default the plot's `gamma` (1.4). */
  gamma?: number
  /** Step at which the process is drawn. */
  at?: string
  /** Step at which the area under it is shaded and its value written. */
  shade?: string
  /** Word on the curve. Default: the kind. Give `''` for none. */
  label?: string
}
export interface PhasePlotProps {
  /** Named points on the plane: `{ A: [1, 100], B: [3, 100] }`. */
  states: Record<string, [number, number]>
  /** The path, in the order it runs; each starts where the one before ended. */
  processes: PhaseProcess[]
  x: AxisProps & { label: string }
  y: AxisProps & { label: string }
  /** What the area under a process means: `{ name: 'Work', unit: 'J', factor: 1 }`. The value is area x factor. */
  area?: { name: string; unit: string; factor?: number }
  /** Step at which the area enclosed by a closed path is shaded and the net value written. The path must close on its first state. */
  net?: string
  /** Default exponent for adiabatic processes. Default 1.4. */
  gamma?: number
  width?: number
  height?: number
  title?: string
}

const minus = (v: string) => v.replace('-', '−')
const fmt = (v: number) => { const t = Number(v.toPrecision(3)); return minus(String(t)) }
const signed = (v: number) => (v > 0 ? '+' : '') + fmt(v)

export function PhasePlot(props: PhasePlotProps) {
  const r = resolvePath(props.states, props.processes, props.gamma ?? 1.4)
  if (props.net && !r.closed) throw new Error(`<PhasePlot> net asks for the enclosed area, but the path ends at ${r.steps.at(-1)!.to}, not back at ${r.steps[0]!.from}. Add the process that closes it, or leave out net.`)
  if (props.net && !props.area) throw new Error('<PhasePlot> net needs `area` to say what the enclosed area is called and in which unit')
  for (const k of ['x', 'y'] as const) {
    if (props[k].scale === 'log' || props[k].scale === 'time' || props[k].scale === 'band') throw new Error(`<PhasePlot> the ${k} axis is linear: the area under a curve only means something on linear axes`)
  }
  const all = r.steps.flatMap((s) => s.points)
  const xs = all.map((p) => p[0]), ys = all.map((p) => p[1])
  const xd = props.x.domain ?? niceDomain(Math.min(0, ...xs), Math.max(...xs) * 1.1, 5)
  const yd = props.y.domain ?? niceDomain(Math.min(0, ...ys), Math.max(...ys) * 1.12, 5)
  const xa = { ...props.x, domain: xd, grid: props.x.grid ?? false, scale: 'linear' as const }
  const ya = { ...props.y, domain: yd, grid: props.y.grid ?? true, scale: 'linear' as const }
  return (
    <Plot x={xa} y={ya} width={props.width} height={props.height} title={props.title ?? `A path through ${Object.keys(props.states).join(', ')} on ${props.x.label} against ${props.y.label}`}>
      {props.net && <Net steps={r.steps} at={props.net} area={props.area!} net={r.net} />}
      {r.steps.map((s, i) => <Under key={`u${i}`} s={s} proc={props.processes[i]!} area={props.area} net={props.net} />)}
      {r.steps.map((s, i) => <Curve key={`c${i}`} s={s} proc={props.processes[i]!} states={props.states} />)}
      <States states={props.states} steps={r.steps} procs={props.processes} />
    </Plot>
  )
}
PhasePlot.displayName = 'PhasePlot'

const pxPts = (g: Geometry, pts: readonly Pt[]) => pts.map(([x, y]) => [xAt(g, x), g.sy(y)] as const)
const path = (px: readonly (readonly [number, number])[]) => px.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')

/** Shaded area under one process (it fades out when `net` comes, so the loop is the only thing shaded), down to y = 0 (the bottom of the plot), with its value when it is big enough to hold it. */
function Under(props: { s: Resolved; proc: PhaseProcess; area?: PhasePlotProps['area']; net?: string }) {
  const g = usePlot('PhasePlot')
  const shown = useReached(props.proc.shade, 0, 1, { duration: 0.9, ease: 'power2.out' })
  const netP = useReached(props.net, 0, 1, { duration: 0.6 })
  const p = shown * (1 - netP) // once the loop itself is shaded, the pieces under it step aside
  if (!props.proc.shade || props.s.area === 0) return null
  const base = Math.min(g.sy(0), g.top + g.h)
  const px = pxPts(g, props.s.points)
  const d = `${path(px)}L${px.at(-1)![0].toFixed(2)} ${base}L${px[0]![0].toFixed(2)} ${base}Z`
  const positive = props.s.area > 0
  const fill = positive ? 'var(--color-accent)' : 'var(--color-accent-2)'
  const midX = (px[0]![0] + px.at(-1)![0]) / 2
  const midCurve = px[Math.floor(px.length / 2)]![1]
  const height = base - midCurve, width = Math.abs(px.at(-1)![0] - px[0]![0])
  const value = props.area ? `${signed(props.s.area * (props.area.factor ?? 1))} ${props.area.unit}` : undefined
  const fits = value !== undefined && height >= 56 && width >= value.length * 16 + 24
  return (
    <g opacity={clamp01(p)}>
      <path d={d} fill={fill} fillOpacity={0.26} />
      {fits && <text className="sl-value" x={midX} y={(midCurve + base) / 2} textAnchor="middle" dominantBaseline="central" style={{ fill: 'var(--color-fg)' }}>{value}</text>}
    </g>
  )
}
Under.plotKind = 'Note'

function Curve(props: { s: Resolved; proc: PhaseProcess; states: PhasePlotProps['states'] }) {
  const g = usePlot('PhasePlot')
  const p = useReached(props.proc.at, 0, 1, { duration: 1.0, ease: 'power2.inOut' })
  const px = pxPts(g, props.s.points)
  const mid = px[Math.floor((px.length - 1) / 2)]!
  const next = px[Math.min(px.length - 1, Math.floor((px.length - 1) / 2) + 1)]!
  const prev = px[Math.max(0, Math.floor((px.length - 1) / 2) - (px.length > 2 ? 1 : 0))]!
  // the chevron shows the direction, at the middle of the curve (straight kinds have only two points: use the middle of the segment)
  const m: readonly [number, number] = px.length === 2 ? [(px[0]![0] + px[1]![0]) / 2, (px[0]![1] + px[1]![1]) / 2] : mid
  const to = px.length === 2 ? px[1]! : next, from = px.length === 2 ? px[0]! : prev
  const ang = Math.atan2(to[1] - from[1], to[0] - from[0])
  const c = Math.cos(ang), s = Math.sin(ang)
  const chevron = `M${m[0] - 15 * c + 11 * s} ${m[1] - 15 * s - 11 * c}L${m[0] + 11 * c} ${m[1] + 11 * s}L${m[0] - 15 * c - 11 * s} ${m[1] - 15 * s + 11 * c}`
  return (
    <g>
      <path d={path(px)} pathLength={1} className="sl-line" stroke="var(--color-fg)" strokeDasharray="1" strokeDashoffset={1 - p} />
      <path d={chevron} className="sl-ph-chevron" opacity={clamp01((p - 0.9) * 10)} />
    </g>
  )
}
Curve.plotKind = 'Note'

/** Dots with their names, pushed away from the middle of the whole path so the name sits outside it. */
function States(props: { states: PhasePlotProps['states']; steps: Resolved[]; procs: PhaseProcess[] }) {
  const g = usePlot('PhasePlot')
  const names = Object.keys(props.states)
  const pts = names.map((n) => [xAt(g, props.states[n]![0]), g.sy(props.states[n]![1])] as const)
  const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cy = pts.reduce((a, p) => a + p[1], 0) / pts.length
  // a state appears with the first process that touches it
  const appears = (n: string) => props.procs.find((p) => p.from === n || p.to === n)?.at
  return (
    <g>
      {names.map((n, i) => {
        const [x, y] = pts[i]!
        let dx = x - cx, dy = y - cy
        const len = Math.hypot(dx, dy) || 1
        dx /= len; dy /= len
        return <StateDot key={n} name={n} x={x} y={y} lx={x + dx * 38} ly={y + dy * 38} at={appears(n)} />
      })}
      {props.steps.map((s, i) => <CurveLabel key={`l${i}`} s={s} proc={props.procs[i]!} cx={cx} cy={cy} />)}
    </g>
  )
}
States.plotKind = 'Note'

function StateDot(props: { name: string; x: number; y: number; lx: number; ly: number; at?: string }) {
  const p = useReached(props.at, 0, 1, { duration: 0.6 })
  return (
    <g opacity={clamp01(p * 2 - 0.6)}>
      <circle className="sl-dot" cx={props.x} cy={props.y} r={11} fill="var(--color-fg)" />
      <text className="sl-direct sl-halo" x={props.lx} y={props.ly} textAnchor="middle" dominantBaseline="central">{props.name}</text>
    </g>
  )
}

function CurveLabel(props: { s: Resolved; proc: PhaseProcess; cx: number; cy: number }) {
  const g = usePlot('PhasePlot')
  const p = useReached(props.proc.at, 0, 1, { duration: 1.0 })
  const text = props.proc.label ?? props.s.kind
  if (!text) return null
  const px = pxPts(g, props.s.points)
  const m = px[Math.floor((px.length - 1) / 2)]!
  const at = px.length === 2 ? ([(px[0]![0] + px[1]![0]) / 2, (px[0]![1] + px[1]![1]) / 2] as const) : m
  // the word goes beside a steep curve (on the side of the middle of the path) and above a flat one (the shade is always below a curve)
  const a = px[Math.max(0, Math.floor((px.length - 1) / 2) - 1)]!, b = px[Math.min(px.length - 1, Math.floor((px.length - 1) / 2) + 1)]!
  const [fa, fb] = px.length === 2 ? [px[0]!, px[1]!] : [a, b]
  const steep = Math.abs(fb[1] - fa[1]) > 1.6 * Math.abs(fb[0] - fa[0])
  const toward = props.cx > at[0] ? 1 : -1
  return (
    <text className="sl-ph-kind sl-halo" x={steep ? at[0] + toward * 26 : at[0]} y={steep ? at[1] : at[1] - 38} textAnchor={steep ? (toward > 0 ? 'start' : 'end') : 'middle'} dominantBaseline="central" opacity={clamp01((p - 0.8) * 5)}>{text}</text>
  )
}

/** The area enclosed by a closed path: the net of everything above and below, with its value in the middle. */
function Net(props: { steps: Resolved[]; at: string; area: NonNullable<PhasePlotProps['area']>; net: number }) {
  const g = usePlot('PhasePlot')
  const p = useReached(props.at, 0, 1, { duration: 0.9, ease: 'power2.out' })
  const poly = props.steps.flatMap((s) => s.points.slice(0, -1))
  const px = pxPts(g, poly)
  const d = path(px) + 'Z'
  // centre of the polygon (area-weighted), so the label sits inside the loop
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < px.length; i++) {
    const [x1, y1] = px[i]!, [x2, y2] = px[(i + 1) % px.length]!
    const cr = x1 * y2 - x2 * y1
    a += cr; cx += (x1 + x2) * cr; cy += (y1 + y2) * cr
  }
  cx /= 3 * a; cy /= 3 * a
  const value = props.net * (props.area.factor ?? 1)
  return (
    <g opacity={clamp01(p)}>
      <path d={d} fill="var(--color-accent)" fillOpacity={0.3} />
      <text className="sl-ph-net" x={cx} y={cy - 34} textAnchor="middle" dominantBaseline="central">{props.area.name}</text>
      <text className="sl-ph-net sl-ph-net-value" x={cx} y={cy + 28} textAnchor="middle" dominantBaseline="central">{signed(value)} {props.area.unit}</text>
    </g>
  )
}
Net.plotKind = 'Note'
