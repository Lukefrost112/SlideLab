import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { Grow } from './Grow.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { formatValue, formatRatio, placeLabels, ratioOf, scaleDomain, scalePos, scaleTicks, validateScale } from './scale.ts'
import type { ScaleMode } from './scale.ts'

export interface ScaleThing {
  /** What it is: `Dust grain`. */
  name: string
  /** Its size or amount, in the base unit (metres, not millimetres). */
  value: number
  /** Step at which it appears. Default: from the start. */
  at?: string
}
export interface ScaleProps {
  things: ScaleThing[]
  /** `log` (default): every mark is 10 times the one before. `linear`: even steps from zero. The slide says which, always. */
  mode?: ScaleMode
  /** Compare two of the things: the stretch between them is picked out on the line and their ratio is written large under it. */
  ratio?: { from: string; to: string; at?: string }
  /** Base unit of the values: `m`, `g`, `W`. */
  unit?: string
  /** Write SI prefixes (µm, mm, km). Default true; turn off for units that take none (`K`, `°C`). */
  prefix?: boolean
  width?: number
  height?: number
  title?: string
}

const TOP = 72, TICKS = 56, EDGE = 56, DOT = 11
const LABEL = 34, VALUE = 30

export function Scale(props: ScaleProps) {
  validateScale(props.things, props.mode ?? 'log')
  if (props.ratio) ratioOf(props.things, props.ratio.from, props.ratio.to)
  const fits = (w: number, h: number) => { try { planScale(props, w, h); return true } catch { return false } }
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Grow width={w} height={h} max={1.5} fits={fits}>{(iw, ih) => <Body {...props} width={iw} height={ih} />}</Grow>}</FitBox>
}

/** Positions, label lanes and lane height for a box W x H; throws when the names cannot be placed or have no room. */
function planScale(props: ScaleProps, W: number, H: number) {
  const mode = props.mode ?? 'log'
  const prefix = props.prefix ?? true
  const domain = scaleDomain(props.things, mode)
  const x0 = EDGE, x1 = W - EDGE
  const xs = props.things.map((t) => x0 + scalePos(t.value, domain, mode) * (x1 - x0))
  const texts = props.things.map((t) => formatValue(t.value, props.unit, prefix))
  const widths = props.things.map((t, i) => Math.max(t.name.length * 0.6 * LABEL, texts[i]!.length * 0.56 * VALUE) + 20)
  const placed = placeLabels(xs, widths, W)
  const up = Math.max(0, ...placed.filter((p) => p.side === 'above').map((p) => p.lane + 1)), down = Math.max(0, ...placed.filter((p) => p.side === 'below').map((p) => p.lane + 1))
  const RATIO = props.ratio ? 90 : 0
  const laneH = Math.min(132, (H - TOP - TICKS - 20 - RATIO) / Math.max(1, up + down))
  if (laneH < 100) throw new Error(`<Scale> the picture is only ${Math.round(H)} px tall; it needs about ${Math.round(TOP + TICKS + 20 + RATIO + 100 * (up + down))} px for the names. Give it more room.`)
  return { mode, prefix, domain, x0, x1, xs, texts, placed, up, down, RATIO, laneH }
}

