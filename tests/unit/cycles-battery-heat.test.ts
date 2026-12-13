import { describe, expect, it } from 'vitest'
import { heatSplit, HeatSplitError } from '../../src/cycles/heatSplit.ts'
import { slab, BiotError } from '../../src/cycles/biot.ts'
import { arrhenius, arrheniusCurve, ArrheniusError } from '../../src/cycles/arrhenius.ts'

// Defaults: 60 Ah, 1 mOhm, dU/dT = -0.1 mV/K, 25 degC (298.15 K).
describe('heat split', () => {
  it('discharge at 1C: I = 60 A, I2R = 3.6 W, reaction = -I T dU/dT = +60 * 298.15 * 1e-4 = 1.7889 W', () => {
    const s = heatSplit({ cRate: 1, direction: 'discharge' })
    expect(s.current).toBe(60)
    expect(s.resistive).toBeCloseTo(3.6, 12)
    expect(s.reaction).toBeCloseTo(1.7889, 4)
    expect(s.total).toBeCloseTo(5.3889, 4)
  })
  it('charge at 1C: the current is -60 A, the resistance part is the same, the reaction part has the opposite sign (heat taken in)', () => {
    const c = heatSplit({ cRate: 1, direction: 'charge' }), d = heatSplit({ cRate: 1, direction: 'discharge' })
    expect(c.current).toBe(-60)
    expect(c.resistive).toBeCloseTo(d.resistive, 12)
    expect(c.reaction).toBeCloseTo(-d.reaction, 12)
    expect(c.total).toBeCloseTo(3.6 - 1.7889, 4)
  })
  it('the resistance part always makes heat and goes with the square of the current; the reaction part goes with the current', () => {
    const a = heatSplit({ cRate: 1, direction: 'charge' }), b = heatSplit({ cRate: 2, direction: 'charge' })
    expect(b.resistive / a.resistive).toBeCloseTo(4, 12)
    expect(b.reaction / a.reaction).toBeCloseTo(2, 12)
    expect(heatSplit({ cRate: 0, direction: 'charge' }).total).toBe(0)
  })
  it('cross-over at I = T |dU/dT| / R = 298.15e-4 / 1e-3 = 29.815 A, which is 0.4969 C; the reaction part is larger below, the resistance part above', () => {
    const s = heatSplit({ cRate: 1, direction: 'discharge' })
    expect(s.crossoverC).toBeCloseTo(0.49692, 4)
    const lo = heatSplit({ cRate: 0.2, direction: 'discharge' }), hi = heatSplit({ cRate: 2, direction: 'discharge' })
    expect(Math.abs(lo.reaction)).toBeGreaterThan(lo.resistive)
    expect(hi.resistive).toBeGreaterThan(Math.abs(hi.reaction))
    const at = heatSplit({ cRate: s.crossoverC, direction: 'discharge' })
    expect(at.resistive).toBeCloseTo(Math.abs(at.reaction), 9)
  })
  it('with the opposite sign of dU/dT the reaction part is flipped', () => {
    expect(heatSplit({ cRate: 1, direction: 'discharge', dUdTmVK: 0.1 }).reaction).toBeCloseTo(-1.7889, 4)
  })
  it('refuses nonsense in words', () => {
    expect(() => heatSplit({ cRate: -1, direction: 'charge' })).toThrow(/a speed/)
    expect(() => heatSplit({ cRate: 1, direction: 'sideways' as never })).toThrow(HeatSplitError)
    expect(() => heatSplit({ cRate: 1, direction: 'charge', resistanceMOhm: 0 })).toThrow(/resistance/)
  })
})

