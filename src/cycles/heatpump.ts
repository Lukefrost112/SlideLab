import { refrigeration } from './refrigeration.ts'
import type { Refrigeration } from './refrigeration.ts'

// A heat pump that warms a space from outdoor air, as a function of the outdoor temperature: the cycle behind a COP-against-weather slider.
// Leaves out: frost on the evaporator, fan and pump power, defrost, part-load behaviour. The default efficiency is a PLACEHOLDER shape, not a measurement.

export interface AirSourceOptions {
  /** Outdoor air temperature, degC. */
  outdoor: number
  /** Heat the space needs, W. The mass flow is chosen to deliver exactly this. Default 3000. */
  heat?: number
  fluid?: string
  /** Condensing temperature, degC (warm supply air plus the condenser's approach). Default 50. */
  condensing?: number
  /** How much colder than the outdoor air the refrigerant evaporates, K. Default 10. */
  approach?: number
  superheat?: number
  subcooling?: number
  /** A number, or a function of the pressure ratio. Default: 0.78 - 0.03 (ratio - 2), kept between 0.5 and 0.75: it falls as the lift grows. Placeholder. */
  efficiency?: number | ((pressureRatio: number) => number)
}

/** Placeholder isentropic efficiency that falls with the pressure ratio. */
export const placeholderEfficiency = (ratio: number): number => Math.min(0.75, Math.max(0.5, 0.78 - 0.03 * (ratio - 2)))

export function airSourceHeatPump(o: AirSourceOptions): Refrigeration {
  const base = { fluid: o.fluid ?? 'R1234yf', evaporating: o.outdoor - (o.approach ?? 10), condensing: o.condensing ?? 50, superheat: o.superheat, subcooling: o.subcooling }
  const eff = o.efficiency ?? placeholderEfficiency
  const ratio = refrigeration({ ...base, efficiency: 0.7 }).pressureRatio
  const efficiency = typeof eff === 'function' ? eff(ratio) : eff
  const unit = refrigeration({ ...base, efficiency, massFlow: 0.01 })
  return refrigeration({ ...base, efficiency, massFlow: (0.01 * (o.heat ?? 3000)) / unit.qCond })
}
