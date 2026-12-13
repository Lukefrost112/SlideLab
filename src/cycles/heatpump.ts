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

export interface CabinCoolingOptions {
  /** Outdoor air temperature, degC: the heat is thrown out into it. */
  outdoor: number
  /** Heat to take out of the cabin, W. Default 3000. */
  load?: number
  /** Cabin air temperature, degC. Default 25. */
  cabin?: number
  fluid?: string
  /** The refrigerant evaporates this far below the cabin air, K. Default 20. */
  evapApproach?: number
  /** It condenses this far above the outdoor air, K. Default 15. */
  condApproach?: number
  superheat?: number
  subcooling?: number
  /** A number, or a function of the pressure ratio. Default: the same placeholder as the heat pump. */
  efficiency?: number | ((pressureRatio: number) => number)
}

/** The same circuit run as an air conditioner: the evaporator takes `load` out of the cabin, the condenser gives it and the compressor's work to the outdoor air. */
export function cabinCooling(o: CabinCoolingOptions): Refrigeration {
  const base = { fluid: o.fluid ?? 'R1234yf', evaporating: (o.cabin ?? 25) - (o.evapApproach ?? 20), condensing: o.outdoor + (o.condApproach ?? 15), superheat: o.superheat, subcooling: o.subcooling }
  const eff = o.efficiency ?? placeholderEfficiency
  const ratio = refrigeration({ ...base, efficiency: 0.7 }).pressureRatio
  const efficiency = typeof eff === 'function' ? eff(ratio) : eff
  const unit = refrigeration({ ...base, efficiency, massFlow: 0.01 })
  return refrigeration({ ...base, efficiency, massFlow: (0.01 * (o.load ?? 3000)) / unit.qEvap })
}
