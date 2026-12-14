import { FitBox } from '../components/chart/FitBox.tsx'
import { Axes, makeFrame } from '../cycles/plotKit.tsx'
import { formatNumber } from './format.ts'
import { seqColor } from './ramp.ts'
import type { SpreadRun } from './spread.ts'
import './spread.css'

// A pack of cells coloured by temperature, from a SpreadRun: cells as circles on the sequential ramp, a star and a thick ring on every cell that has gone
// into runaway (so the mark does not depend on colour), barriers as walls between neighbours (thicker = better), the cooling plate as a strip.
// The colour scale is fixed and runs by the square root of the temperature above the low end: 100 degC (a warm cell) and 700 degC (a burning one) both show.

export interface CellSpreadProps {
  run: SpreadRun
  /** Seconds after the first cell went into runaway. */
  time: number
  /** Temperatures at the ends of the colour scale, degC. Default [25, 700]. */
  domain?: [number, number]
  /** Say what the picture is, for screen readers. */
  label?: string
  width?: number
  height?: number
}

const sqrtFraction = (T: number, [lo, hi]: [number, number]) => Math.sqrt(Math.min(1, Math.max(0, (T - lo) / (hi - lo))))

/** Corner points of a star with `spikes` spikes around (cx, cy). */
function starPoints(cx: number, cy: number, outer: number, inner: number, spikes = 8): string {
  return Array.from({ length: spikes * 2 }, (_, k) => {
    const a = (Math.PI * k) / spikes - Math.PI / 2
    const r = k % 2 === 0 ? outer : inner
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`
  }).join(' ')
}

export function CellSpread(props: CellSpreadProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

function Svg(props: CellSpreadProps & { width: number; height: number }) {
  const { run, width: W, height: H } = props
  const domain = props.domain ?? [25, 700]
  const p = run.params
  const g = run.geometry
  const T = run.temperatureAt(props.time)
  const t = Math.min(run.params.horizon, Math.max(0, props.time))
  const hex = p.layout === 'hex'
  const labelW = 150
  const bottom = 66 // cooling plate
  const pitch = Math.min((W - labelW - 12) / (g.width + 1), (H - bottom - 14) / (g.height + 1))
  const ox = labelW + pitch / 2, oy = 14 + pitch / 2
  const X = (i: number) => ox + g.centres[i]![0] * pitch, Y = (i: number) => oy + g.centres[i]![1] * pitch
  const packL = ox - pitch / 2, packW = (g.width + 1) * pitch, packB = 14 + (g.height + 1) * pitch
  const wall = p.barrier * 0.1 * pitch // wall thickness: a perfect barrier is a tenth of a pitch thick
  const edge = pitch * (hex ? 1 / Math.sqrt(3) : 1) // length of a wall segment: the sides of the hexagons around the cells
  const inRun = (i: number) => run.triggerTimes[i] !== null && run.triggerTimes[i]! <= t + 1e-9
  const first = p.first
  return (
    <svg className="sp-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.label ?? `Pack of ${run.cells} cells coloured by temperature, ${run.countAt(t)} in runaway`}>
      {p.barrier > 0 && g.pairs.map(([i, j]) => {
        const dx = X(j) - X(i), dy = Y(j) - Y(i), d = Math.hypot(dx, dy)
        const mx = (X(i) + X(j)) / 2, my = (Y(i) + Y(j)) / 2
        const nx = (-dy / d) * (edge / 2), ny = (dx / d) * (edge / 2)
        return <line key={`${i}-${j}`} className="sp-wall" data-barrier x1={mx - nx} y1={my - ny} x2={mx + nx} y2={my + ny} style={{ strokeWidth: wall }} />
      })}
      {T.map((v, i) => {
        const on = inRun(i)
        const r = pitch * 0.4
        return (
          <g key={i} data-cell={i} data-runaway={on || undefined}>
            <circle className="sp-cell" cx={X(i)} cy={Y(i)} r={r} data-runaway={on || undefined} style={{ fill: seqColor(sqrtFraction(v, domain)) }} />
            {on && <polygon className="sp-star" points={starPoints(X(i), Y(i), r * 0.62, r * 0.3)} />}
          </g>
        )
      })}
      <path className="sp-leader" d={`M${(X(first) - pitch * 0.4 - 8).toFixed(1)} ${Y(first).toFixed(1)}H${(X(first) - pitch * 0.4 - 30).toFixed(1)}`} />
      <text className="sp-text" x={X(first) - pitch * 0.4 - 40} y={Y(first) + 9} textAnchor="end">first cell</text>

      <rect className="sp-strip" x={packL} y={packB + 12} width={packW} height={40} rx={8} style={{ fill: seqColor(sqrtFraction(p.coolantTemperature, domain)) }} />
      <text className="sp-text" x={packL + packW / 2} y={packB + 12 + 29} textAnchor="middle">{`Cooling plate${packW < 460 ? '' : ' under every cell'}, ${formatNumber(p.coolantTemperature, { decimals: 0 })} °C`}</text>

    </svg>
  )
}

export interface SpreadLegendProps {
  run: SpreadRun
  /** The same scale as the pack it belongs to. Default [25, 700]. */
  domain?: [number, number]
  /** Numbers on the scale, degC. Default 25, 100, 200, 400, 700. */
  ticks?: number[]
  width?: number
  height?: number
}

/** The colour scale (fixed, labelled in degrees) and what the marks mean: the star, and the barrier when there is one. */
export function SpreadLegend(props: SpreadLegendProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <LegendSvg {...props} width={w} height={h} />}</FitBox>
}

function LegendSvg(props: SpreadLegendProps & { width: number; height: number }) {
  const { run, width: W, height: H } = props
  const p = run.params
  const domain = props.domain ?? [25, 700]
  const ticks = props.ticks ?? [25, 100, 200, 400, 700]
  const barX = 0, barW = W - 70, barY = 4
  const x = (v: number) => barX + barW * sqrtFraction(v, domain)
  const wall = Math.max(5, p.barrier * 12)
  return (
    <svg className="sp-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Colour scale in degrees Celsius, and what the star and the walls between cells mean">
      {Array.from({ length: 70 }, (_, k) => <rect key={k} x={barX + (barW * k) / 70 - 0.5} y={barY} width={barW / 70 + 1} height={26} style={{ fill: seqColor((k + 0.5) / 70) }} />)}
      <rect className="sp-strip" x={barX} y={barY} width={barW} height={26} rx={4} style={{ fill: 'none' }} />
      {ticks.map((v, k) => (
        <g key={v}>
          <line className="sp-tick" x1={x(v)} x2={x(v)} y1={barY + 26} y2={barY + 36} />
          <text className="sp-text sp-muted" x={Math.min(barX + barW - 4, x(v))} y={barY + 66} textAnchor={k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle'}>{formatNumber(v, { decimals: 0 })}</text>
        </g>
      ))}
      <text className="sp-text sp-muted" x={barX + barW + 14} y={barY + 22}>°C</text>

      <g transform={`translate(0 ${barY + 106})`}>
        <polygon className="sp-star" points={starPoints(22, 0, 20, 9)} />
        <text className="sp-text" x={56} y={9}>{`in runaway (from ${formatNumber(p.triggerTemperature, { decimals: 0 })} °C, once)`}</text>
      </g>
      {p.barrier > 0 && (
        <g transform={`translate(0 ${barY + 152})`}>
          <line className="sp-wall" x1={22} x2={22} y1={-16} y2={16} style={{ strokeWidth: wall }} />
          <text className="sp-text" x={56} y={9}>{`barrier: stops ${formatNumber(p.barrier * 100, { decimals: 0 })} % of the heat`}</text>
        </g>
      )}
    </svg>
  )
}

export interface SpreadCurveProps {
  run: SpreadRun
  /** Seconds after the first cell went into runaway. */
  time: number
  width?: number
  height?: number
}

/** Cells in runaway against time, drawn up to now, with a dot at the time now. */
export function SpreadCurve(props: SpreadCurveProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <CurveSvg {...props} width={w} height={h} />}</FitBox>
}

function CurveSvg(props: SpreadCurveProps & { width: number; height: number }) {
  const { run, width, height } = props
  const horizonMin = run.params.horizon / 60
  const now = Math.min(run.params.horizon, Math.max(0, props.time)) / 60
  const f = makeFrame(width, height, [0, horizonMin], [0, run.cells], { left: 80, top: 52, right: 28, bottom: 96 })
  const pts = run.countCurve().map(([t, n]) => [t / 60, n] as [number, number]).filter(([t]) => t <= now)
  const count = run.countAt(now * 60)
  pts.push([now, count])
  const d = pts.map(([a, b], i) => `${i ? 'L' : 'M'}${f.sx(a).toFixed(1)} ${f.sy(b).toFixed(1)}`).join('')
  const yTicks = [0, 20, 40].filter((v) => v <= run.cells)
  const xTicks = Array.from({ length: Math.floor(horizonMin) + 1 }, (_, i) => i)
  return (
    <svg className="sp-svg cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Cells in runaway against time: ${count} of ${run.cells} after ${now.toFixed(1)} minutes`}>
      <Axes f={f} xLabel="" yLabel="Cells in runaway" yTicks={yTicks} xTicks={xTicks} />
      <text className="sp-text sp-muted" x={f.left + f.w} y={f.top + f.h + 84} textAnchor="end">minutes after the first cell</text>
      <line className="sp-now" x1={f.sx(now)} x2={f.sx(now)} y1={f.top} y2={f.top + f.h} />
      <path className="sp-line" d={d} />
      <circle className="sp-dot" cx={f.sx(now)} cy={f.sy(count)} r={12} />
    </svg>
  )
}
