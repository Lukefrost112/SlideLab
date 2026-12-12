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
  /** About how many ticks: they are always round numbers (multiples of 1, 2, 2.5, 5 or 10 times a power of ten) inside the range (default 5). */
  ticks?: number
  /** Height of the bar in pixels (default 360). */
  height?: number
  at?: string
  until?: string
}

/** Round numbers inside [a, b], about `count` of them: the step is 1, 2, 2.5, 5 or 10 times a power of ten, the one that gives the count nearest to the one asked for. */
export function niceTicks(a: number, b: number, count: number): number[] {
  const span = b - a
  if (!(span > 0)) return [a]
  let best: number[] = [a, b]
  let bestScore = Infinity
  const k0 = Math.floor(Math.log10(span / Math.max(2, count))) - 1
  for (let k = k0; k <= k0 + 3; k++) {
    for (const m of [1, 2, 2.5, 5]) {
      const step = m * Math.pow(10, k)
      const first = Math.ceil(a / step - 1e-9)
      const out: number[] = []
      for (let i = first; i * step <= b + 1e-9; i++) out.push(Math.round(i * step * 1e6) / 1e6 + 0)
      if (out.length < 2) continue
      const score = Math.abs(out.length - count) + step * 1e-9 * -1
      if (score < bestScore - 1e-12 || (Math.abs(score - bestScore) < 1e-12 && step > 0)) { bestScore = score; best = out }
    }
  }
  return best
}

/** A colour bar with numbers: real DOM text, so it is in the PDF. Place it anywhere on the slide. */
export function HeatLegend(props: HeatLegendProps) {
  const [a, b] = props.range
  const values = niceTicks(a, b, props.ticks ?? 5)
  const fmt = (v: number) => String(Math.round(v * 100) / 100)
  const body = (
    <div className="lab3d-legend-wrap" style={{ display: 'inline-block' }}>
      {props.label ? <div className="lab3d-legend-title">{props.label}{props.unit ? ` (${props.unit})` : ''}</div> : null}
      <div className="lab3d-legend" style={{ height: props.height ?? 360 }}>
        <div className="lab3d-legend-bar" style={{ background: rampCss(props.ramp ?? 'thermal', 'to top') }} />
        <div className="lab3d-legend-ticks">
          {values.map((v) => <span key={v} style={{ bottom: `${((v - a) / (b - a)) * 100}%` }}>{fmt(v)}</span>)}
        </div>
      </div>
    </div>
  )
  return props.at ? <Reveal at={props.at} until={props.until} from={{ x: 0, y: 0 }}>{body}</Reveal> : body
}
