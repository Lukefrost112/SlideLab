import { describe, expect, it } from 'vitest'
import { airSourceHeatPump } from '../../src/cycles/heatpump.ts'

describe('air-source heat pump against the weather', () => {
  it('delivers the heat asked for, and COP falls steadily as it gets colder, over the whole slider range', () => {
    let last = Infinity
    for (let t = 20; t >= -20; t--) {
      const c = airSourceHeatPump({ outdoor: t, heat: 3000 })
      expect(c.qCond).toBeCloseTo(3000, 3)
      expect(c.qCond).toBeCloseTo(c.qEvap + c.work, 3) // first law
      expect(c.copHeating).toBeLessThan(c.carnotHeating) // second law, simple yardstick
      expect(c.copHeating).toBeGreaterThan(1) // always better than a resistance heater here
      expect(c.copHeating).toBeLessThan(last)
      last = c.copHeating
    }
  })
  it('refuses a condensing temperature at or below the evaporating one', () => {
    expect(() => airSourceHeatPump({ outdoor: 30, condensing: 15 })).toThrow(/below the condensing/)
  })
})
