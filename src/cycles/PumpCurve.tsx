import { FitBox } from '../components/chart/FitBox.tsx'
import { linearTicks, makeScale } from '../components/chart/scales.ts'
import { pumpCurve } from './pumpCurve.ts'
import type { PumpCurveInput } from './pumpCurve.ts'

// Pump curve (pressure falls as flow rises) against the channel's curve (pressure drop rises with the square of the flow), the point where they meet,
// and the flow asked for with the rectangle flow x pressure drop: its area is the hydraulic power, so doubling the flow makes it eight times as big.

export interface PumpCurveProps extends PumpCurveInput {
  /** Draw the same rectangle at twice the flow, dashed (when it fits in the window). Default false. */
  doubled?: boolean
  /** Fixed axis ranges, L/min and kPa. Default: flow 0 to the pump's maximum, pressure 0 to the pump's shut-off pressure. Fix them when a slider moves the curves. */
  domain?: { x?: [number, number]; y?: [number, number] }
  width?: number
  height?: number
  title?: string
}

export function PumpCurve(props: PumpCurveProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

function Svg(props: PumpCurveProps & { width: number; height: number }) {
  const { width, height } = props
  const c = pumpCurve(props)
  const dx = props.domain?.x ?? [0, Math.ceil(c.input.maxFlow / 10) * 10]
  const dy = props.domain?.y ?? [0, Math.ceil(c.input.shutoffKPa / 20) * 20]
  const left = 130, top = 64, right = 44, bottom = 108
  const w = width - left - right, h = height - top - bottom
  const sx = makeScale('linear', dx, [left, left + w]), sy = makeScale('linear', dy, [top + h, top])
  const path = (pts: readonly (readonly [number, number])[]) => pts.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`).join('')
  const xTicks = linearTicks(dx[0], dx[1], 5), yTicks = linearTicks(dy[0], dy[1], 5)
  const fmt = (v: number) => String(Number(v.toFixed(1)))
  const f = c.atFlow
  const rect = (q: number, d: number, cls: string) => <rect className={cls} x={sx(0)} y={sy(d)} width={sx(q) - sx(0)} height={sy(0) - sy(d)} />
  const cid = 'pc' + Math.round(width) + Math.round(height)
  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `Pump curve and channel curve with the operating point at ${c.operating.flow.toFixed(0)} litres per minute`}>
      <defs><clipPath id={cid}><rect x={left} y={top - 10} width={w + 10} height={h + 10} /></clipPath></defs>
      {yTicks.map((t) => <line key={`gy${t}`} className="cy-grid" x1={left} x2={left + w} y1={sy(t)} y2={sy(t)} />)}
      {xTicks.map((t) => <line key={`gx${t}`} className="cy-grid" x1={sx(t)} x2={sx(t)} y1={top} y2={top + h} />)}
      <g clipPath={`url(#${cid})`}>
        {props.doubled && <rect x={sx(0)} y={sy(4 * f.drop)} width={sx(2 * f.flow) - sx(0)} height={sy(0) - sy(4 * f.drop)} style={{ fill: 'none', stroke: 'var(--color-accent-2)', strokeWidth: 4, strokeDasharray: '14 10' }} />}
        {rect(f.flow, f.drop, 'cy-cycle-fill')}
        <path d={path(c.pump)} style={{ fill: 'none', stroke: 'var(--series-1)', strokeWidth: 7, strokeLinecap: 'round' }} />
        <path d={path(c.system)} style={{ fill: 'none', stroke: 'var(--series-2)', strokeWidth: 7, strokeLinecap: 'round' }} />
      </g>
      <line className="cy-axis" x1={left} x2={left + w} y1={top + h} y2={top + h} />
      <line className="cy-axis" x1={left} x2={left} y1={top} y2={top + h} />
      {yTicks.map((t) => <text key={`ty${t}`} className="cy-tick" x={left - 16} y={Math.min(sy(t), top + h - 24)} textAnchor="end" dominantBaseline="central">{fmt(t)}</text>)}
      {xTicks.filter((t) => t > dx[0]).map((t) => <text key={`tx${t}`} className="cy-tick" x={sx(t)} y={top + h + 40} textAnchor="middle">{fmt(t)}</text>)}
      <text className="cy-label" x={left} y={34}>Pressure<tspan className="cy-unit">{'  kPa'}</tspan></text>
      <text className="cy-label" x={left + w} y={top + h + 96} textAnchor="end">Flow<tspan className="cy-unit">{'  L/min'}</tspan></text>
      <text className="cy-text cy-halo" x={sx(c.input.maxFlow * 0.04)} y={sy(c.input.shutoffKPa) + 40} style={{ fill: 'var(--series-1)' }}>Pump</text>
      <text className="cy-text cy-halo" x={sx(Math.min(dx[1] * 0.98, Math.sqrt((0.3 * dy[1]) / c.k))) + 24} y={sy(0.3 * dy[1]) + 8} style={{ fill: 'var(--series-2)' }}>Channel</text>
      <line className="cy-guide" x1={sx(f.flow)} x2={sx(f.flow)} y1={sy(f.drop)} y2={sy(0)} />
      <circle cx={sx(f.flow)} cy={sy(f.drop)} r={11} style={{ fill: 'var(--color-accent)', stroke: 'var(--color-bg)', strokeWidth: 3 }} />
      <circle cx={sx(c.operating.flow)} cy={sy(c.operating.drop)} r={15} className="cy-point" />
      <text className="cy-text cy-halo" x={sx(c.operating.flow) + 26} y={sy(c.operating.drop) - 18}>they meet here</text>
    </svg>
  )
}
