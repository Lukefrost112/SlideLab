import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { paint } from '../chart/Plot.tsx'
import { useByStep, useStepIds } from '../util.ts'
import { bandAt, labelFits, polar, ringPath, valueAngle, validateGauge } from './gauge.ts'

export interface GaugeBand {
  from: number
  to: number
  /** Short name, written inside the band: `Ideal`. */
  label: string
  /** Theme role, `series-N` or any CSS colour. Default: along the theme's diverging colours, cool to warm. */
  color?: string
}
export interface GaugeProps {
  /** Where the needle points at each step; it swings to the new value and stays there between steps that do not mention it. */
  value: Record<string, number>
  /** Bands along the rim, low to high, touching; they also set the range of the dial. */
  bands?: GaugeBand[]
  /** The range when there are no bands. */
  min?: number
  max?: number
  /** A line across the rim, named under the number. */
  target?: number
  targetLabel?: string
  /** Written after the numbers: `°C`. */
  unit?: string
  /** Digits after the point in the number. Default 0. */
  decimals?: number
  /** Short description for screen readers. */
  title?: string
  width?: number
  height?: number
}

/** Diverging steps for 1 to 6 bands, cool to warm, never the neutral middle step (it would vanish into the page). */
const DEFAULT_STEPS: Record<number, number[]> = { 1: [6], 2: [2, 6], 3: [2, 5, 7], 4: [1, 3, 6, 7], 5: [1, 2, 5, 6, 7], 6: [1, 2, 3, 5, 6, 7] }
const num = (v: number, d: number) => v.toFixed(d).replace(/^-0(\.0+)?$/, '0$1')

export function Gauge(props: GaugeProps) {
  validateGauge({ min: props.min, max: props.max, bands: props.bands, target: props.target, values: props.value })
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function pickLatest(map: Record<string, number>, ids: string[], index: number): number | undefined {
  let best: number | undefined
  let at = -1
  for (const [k, v] of Object.entries(map)) {
    const i = ids.indexOf(k)
    if (i >= 0 && i <= index && i > at) { best = v; at = i }
  }
  return best
}

function Body(props: GaugeProps & { width: number; height: number }) {
  const { width: W, height: H } = props
  const step = useStep()
  const ids = useStepIds()
  const domain = validateGauge({ min: props.min, max: props.max, bands: props.bands, target: props.target, values: props.value })
  const bands = props.bands
  const dec = props.decimals ?? 0
  const unit = props.unit ? ` ${props.unit}` : ''
  const R = Math.max(80, Math.min((H - 176) / 1.5, (W - 300) / 2))
  const T = R * 0.26
  const cx = W / 2
  const cy = 50 + R
  const first = Math.min(...Object.keys(props.value).map((k) => ids.indexOf(k)).filter((i) => i >= 0))
  const cur = pickLatest(props.value, ids, step.index)
  // the needle rests at the low end until the first step that gives a value; it swings with an ease that settles without overshoot
  const v = useByStep({ [step.id]: cur === undefined ? domain[0] : cur }, { duration: 1.2, ease: 'power2.out' })
  const angle = valueAngle(Math.min(domain[1], Math.max(domain[0], v)), domain)
  const active = step.index >= first && bands ? bandAt(bands, Math.min(domain[1], Math.max(domain[0], v))) : -1
  const settled = cur !== undefined ? bandAt(bands, cur) : -1
  const fills = bands ? bands.map((b, i) => paint(b.color ?? `var(--div-${DEFAULT_STEPS[bands.length]![i]})`, i)) : [paint('series-1', 0)]
  const r1 = R, r0 = R - T
  const tip = polar(cx, cy, r0 - 6, angle), tail = { x: cx, y: cy }
  const spans = bands ? bands.map((b) => [valueAngle(b.from, domain), valueAngle(b.to, domain)] as const) : [[-120, 120] as const]
  const edges = bands ? [bands[0]!.from, ...bands.map((b) => b.to)] : [domain[0], domain[1]]
  const tgt = props.target !== undefined ? valueAngle(props.target, domain) : undefined
  const showValue = step.index >= first && cur !== undefined
  const labelSize = 30
  return (
    <svg className="sl-gg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title ?? 'Gauge'}>
      {spans.map(([a0, a1], i) => (
        <path key={`b${i}`} d={ringPath(cx, cy, r0, r1, a0 + 0.6, a1 - 0.6)} fill={fills[i]!} opacity={active < 0 || i === active ? 1 : 0.5} />
      ))}
      {bands && bands.map((b, i) => {
        const [a0, a1] = spans[i]!
        if (!labelFits(b.label.length, labelSize, r1 + 30, a1 - a0)) throw new Error(`<Gauge> the band "${b.label}" is too long for its place on the dial; shorten it, or widen the band`)
        const am = (a0 + a1) / 2
        const p = polar(cx, cy, r1 + 22, am)
        const s = Math.sin((am * Math.PI) / 180), c = Math.cos((am * Math.PI) / 180)
        return <text key={`l${i}`} className="sl-gg-band" x={p.x} y={p.y} textAnchor={s > 0.3 ? 'start' : s < -0.3 ? 'end' : 'middle'} dominantBaseline={c > 0.3 ? 'auto' : 'central'}>{b.label}</text>
      })}
      {edges.map((e, i) => {
        const a = valueAngle(e, domain)
        const p = polar(cx, cy, r1 + 14, a)
        const s = Math.sin((a * Math.PI) / 180)
        return <text key={`t${i}`} className="sl-gg-tick" x={p.x} y={p.y} textAnchor={s > 0.3 ? 'start' : s < -0.3 ? 'end' : 'middle'} dominantBaseline={Math.cos((a * Math.PI) / 180) > 0.3 ? 'auto' : 'central'}>{num(e, Math.max(0, dec))}</text>
      })}
      {tgt !== undefined && (() => {
        const a = polar(cx, cy, r0 - 10, tgt), b = polar(cx, cy, r1 + 10, tgt)
        return <line className="sl-gg-target" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
      })()}
      {step.index >= first && (
        <g>
          <line className="sl-gg-needle" x1={tail.x} y1={tail.y} x2={tip.x} y2={tip.y} />
          <circle className="sl-gg-hub" cx={cx} cy={cy} r={14} />
        </g>
      )}
      {showValue && (
        <text className="sl-gg-value" x={cx} y={cy + R * 0.5 + 34} textAnchor="middle" fontSize={R * 0.26}>{num(v, dec)}<tspan className="sl-gg-unit" dx="8">{props.unit ?? ''}</tspan></text>
      )}
      {showValue && (settled >= 0 || tgt !== undefined) && (
        <text className="sl-gg-sub" x={cx} y={cy + R * 0.5 + 34 + 78} textAnchor="middle">
          {settled >= 0 ? bands![settled]!.label : ''}
          {tgt !== undefined ? `${settled >= 0 ? ' · ' : ''}${props.targetLabel ?? 'target'} ${num(props.target!, dec)}${unit}` : ''}
        </text>
      )}
    </svg>
  )
}
