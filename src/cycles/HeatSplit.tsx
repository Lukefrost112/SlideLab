import { FitBox } from '../components/chart/FitBox.tsx'
import { Axes, makeFrame, pathOf } from './plotKit.tsx'
import { heatSplit, heatSplitCurve } from './heatSplit.ts'
import type { Direction, HeatSplitInput } from './heatSplit.ts'

// Heat made in a cell against charging or discharging speed, in two parts: resistance (I2R, always above zero) and reaction (entropy term, changes
// sign with the direction of the current). Sign convention: heat made is above the axis, heat taken in is below it. The reaction part is stacked
// on the resistance part when it makes heat, and hangs below the axis when it takes heat in; the dashed line is the sum.

export interface HeatSplitProps extends Omit<HeatSplitInput, 'cRate' | 'direction'> {
  /** `charge` or `discharge`. Per step is done by the slide (a model input or a prop per step). */
  direction: Direction
  /** The speed at which the marker stands, in C. Omit for no marker. */
  cRate?: number
  /** Fixed axis ranges, C and W. Default: 0 to 3 C and a window that holds both directions. */
  domain?: { x?: [number, number]; y?: [number, number] }
  width?: number
  height?: number
  title?: string
}

export function HeatSplit(props: HeatSplitProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

function Svg(props: HeatSplitProps & { width: number; height: number }) {
  const { width, height, direction } = props
  const base = { capacityAh: props.capacityAh, resistanceMOhm: props.resistanceMOhm, dUdTmVK: props.dUdTmVK, tempC: props.tempC, direction }
  const dx = props.domain?.x ?? [0, 3]
  const curve = heatSplitCurve(base, dx[1])
  const top = Math.max(...heatSplitCurve({ ...base, direction: 'discharge' }, dx[1], 6).map((p) => p.total))
  const bottom = Math.min(...heatSplitCurve({ ...base, direction: 'charge' }, dx[1], 6).map((p) => p.reaction))
  const dy = props.domain?.y ?? [Math.floor((bottom * 1.3) / 5) * 5, Math.ceil((top * 1.1) / 5) * 5]
  const f = makeFrame(width, height, dx, dy)
  const resist = curve.map((p) => [p.c, p.resistive] as [number, number])
  const stackTop = curve.map((p) => [p.c, p.resistive + Math.max(0, p.reaction)] as [number, number])
  const below = curve.map((p) => [p.c, Math.min(0, p.reaction)] as [number, number])
  const area = (upper: [number, number][], lower: [number, number][]) => pathOf(f, upper) + pathOf(f, [...lower].reverse()).replace('M', 'L') + 'Z'
  const zero = curve.map((p) => [p.c, 0] as [number, number])
  const total = curve.map((p) => [p.c, p.total] as [number, number])
  const mk = props.cRate !== undefined ? heatSplit({ ...base, cRate: props.cRate }) : undefined
  const cross = heatSplit({ ...base, cRate: 1 }).crossoverC
  const cid = 'hs' + Math.round(width) + Math.round(height)
  const reactionMakes = curve.at(-1)!.reaction > 0
  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `Heat made in a cell against ${direction} speed, split into a resistance part and a reaction part`}>
      <defs><clipPath id={cid}><rect x={f.left} y={f.top - 10} width={f.w + 10} height={f.h + 20} /></clipPath></defs>
      <Axes f={f} xLabel="Speed" xUnit="C" yLabel="Heat in the cell" yUnit="W" skipXZero />
      <g clipPath={`url(#${cid})`}>
        <path d={area(resist, zero)} style={{ fill: 'var(--series-2)', opacity: 0.85 }} />
        {reactionMakes && <path d={area(stackTop, resist)} style={{ fill: 'var(--series-1)', opacity: 0.9 }} />}
        {!reactionMakes && <path d={area(zero, below)} style={{ fill: 'var(--series-1)', opacity: 0.9 }} />}
        <path d={pathOf(f, total)} style={{ fill: 'none', stroke: 'var(--color-fg)', strokeWidth: 4, strokeDasharray: '14 10' }} />
        <line x1={f.left} x2={f.left + f.w} y1={f.sy(0)} y2={f.sy(0)} style={{ stroke: 'var(--color-fg)', strokeWidth: 3 }} />
      </g>
      {cross < dx[1] && <line className="cy-guide" x1={f.sx(cross)} x2={f.sx(cross)} y1={f.top} y2={f.top + f.h} />}
      {cross < dx[1] && <text className="cy-text cy-halo" x={f.sx(cross) + 24} y={f.top + 34}>{`equal at ${cross.toFixed(1)} C`}</text>}
      {[['Resistance, I²R', 'var(--series-2)'], [reactionMakes ? 'Reaction, entropy term' : 'Reaction, entropy term (heat taken in)', 'var(--series-1)'], ['Both together', '']].map(([name, col], k) => {
        // at the top left, clear of the curves, which climb to the right
        const x = f.left + 24 + (cross < dx[1] * 0.3 ? f.sx(cross) - f.left : 0), y = f.top + 62 + k * 42
        return (
          <g key={name}>
            {col ? <rect x={x} y={y} width={28} height={28} rx={6} style={{ fill: col }} /> : <line x1={x - 2} x2={x + 32} y1={y + 14} y2={y + 14} style={{ stroke: 'var(--color-fg)', strokeWidth: 4, strokeDasharray: '14 6' }} />}
            <text className="cy-text cy-halo" x={x + 46} y={y + 23}>{name}</text>
          </g>
        )
      })}
      {mk && (
        <g>
          <line className="cy-guide" x1={f.sx(props.cRate!)} x2={f.sx(props.cRate!)} y1={f.sy(Math.max(mk.total, 0))} y2={f.sy(0)} />
          <circle cx={f.sx(props.cRate!)} cy={f.sy(mk.total)} r={11} style={{ fill: 'var(--color-accent)', stroke: 'var(--color-bg)', strokeWidth: 3 }} />
        </g>
      )}
    </svg>
  )
}
