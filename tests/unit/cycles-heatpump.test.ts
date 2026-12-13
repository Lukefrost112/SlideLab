import { describe, expect, it } from 'vitest'
import { airSourceHeatPump, cabinCooling } from '../../src/cycles/heatpump.ts'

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
  it('cools the cabin by the load asked for, and a hotter day costs more electricity', () => {
    let last = 0
    for (const t of [25, 30, 35, 40, 45]) {
      const c = cabinCooling({ outdoor: t, load: 3000 })
      expect(c.qEvap).toBeCloseTo(3000, 3)
      expect(c.qCond).toBeCloseTo(c.qEvap + c.work, 3)
      expect(c.copCooling).toBeLessThan(c.carnotCooling)
      expect(c.work).toBeGreaterThan(last)
      last = c.work
    }
  })
})
