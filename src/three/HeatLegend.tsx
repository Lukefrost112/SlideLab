import { Reveal } from '../core/steps.ts'
import { rampCss } from './look/ramps.ts'
import type { RampSpec } from './look/ramps.ts'
import './three.css'

export interface HeatLegendProps {
  /** Same range and ramp as the state's `heat`: the legend and the model share one scale. */
  range: [number, number]
  ramp?: RampSpec
  unit?: string
  /** A title above the bar, e.g. "Cell temperature". */
  label?: string
  /** Ticks on the bar, ends included (default 5). */
  ticks?: number
  /** Height of the bar in pixels (default 360). */
  height?: number
  at?: string
  until?: string
}

/** A colour bar with numbers: real DOM text, so it is in the PDF. Place it anywhere on the slide. */
export function HeatLegend(props: HeatLegendProps) {
  const n = Math.max(2, props.ticks ?? 5)
  const [a, b] = props.range
  const values = Array.from({ length: n }, (_, i) => b - ((b - a) * i) / (n - 1))
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1))
  const body = (
    <div className="lab3d-legend-wrap" style={{ display: 'inline-block' }}>
      {props.label ? <div className="lab3d-legend-title">{props.label}{props.unit ? ` (${props.unit})` : ''}</div> : null}
      <div className="lab3d-legend" style={{ height: props.height ?? 360 }}>
        <div className="lab3d-legend-bar" style={{ background: rampCss(props.ramp ?? 'thermal', 'to top') }} />
        <div className="lab3d-legend-ticks">
          {values.map((v, i) => <span key={i}>{fmt(v)}</span>)}
        </div>
      </div>
    </div>
  )
  return props.at ? <Reveal at={props.at} until={props.until} from={{ x: 0, y: 0 }}>{body}</Reveal> : body
}
