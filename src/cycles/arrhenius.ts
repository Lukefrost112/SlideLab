// Ageing by heat, the Arrhenius model: the rate of the ageing reactions grows with temperature as exp(-Ea / (R T)).
//   rate(T) / rate(Tref) = exp( Ea/R * (1/Tref - 1/T) ),  T in kelvin, Ea in J/mol, R = 8.314 J/(mol K)
// Life then goes as the inverse: life(T) = life(Tref) / rate ratio.
// This is a MODEL of ageing by heat only. It does not show the damage of cold (lithium plating when a cold cell is charged, higher resistance),
// of high charge state, of deep cycling, or of fast charging. One activation energy for one ageing mechanism; real cells have several.

export const GAS_CONSTANT = 8.314462618

export interface ArrheniusInput {
  /** Activation energy, kJ/mol. Default 50 (a sample value; ageing mechanisms of cells range from about 30 to 80). */
  eaKJ?: number
  /** Reference temperature, degC. Default 25. */
  refC?: number
  /** Temperature asked for, degC. */
  tempC: number
  /** Life at the reference temperature, years. Default 10 (sample). */
  lifeAtRefYears?: number
}

export interface Arrhenius {
  /** Rate relative to the reference temperature: 2 means twice as fast. */
  rate: number
  /** Life at this temperature, years. */
  lifeYears: number
}

export class ArrheniusError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ArrheniusError'
  }
}

export function arrhenius(input: ArrheniusInput): Arrhenius {
  const ea = input.eaKJ ?? 50, ref = input.refC ?? 25, life = input.lifeAtRefYears ?? 10
  if (!(ea > 0)) throw new ArrheniusError(`arrhenius: the activation energy must be above zero; got ${ea} kJ/mol`)
  if (!(life > 0)) throw new ArrheniusError(`arrhenius: the life at the reference temperature must be above zero; got ${life} years`)
  if (!(input.tempC > -273.15) || !(ref > -273.15)) throw new ArrheniusError('arrhenius: temperatures must be above -273.15 degC')
  const rate = Math.exp(((ea * 1000) / GAS_CONSTANT) * (1 / (ref + 273.15) - 1 / (input.tempC + 273.15)))
  return { rate, lifeYears: life / rate }
}

/** The rate curve between two temperatures, for drawing. */
export function arrheniusCurve(input: Omit<ArrheniusInput, 'tempC'>, from = 0, to = 60, n = 60): [number, number][] {
  return Array.from({ length: n + 1 }, (_, i) => { const t = from + ((to - from) * i) / n; return [t, arrhenius({ ...input, tempC: t }).rate] as [number, number] })
}
