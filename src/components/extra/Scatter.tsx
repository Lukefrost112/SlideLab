import { Line, paint, Plot, Points, usePlot, xAt } from '../chart/Plot.tsx'
import type { AxisProps, XValue } from '../chart/Plot.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { linearFit, placeGroupTags } from './scatter.ts'

export interface ScatterSeries {
  /** Name of the group, written above it. */
  label: string
  /** `[x, y]`, or `[x, y, size]` to make the area of the dot follow a third quantity. */
  data: ([number, number] | [number, number, number])[]
  /** Theme role, `series-N` or any CSS colour. Default: the next colour in the theme's fixed order. */
  color?: string
  /** Draw the least-squares line through this group. */
  trend?: boolean
  /** Step at which the group appears. */
  at?: string
  /** Text next to each dot, from the same index. Name a few, not all. */
  names?: string[]
}
export interface ScatterProps {
  /** One to four groups. */
  series: ScatterSeries[]
  x?: AxisProps
  y?: AxisProps
  /** Radius of a dot in pixels. Default 13. */
  size?: number
  width?: number
  height?: number
  /** One sentence for screen readers: what the chart shows. */
  title?: string
}

/** Dots on two axes, with the same axes, colours and direct labels as `Plot`. Groups are named above themselves, not in a legend. */
export function Scatter(props: ScatterProps) {
  const n = props.series.length
  if (n < 1 || n > 4) throw new Error(`<Scatter> takes 1 to 4 groups, got ${n}. More colours cannot be told apart: fold the small ones into "Other", or draw one chart per group.`)
  props.series.forEach((s, i) => {
    if (s.data.length === 0) throw new Error(`<Scatter> group ${i} ("${s.label}") has no points`)
    s.data.forEach((p, k) => {
      if (!p.every((v) => Number.isFinite(v))) throw new Error(`<Scatter> group "${s.label}", point ${k} is [${p.join(', ')}]; every value must be a finite number`)
    })
    if (s.names && s.names.length > s.data.length) throw new Error(`<Scatter> group "${s.label}" has ${s.names.length} names for ${s.data.length} points`)
    if (s.trend && (props.x?.scale === 'log' || props.y?.scale === 'log')) throw new Error('<Scatter> a trend line is fitted on linear axes; leave trend off for a log axis')
  })
  const colour = (s: ScatterSeries, i: number) => s.color ?? `series-${(i % 6) + 1}`
  return (
    <Plot x={props.x} y={props.y} width={props.width} height={props.height} title={props.title}>
      {props.series.map((s, i) => (
        <Points key={`p${i}`} data={s.data} color={colour(s, i)} size={props.size ?? 13} names={s.names} at={s.at} />
      ))}
      {props.series.map((s, i) => {
        if (!s.trend) return null
        const xs = s.data.map((p) => p[0])
        const fit = linearFit(s.data.map((p) => [p[0], p[1]] as [number, number]))
        const x0 = Math.min(...xs), x1 = Math.max(...xs)
        return <Line key={`t${i}`} data={[[x0, fit.intercept + fit.slope * x0], [x1, fit.intercept + fit.slope * x1]]} color={colour(s, i)} dashed endDot={false} at={s.at} />
      })}
      <Tags series={props.series} colour={colour} />
    </Plot>
  )
}
Scatter.displayName = 'Scatter'

function Tags(props: { series: ScatterSeries[]; colour: (s: ScatterSeries, i: number) => string }) {
  const g = usePlot('Scatter')
  const anchors = props.series.map((s) => {
    const px = s.data.map((p) => [xAt(g, p[0] as XValue), g.sy(p[1])] as const)
    const top = px.reduce((a, b) => (b[1] < a[1] ? b : a))
    return { x: Math.min(Math.max(top[0], g.left + 70), g.left + g.w - 70), y: Math.max(top[1], g.top + 60) }
  })
  const widths = props.series.map((s) => s.label.length * 17 + 44)
  const ys = placeGroupTags(anchors, widths, 40, 34)
  return (
    <g>
      {props.series.map((s, i) => <Tag key={i} s={s} colour={paint(props.colour(s, i), i)} x={anchors[i]!.x} y={Math.max(ys[i]!, g.top + 16)} width={widths[i]!} />)}
    </g>
  )
}
Tags.plotKind = 'Note'

function Tag(props: { s: ScatterSeries; colour: string; x: number; y: number; width: number }) {
  const p = useReached(props.s.at, 0, 1, { duration: 0.6 })
  return (
    <g opacity={clamp01((p - 0.4) * 2.5)}>
      <circle className="sl-point" cx={props.x - props.width / 2 + 10} cy={props.y} r={10} fill={props.colour} />
      <text className="sl-direct sl-halo" x={props.x - props.width / 2 + 32} y={props.y} dominantBaseline="central">{props.s.label}</text>
    </g>
  )
}
