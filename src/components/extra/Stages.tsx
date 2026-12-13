import type { ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01, niceDomain } from '../chart/scales.ts'
import { useByStep, useReached, useStepIds } from '../util.ts'
import { clipCurve, stageRanges, validateCurve } from './stages.ts'
import type { CurvePoint } from './stages.ts'
import { useInks } from './useInk.tsx'
import { zoneFraction, zoneSpans } from './zones.ts'

export interface StageProps {
  /** Value at which the stage starts. It lasts until the next one starts. */
  from: number
  /** Short name, written in the bar. */
  label: string
  /** What happens at the start of the stage, a line or two. */
  note?: ReactNode
  /** A picture of that event, under the stage: any element. */
  picture?: ReactNode
  /** Step at which the stage appears. */
  at?: string
  /** Theme role, `series-N` or any CSS colour. Default: the theme's sequential ramp, light to dark. */
  color?: string
}
export interface StagesProps {
  /** 2 to 7 stages, low to high. */
  stages: StageProps[]
  /** Where the last stage ends. */
  end: number
  /** Written after the numbers on the axis: `°C`, `min`. */
  unit?: string
  /** A curve above the line, drawn up to a value that grows by step. */
  curve?: {
    /** `[x, y]` points, x going up, inside the axis. */
    points: [number, number][]
    /** What it measures, written at its top: `Heat released`. */
    label: string
    /** Unit of the y values. */
    unit?: string
    /** Up to which x it is drawn at each step; it stays at the last value between steps. */
    reveal: Record<string, number>
  }
  /** A line under the axis numbers, for what the reader must know about them: `Temperatures are invented for this example`. */
  axisNote?: string
  /** Equal width for every stage instead of width by value. */
  even?: boolean
  width?: number
  height?: number
  title?: string
}

const BAR = 92, TICKS = 44, LOWER = 224
const RAMP: Record<number, number[]> = { 2: [3, 7], 3: [2, 5, 7], 4: [2, 4, 6, 7], 5: [1, 3, 4, 6, 7], 6: [1, 2, 4, 5, 6, 7], 7: [1, 2, 3, 4, 5, 6, 7] }
const num = (v: number) => String(Number(v.toFixed(2)))

export function Stages(props: StagesProps) {
  const ranges = stageRanges(props.stages, props.end)
  if (props.curve) {
    validateCurve(props.curve.points, [props.stages[0]!.from, props.end])
    for (const [k, v] of Object.entries(props.curve.reveal)) {
      if (!(v >= props.stages[0]!.from && v <= props.end)) throw new Error(`<Stages> curve.reveal for step "${k}" is ${v}, outside the axis (${props.stages[0]!.from} to ${props.end})`)
    }
  }
  void ranges
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: StagesProps & { width: number; height: number }) {
  const { width: W, height: H, stages } = props
  const ranges = stageRanges(stages, props.end)
  const spans = zoneSpans(ranges, props.even)
  const fills = stages.map((s, i) => s.color ?? `var(--seq-${RAMP[stages.length]![i]})`)
  const { probe, ink } = useInks(fills)
  const hasLower = stages.some((s) => s.picture || s.note)
  const lower = hasLower ? LOWER : 0
  const ticksH = TICKS + (props.axisNote ? 38 : 0)
  const curveH = H - BAR - ticksH - lower - 16
  if (props.curve && curveH < 150) throw new Error(`<Stages> the curve would be only ${Math.floor(curveH)} px tall (needs 150). Make the picture taller, or leave out the pictures and notes.`)
  const barY = props.curve ? curveH + 16 : Math.max(0, (H - BAR - ticksH - lower) / 2)
  const fx = (v: number) => zoneFraction(ranges, v, props.even) * W

  return (
    <div className="sl-sg" style={{ width: W, height: H }} role="group" aria-label={props.title ?? `Stages: ${stages.map((s) => s.label).join(', then ')}`}>
      {probe}
      {props.curve && <CurveLayer curve={props.curve} ranges={ranges} W={W} H={curveH} barY={barY} fx={fx} />}
      {stages.map((s, i) => (
        <StageBar key={i} s={s} x={spans[i]!.x * W} w={spans[i]!.w * W} y={barY} fill={fills[i]!} ink={ink[i]!} lowerY={barY + BAR + ticksH} lower={lower} />
      ))}
      {ranges.map((r, i) => <div key={`t${i}`} className="sl-sg-tick" style={{ left: spans[i]!.x * W, top: barY + BAR + 10, transform: i === 0 ? 'none' : 'translateX(-50%)' }}>{num(r.from)}{props.unit ? ` ${props.unit}` : ''}</div>)}
      {props.axisNote && <div className="sl-sg-tick sl-sg-axisnote" style={{ left: 0, top: barY + BAR + 10 + 40 }}>{props.axisNote}</div>}
      <div className="sl-sg-tick" style={{ right: 0, top: barY + BAR + 10 }}>{num(props.end)}{props.unit ? ` ${props.unit}` : ''}</div>
    </div>
  )
}

