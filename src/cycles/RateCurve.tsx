import { FitBox } from '../components/chart/FitBox.tsx'
import { Axes, makeFrame, pathOf } from './plotKit.tsx'
import { arrhenius, arrheniusCurve } from './arrhenius.ts'
import type { ArrheniusInput } from './arrhenius.ts'

// How fast a cell ages against its temperature, relative to the reference (25 degC): the Arrhenius model, drawn with the activation energy you give it.
// It shows ageing by heat only; the band at the cold end says that cold has its own damage, which this curve does not show.

export interface RateCurveProps extends Omit<ArrheniusInput, 'tempC'> {
  /** Where the marker stands, degC. Omit for no marker. */
  tempC?: number
  /** Fixed ranges, degC and relative rate. Default 0 to 60 degC, 0 to 10. */
  domain?: { x?: [number, number]; y?: [number, number] }
  /** Below this temperature the band "cold has its own damage" is drawn, degC. Default 10. Set to -100 to leave it out. */
  coldBelow?: number
  width?: number
  height?: number
  title?: string
}

export function RateCurve(props: RateCurveProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Svg {...props} width={w} height={h} />}</FitBox>
}

function Svg(props: RateCurveProps & { width: number; height: number }) {
  const { width, height } = props
  const dx = props.domain?.x ?? [0, 60], dy = props.domain?.y ?? [0, 10]
  const f = makeFrame(width, height, dx, dy)
  const base = { eaKJ: props.eaKJ, refC: props.refC, lifeAtRefYears: props.lifeAtRefYears }
  const ref = props.refC ?? 25
  const cold = props.coldBelow ?? 10
  const mk = props.tempC !== undefined ? arrhenius({ ...base, tempC: props.tempC }) : undefined
  const cid = 'rc' + Math.round(width) + Math.round(height)
  return (
    <svg className="cy-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? 'Ageing rate against temperature, relative to 25 degrees: a curve that rises faster and faster'}>
      <defs>
        <clipPath id={cid}><rect x={f.left} y={f.top - 10} width={f.w + 10} height={f.h + 10} /></clipPath>
        <pattern id={`${cid}p`} width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="22" fill="none" /><line x1="0" y1="0" x2="0" y2="22" style={{ stroke: 'var(--color-muted)', strokeWidth: 3, opacity: 0.45 }} /></pattern>
      </defs>
      <Axes f={f} xLabel="Cell temperature" xUnit="°C" yLabel="Ageing rate, compared with 25 °C" yUnit="x" />
      {cold > dx[0] && (
        <g>
          <rect x={f.sx(dx[0])} y={f.top} width={f.sx(Math.min(cold, dx[1])) - f.sx(dx[0])} height={f.h} style={{ fill: `url(#${cid}p)` }} />
          <text className="cy-text cy-halo" x={f.sx(dx[0]) + 14} y={f.top + 42} style={{ fill: 'var(--color-fg)' }}>Cold has its</text>
          <text className="cy-text cy-halo" x={f.sx(dx[0]) + 14} y={f.top + 78} style={{ fill: 'var(--color-fg)' }}>own damage</text>
          <text className="cy-text cy-halo" x={f.sx(dx[0]) + 14} y={f.top + 114} style={{ fill: 'var(--color-fg)' }}>not shown</text>
        </g>
      )}
      <g clipPath={`url(#${cid})`}>
        <line x1={f.left} x2={f.left + f.w} y1={f.sy(1)} y2={f.sy(1)} style={{ stroke: 'var(--color-muted)', strokeWidth: 3, strokeDasharray: '12 10' }} />
        <path d={pathOf(f, arrheniusCurve(base, dx[0], dx[1]))} style={{ fill: 'none', stroke: 'var(--color-accent)', strokeWidth: 7, strokeLinecap: 'round' }} />
      </g>
      <text className="cy-text cy-halo" x={f.sx(ref) + 16} y={f.sy(1) + 40} style={{ fill: 'var(--color-muted)' }}>{`${ref} °C = 1`}</text>
      {mk && props.tempC! >= dx[0] && props.tempC! <= dx[1] && (
        <g>
          <line className="cy-guide" x1={f.sx(props.tempC!)} x2={f.sx(props.tempC!)} y1={f.sy(Math.min(mk.rate, dy[1]))} y2={f.sy(0)} />
          <circle cx={f.sx(props.tempC!)} cy={f.sy(Math.min(mk.rate, dy[1]))} r={13} style={{ fill: 'var(--color-fg)', stroke: 'var(--color-bg)', strokeWidth: 3 }} />
        </g>
      )}
    </svg>
  )
}
