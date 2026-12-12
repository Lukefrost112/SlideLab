import type { CSSProperties } from 'react'
import { formatNumber } from './format.ts'
import { RAMP_GRADIENT, rampColor, rampFraction } from './ramp.ts'

export interface HeatCellsProps {
  /** One temperature per cell, in degC. */
  values: readonly number[]
  /** The temperatures at the two ends of the colour scale. Fixed, so a colour means the same temperature all through the talk. Default [20, 60]. */
  domain?: [number, number]
  /** Cells at or above this get a red frame and a mark: a temperature limit. */
  limit?: number
  unit?: string
  /** Say what the row is: "Cells along the cooling channel". */
  label?: string
  /** Show the numbers under the cells. Default true. */
  numbers?: boolean
  /** Show the colour scale. Default true. */
  legend?: boolean
}

/**
 * A row of cells coloured by temperature with the theme's sequential ramp. The colour is only ever a temperature.
 * Numbers go under the cells, not on them: a cell can be any colour of the ramp and text would fail contrast on some.
 */
export function HeatCells(props: HeatCellsProps) {
  const [lo, hi] = props.domain ?? [20, 60]
  const unit = props.unit ?? '°C'
  const show = props.numbers !== false
  return (
    <div className="sl-heat" data-live-cells>
      <div className="sl-heat-row" style={{ '--n': props.values.length } as CSSProperties} role="img" aria-label={props.label ?? 'Temperature of each cell'}>
        {props.values.map((v, i) => {
          const hot = props.limit !== undefined && v >= props.limit
          return (
            <div key={i} className="sl-heat-cell" data-over={hot || undefined}>
              <div className="sl-heat-swatch" style={{ background: rampColor(rampFraction(v, [lo, hi])) }} />
              {show && <div className="sl-heat-num sl-num">{formatNumber(v, { decimals: 0 })}</div>}
            </div>
          )
        })}
      </div>
      {props.legend !== false && (
        <div className="sl-heat-legend">
          <span className="sl-num">{formatNumber(lo, { decimals: 0 })}</span>
          <div className="sl-heat-scale" style={{ background: RAMP_GRADIENT }} />
          <span className="sl-num">{formatNumber(hi, { decimals: 0 })}</span>
          <span className="sl-heat-unit">{unit}{props.limit !== undefined ? ` · red frame: ${formatNumber(props.limit, { decimals: 0 })} ${unit} or more` : ''}</span>
        </div>
      )}
    </div>
  )
}