function StageBar(props: { s: StageProps; x: number; w: number; y: number; fill: string; ink: string; lowerY: number; lower: number }) {
  const p = useReached(props.s.at, 0, 1, { duration: 0.7 })
  return (
    <div style={{ opacity: clamp01(p * 2) }}>
      <div className="sl-sg-bar" style={{ left: props.x + 1, width: props.w - 2, top: props.y, height: BAR, background: props.fill, color: props.ink }}>{props.s.label}</div>
      {props.lower > 0 && (
        <div className="sl-sg-lower" style={{ left: props.x + 10, width: props.w - 20, top: props.lowerY, height: props.lower - 8, transform: `translateY(${(1 - clamp01(p)) * 16}px)` }}>
          {props.s.picture && <div className="sl-sg-pic">{props.s.picture}</div>}
          {props.s.note && <div className="sl-sg-note">{props.s.note}</div>}
        </div>
      )}
    </div>
  )
}

function CurveLayer(props: { curve: NonNullable<StagesProps['curve']>; ranges: ReturnType<typeof stageRanges>; W: number; H: number; barY: number; fx: (v: number) => number }) {
  const { curve, W, H } = props
  const step = useStep()
  const ids = useStepIds()
  // the value it is drawn up to now, from the latest step that names one
  let at = -1, latest: number | undefined
  for (const [k, v] of Object.entries(curve.reveal)) { const i = ids.indexOf(k); if (i >= 0 && i <= step.index && i > at) { at = i; latest = v } }
  const x0 = props.ranges[0]!.from
  const reach = useByStep({ [step.id]: latest ?? x0 }, { duration: 1.2, ease: 'power2.inOut' })
  const [, ymax] = niceDomain(0, Math.max(...curve.points.map((p) => p[1])), 4)
  const top = 64, bottom = H - 8
  const sy = (v: number) => bottom - (v / ymax) * (bottom - top)
  const pts: CurvePoint[] = clipCurve(curve.points, Math.max(x0, reach))
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${props.fx(x).toFixed(2)} ${sy(y).toFixed(2)}`).join('')
  const head = pts[pts.length - 1]!
  const hx = props.fx(head[0]), hy = sy(head[1])
  const show = latest !== undefined
  const flip = hx > W - 220
  return (
    <svg className="sl-sg-curve" width={W} height={H + 16} viewBox={`0 0 ${W} ${H + 16}`} aria-hidden>
      <text className="sl-axis-title" x={0} y={24}>{curve.label}{curve.unit ? ` (${curve.unit})` : ''}</text>
      {props.ranges.slice(1).map((r, i) => <line key={i} className="sl-grid-line" x1={props.fx(r.from)} x2={props.fx(r.from)} y1={top - 8} y2={props.barY} />)}
      <line className="sl-axis-line" x1={0} x2={W} y1={bottom} y2={bottom} />
      {show && <line className="sl-sg-now" x1={hx} x2={hx} y1={hy} y2={props.barY} />}
      {show && <path className="sl-line" d={d} stroke="var(--color-accent)" fill="none" />}
      {show && <circle className="sl-dot" cx={hx} cy={hy} r={12} fill="var(--color-accent)" />}
      {show && <text className="sl-value sl-halo" x={flip ? hx - 20 : hx + 20} y={Math.max(hy - 34, top - 4)} textAnchor={flip ? 'end' : 'start'} dominantBaseline="central">{num(head[1])}{curve.unit ? ` ${curve.unit}` : ''}</text>}
    </svg>
  )
}