describe('slab with uniform heat generation', () => {
  // L = 5 mm, k = 1 W/mK, q''' = 25 kW/m3, fluid 25 degC. Heat per face area = q''' L = 125 W/m2.
  const base = { halfThicknessMm: 5, k: 1, qGen: 25000, fluidC: 25 }
  it('air, h = 15: Bi = 0.075, face 25 + 125/15 = 33.3333, middle 33.3333 + 25000 * 25e-6 / 2 = 33.6458', () => {
    const r = slab({ ...base, h: 15 })
    expect(r.Bi).toBeCloseTo(0.075, 12)
    expect(r.faceC).toBeCloseTo(33.33333, 4)
    expect(r.midC).toBeCloseTo(33.64583, 4)
    expect(r.verdict).toBe('uniform')
  })
  it('liquid, h = 250: Bi = 1.25, face 25.5, middle 25.8125, and one temperature is not enough', () => {
    const r = slab({ ...base, h: 250 })
    expect(r.Bi).toBeCloseTo(1.25, 12)
    expect(r.faceC).toBeCloseTo(25.5, 9)
    expect(r.midC).toBeCloseTo(25.8125, 9)
    expect(r.verdict).toBe('gradient')
  })
  it('midRise : faceRise = Bi / 2', () => {
    for (const h of [5, 20, 80, 400]) { const r = slab({ ...base, h }); expect(r.midRise / r.faceRise).toBeCloseTo(r.Bi / 2, 12) }
  })
  it('the verdict flips at Bi = 0.1 (h = 20 here)', () => {
    expect(slab({ ...base, h: 19 }).verdict).toBe('uniform')
    expect(slab({ ...base, h: 21 }).verdict).toBe('gradient')
  })
  it('the profile solves T\'\' = -q/k, is flat in the middle and ends at the face temperature; first law: h (Tface - Tf) = q L', () => {
    const r = slab({ ...base, h: 50 }, 100)
    const p = r.profile, dx = (p[1]![0] - p[0]![0]) / 1000
    const second = (p[51]![1] - 2 * p[50]![1] + p[49]![1]) / (dx * dx)
    expect(second).toBeCloseTo(-25000 / 1, -1) // -25000 K/m2, to within rounding of the sampling
    expect(p[0]![1]).toBeCloseTo(r.midC, 12)
    expect(p.at(-1)![1]).toBeCloseTo(r.faceC, 12)
    expect(50 * (r.faceC - 25)).toBeCloseTo(25000 * 0.005, 9)
  })
  it('refuses nonsense in words', () => {
    expect(() => slab({ ...base, h: 0 })).toThrow(/h must be above zero/)
    expect(() => slab({ ...base, h: 10, qGen: -1 })).toThrow(BiotError)
  })
})

describe('Arrhenius ageing', () => {
  // Ea = 50 kJ/mol: ln(rate) = 50000 / 8.314462618 * (1/298.15 - 1/T)
  it('same temperature as the reference: rate 1, life as given', () => {
    const a = arrhenius({ tempC: 25 })
    expect(a.rate).toBe(1)
    expect(a.lifeYears).toBe(10)
  })
  it('45 degC: exp(6013.7 * (1/298.15 - 1/318.15)) = exp(1.2667) = 3.55 times faster; the life of 10 years becomes 2.8 years', () => {
    const a = arrhenius({ tempC: 45 })
    expect(a.rate).toBeCloseTo(3.549, 2)
    expect(a.lifeYears).toBeCloseTo(2.814, 2)
  })
  it('35 degC: exp(6013.7 * 1.0885e-4) = exp(0.6546) = 1.924 times, roughly a doubling for 10 K near room temperature', () => {
    expect(arrhenius({ tempC: 35 }).rate).toBeCloseTo(1.924, 2)
  })
  it('a higher activation energy makes the same warming worse, and colder than the reference is slower', () => {
    expect(arrhenius({ tempC: 45, eaKJ: 80 }).rate).toBeGreaterThan(arrhenius({ tempC: 45, eaKJ: 50 }).rate)
    expect(arrhenius({ tempC: 10 }).rate).toBeLessThan(1)
    expect(arrhenius({ tempC: 10 }).lifeYears).toBeGreaterThan(10)
  })
  it('the curve rises monotonically and refuses nonsense', () => {
    const c = arrheniusCurve({})
    for (let i = 1; i < c.length; i++) expect(c[i]![1]).toBeGreaterThan(c[i - 1]![1])
    expect(() => arrhenius({ tempC: 25, eaKJ: -1 })).toThrow(/activation energy/)
    expect(() => arrhenius({ tempC: -300 })).toThrow(ArrheniusError)
  })
})