function Body(props: ScaleProps & { width: number; height: number }) {
  const { width: W, height: H } = props
  const step = useStep()
  const { mode, prefix, domain, x0, x1, xs, texts, placed, up, down, RATIO, laneH } = planScale(props, W, H)
  // the block of lanes in use is centred in the room under the note
  const block = up * laneH + 14 + TICKS + down * laneH + RATIO
  const axisY = TOP + Math.max(0, (H - TOP - block) / 2) + up * laneH + 14
  const ticks = scaleTicks(domain, mode)
  const belowX = placed.filter((p) => p.side === 'below').map((p) => p.x)
  const note = mode === 'log' ? 'Logarithmic scale: each mark is 10 times the one before' : 'Linear scale: even steps from zero'
  return (
    <svg className="sl-sc" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title ?? `Things on a ${mode} scale: ${props.things.map((t) => t.name).join(', ')}`}>
      <text className="sl-sc-note" x={0} y={20} dominantBaseline="central">{note}</text>
      <line className="sl-sc-axis" x1={x0} y1={axisY} x2={x1} y2={axisY} />
      {ticks.map((v, i) => {
        const x = x0 + scalePos(v, domain, mode) * (x1 - x0)
        const hide = belowX.some((bx) => Math.abs(bx - x) < 70)
        return (
          <g key={i}>
            <line className="sl-sc-tick" x1={x} y1={axisY - 10} x2={x} y2={axisY + 10} />
            {!hide && <text className="sl-sc-tl" x={x} y={axisY + 40} textAnchor="middle">{formatValue(v, props.unit, prefix)}</text>}
          </g>
        )
      })}
      {props.ratio && <Ratio r={props.ratio} things={props.things} xs={xs} axisY={axisY} y={axisY + TICKS + down * laneH + 52} />}
      {props.things.map((t, i) => <Thing key={i} t={t} i={i} x={xs[i]!} axisY={axisY} laneH={laneH} placed={placed[i]!} value={texts[i]!} isNew={t.at === step.id} />)}
    </svg>
  )
}

function Thing(props: { t: ScaleThing; i: number; x: number; axisY: number; laneH: number; placed: ReturnType<typeof placeLabels>[number]; value: string; isNew: boolean }) {
  const p = clamp01(useReached(props.t.at, 0, 1, { duration: 0.6 }))
  if (p <= 0) return null
  const { placed: pl, axisY, laneH } = props
  const above = pl.side === 'above'
  const cx = (pl.x0 + pl.x1) / 2
  // the text block sits at the axis end of its lane: name, then value
  const base = above ? axisY - 46 - pl.lane * laneH : axisY + 66 + pl.lane * laneH
  const nameY = above ? base - VALUE - 22 : base
  const valY = above ? base - 2 : base + LABEL + 12
  const leadEnd = above ? base + 6 : base - 6
  const rise = (1 - p) * 14 * (above ? 1 : -1)
  const colour = props.isNew ? 'var(--color-accent)' : 'var(--color-fg)'
  return (
    <g opacity={p} transform={`translate(0 ${rise})`}>
      <line className="sl-sc-lead" x1={props.x} y1={axisY} x2={props.x} y2={leadEnd} stroke={colour} />
      <circle className="sl-sc-dot" cx={props.x} cy={axisY} r={DOT} fill={colour} />
      <text className="sl-sc-name" x={cx} y={nameY} textAnchor="middle" dominantBaseline={above ? 'auto' : 'hanging'}>{props.t.name}</text>
      <text className="sl-sc-val" x={cx} y={valY} textAnchor="middle" dominantBaseline={above ? 'auto' : 'hanging'}>{props.value}</text>
    </g>
  )
}

function Ratio(props: { r: NonNullable<ScaleProps['ratio']>; things: ScaleThing[]; xs: number[]; axisY: number; y: number }) {
  const p = clamp01(useReached(props.r.at, 0, 1, { duration: 0.9, ease: 'power2.inOut' }))
  if (p <= 0) return null
  const a = props.things.findIndex((t) => t.name === props.r.from), b = props.things.findIndex((t) => t.name === props.r.to)
  const xa = props.xs[a]!, xb = props.xs[b]!
  const ratio = ratioOf(props.things, props.r.from, props.r.to)
  return (
    <g>
      <line className="sl-sc-span" x1={xa} y1={props.axisY} x2={xa + (xb - xa) * p} y2={props.axisY} />
      <text className="sl-sc-ratio" x={(xa + xb) / 2} y={props.y} textAnchor="middle" opacity={p}>{`${props.r.to} \u00f7 ${props.r.from} = ${formatRatio(ratio)}`}</text>
    </g>
  )
}
