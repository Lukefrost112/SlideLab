import type { ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { oneOf, useByStep, useReached, useStepIds } from '../util.ts'
import { cycleLayout, markerAngle, unwrapMarker } from './cycle.ts'
import type { CycleArc, CycleLayout } from './cycle.ts'

export interface CycleStage {
  label: string
  /** A smaller second line. */
  sub?: string
  /** Step at which the stage appears. */
  at?: string
}
export interface CycleFlow {
  /** What happens on the way to the next stage: "Compressor". */
  label?: string
  /** An amount. Written with its sign and `unit`: in is +, out is −. */
  value?: number
  unit?: string
  /** `in` (energy enters the loop, accent colour, +) or `out` (leaves it, second colour, −). Default: none, no sign. */
  kind?: 'in' | 'out'
  /** Step at which the arc is labelled. */
  at?: string
}
export interface CycleProps {
  stages: CycleStage[]
  /** One entry per arc: the arc from stage i to stage i + 1 (the last one closes the loop); `null` leaves an arc plain. */
  flows?: (CycleFlow | null)[]
  /** Stage the marker sits on at each step; it travels clockwise along the arcs to reach the next one. The stage it is on is filled. */
  marker?: Record<string, number>
  /** Anything to put in the middle of the loop: a number, a formula. */
  center?: ReactNode
  /** Width of a stage box. Default 340. */
  nodeWidth?: number
  width?: number
  height?: number
  title?: string
}

const NODE_H = 132
const fmt = (v: number) => String(Number(Math.abs(v).toFixed(2)))

export function Cycle(props: CycleProps) {
  if (props.flows && props.flows.length !== props.stages.length) {
    throw new Error(`<Cycle> has ${props.stages.length} stages and needs ${props.stages.length} flows (one per arc, null for none), got ${props.flows.length}`)
  }
  props.flows?.forEach((f, i) => { if (f) oneOf('Cycle', `flows[${i}].kind`, f.kind, ['in', 'out'] as const, 'in') })
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: CycleProps & { width: number; height: number }) {
  const n = props.stages.length
  const nodeW = props.nodeWidth ?? 340
  const L = cycleLayout(n, { w: props.width, h: props.height }, { w: nodeW, h: NODE_H }, { margin: 16 })
  const step = useStep()
  const ids = useStepIds()
  const stepOrder = (at?: string) => (at === undefined ? -1 : ids.indexOf(at))
  const laterOf = (a?: string, b?: string) => (stepOrder(a) >= stepOrder(b) ? a : b)

  // the marker: where it is, in stage units that only grow
  const track = props.marker ? unwrapMarker(n, ids, props.marker) : undefined
  const pos = useByStep(track && Object.keys(track).length ? { [step.id]: track[step.id] ?? Object.values(track)[0]! } : { [step.id]: 0 }, { duration: 1.0, ease: 'power2.inOut' })
  const hasMarker = !!track && Object.keys(track).length > 0 && step.index >= ids.indexOf(Object.keys(track)[0]!)
  const [mx, my] = L.point(markerAngle(L, pos))

  return (
    <div className="sl-cy" style={{ width: props.width, height: props.height }} role="group" aria-label={props.title ?? 'A loop of ' + props.stages.map((s) => s.label).join(', then ')}>
      <svg className="sl-cy-svg" width={props.width} height={props.height} viewBox={`0 0 ${props.width} ${props.height}`} aria-hidden>
        {L.arcs.map((a, i) => (
          <Arc key={i} arc={a} at={laterOf(props.stages[a.from]!.at, props.stages[a.to]!.at)} />
        ))}
        {hasMarker && <circle className="sl-cy-marker" cx={mx} cy={my} r={21} />}
      </svg>
      {L.stages.map((s, i) => (
        <StageBox key={i} stage={props.stages[i]!} index={i} rect={s.rect} pos={hasMarker ? pos : undefined} n={n} />
      ))}
      {L.arcs.map((a, i) => (props.flows?.[i] ? <FlowLabel key={i} flow={props.flows[i]!} arc={a} laterAt={laterOf(props.stages[a.from]!.at, props.stages[a.to]!.at)} /> : null))}
      {props.center && <div className="sl-cy-center" style={{ left: L.cx - Math.max(80, L.rx - nodeW / 2 - 40), top: L.cy - Math.max(60, L.ry - NODE_H / 2 - 30), width: 2 * Math.max(80, L.rx - nodeW / 2 - 40), height: 2 * Math.max(60, L.ry - NODE_H / 2 - 30) }}>{props.center}</div>}
    </div>
  )
}

function Arc(props: { arc: CycleArc; at?: string }) {
  const p = useReached(props.at, 0, 1, { duration: 0.7 })
  const a = props.arc
  return (
    <g opacity={clamp01(p * 8)}>
      <path d={a.d} className="sl-cy-arc" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
      <polygon points={a.head.map((q) => q.join(',')).join(' ')} className="sl-cy-head" opacity={clamp01((p - 0.85) * 8)} />
    </g>
  )
}

function StageBox(props: { stage: CycleStage; index: number; rect: { x: number; y: number; w: number; h: number }; pos?: number; n: number }) {
  const p = useReached(props.stage.at, 0, 1, { duration: 0.5 })
  // how near the marker is, 1 on the stage, 0 half a step away; wraps round the loop
  let lit = 0
  if (props.pos !== undefined) {
    const d = Math.abs((((props.pos - props.index) % props.n) + props.n + props.n / 2) % props.n - props.n / 2)
    lit = clamp01(1 - d * 2)
  }
  const pct = Math.round(lit * 100)
  return (
    <div
      className="sl-cy-node"
      style={{
        left: props.rect.x, top: props.rect.y, width: props.rect.w, height: props.rect.h,
        opacity: p, visibility: p === 0 ? 'hidden' : undefined,
        background: `color-mix(in srgb, var(--color-accent) ${pct}%, var(--color-surface))`,
        color: lit > 0.5 ? 'var(--color-on-accent)' : 'var(--color-fg)',
        borderColor: `color-mix(in srgb, var(--color-accent) ${pct}%, var(--color-line))`,
      }}
    >
      <div className="sl-cy-label">{props.stage.label}</div>
      {props.stage.sub && <div className="sl-cy-sub" style={{ color: 'inherit' }}>{props.stage.sub}</div>}
    </div>
  )
}

function FlowLabel(props: { flow: CycleFlow; arc: CycleArc; laterAt?: string }) {
  const f = props.flow
  const p = useReached(f.at ?? props.laterAt, 0, 1, { duration: 0.6 })
  const { x, y, nx, ny } = props.arc.mid
  const sign = f.value === undefined || f.kind === undefined ? '' : f.kind === 'in' ? '+' : '−'
  const cls = f.kind === 'out' ? 'sl-cy-out' : f.kind === 'in' ? 'sl-cy-in' : ''
  return (
    <div
      className={`sl-cy-flow ${cls}`}
      style={{ left: x + nx * 30, top: y + ny * 30, transform: `translate(${-50 + 50 * nx}%, ${-50 + 50 * ny}%)`, opacity: p, textAlign: nx > 0.3 ? 'left' : nx < -0.3 ? 'right' : 'center' }}
    >
      {f.value !== undefined && <div className="sl-cy-amount sl-num">{sign}{fmt(f.value)}{f.unit ? <span className="sl-cy-unit"> {f.unit}</span> : null}</div>}
      {f.label && <div className="sl-cy-flowlabel">{f.label}</div>}
    </div>
  )
}

export type { CycleLayout }
