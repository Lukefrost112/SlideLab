import { FitBox } from '../components/chart/FitBox.tsx'
import { Axes, makeFrame, pathOf } from './plotKit.tsx'
import { seqColor } from '../live/ramp.ts'
import { slab, BIOT_LIMIT } from './biot.ts'
import type { SlabInput } from './biot.ts'

// A cell (or plate) in section with both faces cooled, the exact steady temperature across it, the Biot number Bi = h L / k (L = HALF the thickness),
// and the verdict: under 0.1 one temperature describes the cell, above it the rise inside the cell is too large a share of the total to ignore. It says nothing about how hot the cell is: strong cooling raises Bi and lowers every temperature.

export interface BiotCheckProps extends SlabInput {
  /** The temperature range of the colours and of the vertical axis, degC. Default: fitted to this profile, from just under the fluid to just over the middle, so the shape of the profile always shows (read the axis, it changes). */
  scale?: [number, number]
  /** Name of the cooling shown beside the faces, e.g. `air`, `liquid`. Default none. */
  cooling?: string
  width?: number
  height?: number
  title?: string
}

export function BiotCheck(props: BiotCheckProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

function Svg(props: BiotCheckProps & { width: number; height: number }) {
  const { width, height } = props
  const r = slab({ halfThicknessMm: props.halfThicknessMm, k: props.k, h: props.h, qGen: props.qGen, fluidC: props.fluidC })
  const L = props.halfThicknessMm
  const span = Math.max(r.midC - props.fluidC, 1e-6)
  const scale = props.scale ?? [props.fluidC, props.fluidC + span]
  const axisY: [number, number] = props.scale ?? [props.fluidC - 0.28 * span, props.fluidC + 1.1 * span]
  const barTop = 74, barH = Math.max(90, Math.min(150, height * 0.2))
  const f = makeFrame(width, height, [-L, L], axisY, { top: barTop + barH + 78, bottom: 100, right: 150 })
  const full: [number, number][] = [...r.profile.slice(1).reverse().map(([x, t]) => [-x, t] as [number, number]), ...r.profile]
  const Tat = (x: number) => { const i = Math.min(r.profile.length - 1, Math.round((Math.abs(x) / L) * (r.profile.length - 1))); return r.profile[i]![1] }
  const strips = 60
  const good = r.verdict === 'uniform'
  const color = (T: number) => seqColor(Math.max(0, Math.min(1, (T - scale[0]) / (scale[1] - scale[0]))))
  const x0 = f.left, x1 = f.left + f.w
  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? `Temperature across a cooled cell: Bi ${r.Bi.toFixed(2)}`}>
      <text className="cy-text" x={x0} y={36} style={{ fill: good ? 'var(--color-accent-2)' : 'var(--color-accent)', fontSize: 34 }}>
        {`Bi = ${r.Bi < 0.1 ? r.Bi.toFixed(3) : r.Bi.toFixed(2)}  ${good ? `under ${BIOT_LIMIT}: one temperature is good enough` : `over ${BIOT_LIMIT}: one temperature is not enough`}`}
      </text>
      {Array.from({ length: strips }, (_, i) => {
        const x = -L + ((2 * L) * (i + 0.5)) / strips
        return <rect key={i} x={x0 + (f.w * i) / strips - 0.5} y={barTop} width={f.w / strips + 1} height={barH} style={{ fill: color(Tat(x)) }} />
      })}
      <rect x={x0} y={barTop} width={f.w} height={barH} rx={6} style={{ fill: 'none', stroke: 'var(--cy-metal)', strokeWidth: 5 }} />
      {props.cooling && <text className="cy-text cy-halo" x={x0 - 14} y={barTop + barH / 2 + 10} textAnchor="end">{props.cooling}</text>}
      {props.cooling && <text className="cy-text cy-halo" x={x1 + 14} y={barTop + barH / 2 + 10} textAnchor="start">{props.cooling}</text>}
      <text className="cy-text" x={(x0 + x1) / 2} y={barTop + barH + 38} textAnchor="middle" style={{ fill: 'var(--color-muted)' }}>the cell, cut across</text>
      <Axes f={f} xLabel="Across the cell" xUnit="mm" yLabel="Temperature" yUnit="°C" xTicks={[-L, 0, L]} />
      <line x1={f.left} x2={f.left + f.w} y1={f.sy(props.fluidC)} y2={f.sy(props.fluidC)} style={{ stroke: 'var(--series-1)', strokeWidth: 4, strokeDasharray: '12 10' }} />
      <text className="cy-text cy-halo" x={f.left + f.w / 2} y={f.sy(props.fluidC) + 38} textAnchor="middle" style={{ fill: 'color-mix(in srgb, var(--series-1) 55%, var(--color-fg))' }}>coolant</text>
      <path d={pathOf(f, full)} style={{ fill: 'none', stroke: 'var(--color-accent)', strokeWidth: 7, strokeLinecap: 'round' }} />
      <circle cx={f.sx(0)} cy={f.sy(r.midC)} r={11} style={{ fill: 'var(--color-accent)', stroke: 'var(--color-bg)', strokeWidth: 3 }} />
    </svg>
  )
}
