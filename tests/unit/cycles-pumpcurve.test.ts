import { describe, expect, it } from 'vitest'
import { pumpCurve, pumpPower, PumpError } from '../../src/cycles/pumpCurve.ts'

describe('pump curve and channel', () => {
  it('pressure drop goes with the square of the flow', () => {
    const a = pumpCurve({ flow: 10 }), b = pumpCurve({ flow: 20 })
    expect(b.atFlow.drop / a.atFlow.drop).toBeCloseTo(4, 12)
    expect(b.atFlow.drop).toBeCloseTo(40, 12) // the reference point: 40 kPa at 20 L/min
  })
  it('power is flow times drop over efficiency: 20 L/min at 40 kPa and 45 % is 29.6 W', () => {
    const r = pumpCurve({ flow: 20 })
    expect(r.atFlow.hydraulicW).toBeCloseTo((20 / 60000) * 40000, 9) // 13.33 W
    expect(r.atFlow.electricW).toBeCloseTo(13.3333 / 0.45, 3)
    expect(pumpPower(20, 40, 0.45)).toBeCloseTo(r.atFlow.electricW, 12)
  })
  it('doubling the flow costs eight times the power', () => {
    for (const q of [3, 7, 12]) {
      const one = pumpCurve({ flow: q }), two = pumpCurve({ flow: 2 * q })
      expect(two.atFlow.electricW / one.atFlow.electricW).toBeCloseTo(8, 9)
      expect(one.doublingFactor).toBeCloseTo(8, 9)
    }
  })
  it('the operating point lies on both curves', () => {
    const r = pumpCurve({})
    const { flow, drop } = r.operating
    expect(drop).toBeCloseTo(r.k * flow * flow, 9)
    expect(drop).toBeCloseTo(80 * (1 - (flow / 40) ** 2), 9)
    expect(flow).toBeGreaterThan(0)
    expect(flow).toBeLessThan(40)
  })
  it('a narrower channel has a steeper curve: half the width, four times the drop and a lower operating flow', () => {
    const wide = pumpCurve({ flow: 10 }), narrow = pumpCurve({ flow: 10, widthMm: 5 })
    expect(narrow.atFlow.drop / wide.atFlow.drop).toBeCloseTo(4, 12)
    expect(narrow.operating.flow).toBeLessThan(wide.operating.flow)
  })
  it('says when the pump cannot do the flow asked', () => {
    expect(pumpCurve({ flow: 12 }).atFlow.feasible).toBe(true)
    expect(pumpCurve({ flow: 30 }).atFlow.feasible).toBe(false)
  })
  it('the curves are sampled up to the flow asked', () => {
    const r = pumpCurve({ flow: 60 })
    expect(r.system.at(-1)![0]).toBeGreaterThanOrEqual(60)
    expect(r.pump.at(-1)![0]).toBeLessThanOrEqual(40)
  })
  it('refuses impossible input in words', () => {
    expect(() => pumpCurve({ efficiency: 1.2 })).toThrow(/cannot give out more/)
    expect(() => pumpCurve({ flow: 0 })).toThrow(PumpError)
    expect(() => pumpCurve({ widthMm: -3 })).toThrow(/widthMm must be a number above zero/)
  })
})
