import { describe, expect, it } from 'vitest'
import { AIR, areaRatio, chokedFlux, machFromAreaRatio, nozzleFlow, pressureRatio, tempRatio, densityRatio } from '../../src/cycles/gasdynamics.ts'

// Reference values: the isentropic-flow table for k = 1.4 found in every gas dynamics text (for example Anderson, Modern Compressible Flow, Appendix A;
// Cengel and Boles, Thermodynamics, table A-32), quoted to the digits those tables give.
describe('isentropic flow of an ideal gas, k = 1.4: published table values', () => {
  const k = 1.4
  it('Mach 1 (the critical values)', () => {
    expect(tempRatio(1, k)).toBeCloseTo(0.8333, 4)
    expect(pressureRatio(1, k)).toBeCloseTo(0.5283, 4)
    expect(densityRatio(1, k)).toBeCloseTo(0.6339, 4)
    expect(areaRatio(1, k)).toBeCloseTo(1, 12)
  })
  it('Mach 2', () => {
    expect(tempRatio(2, k)).toBeCloseTo(0.5556, 4)
    expect(pressureRatio(2, k)).toBeCloseTo(0.1278, 4)
    expect(densityRatio(2, k)).toBeCloseTo(0.2300, 3)
    expect(areaRatio(2, k)).toBeCloseTo(1.6875, 4)
  })
  it('Mach 0.5 and Mach 3', () => {
    expect(areaRatio(0.5, k)).toBeCloseTo(1.3398, 4)
    expect(pressureRatio(0.5, k)).toBeCloseTo(0.8430, 4)
    expect(areaRatio(3, k)).toBeCloseTo(4.2346, 4)
    expect(pressureRatio(3, k)).toBeCloseTo(0.02722, 5)
  })
  it('turns an area ratio back into the right Mach number on both branches', () => {
    expect(machFromAreaRatio(1.6875, k, 'supersonic')).toBeCloseTo(2, 6)
    expect(machFromAreaRatio(1.3398, k, 'subsonic')).toBeCloseTo(0.5, 4)
    expect(machFromAreaRatio(1, k, 'supersonic')).toBe(1)
    for (const m of [0.1, 0.3, 0.8, 1.2, 2.5, 4]) expect(machFromAreaRatio(areaRatio(m, k), k, m < 1 ? 'subsonic' : 'supersonic')).toBeCloseTo(m, 8)
  })
  it('choked mass flux of air: 0.0404 p0 / sqrt(T0) kg/(s m2), the number in every textbook', () => {
    expect(chokedFlux(AIR, 1, 1)).toBeCloseTo(0.0404, 4)
  })
})

describe('a nozzle, from reservoir to exit', () => {
  const flow = nozzleFlow({ p0: 500e3, T0: 600, inletToThroat: 3, exitToThroat: 1.6875 })
  it('passes through Mach 1 at the throat and Mach 2 at an exit area ratio of 1.6875', () => {
    const throat = flow.points.reduce((a, b) => (b.area < a.area ? b : a))
    expect(throat.M).toBeCloseTo(1, 3)
    expect(flow.exit.M).toBeCloseTo(2, 5)
    expect(flow.exit.T).toBeCloseTo(600 * 0.5556, 0)
    expect(flow.exit.p).toBeCloseTo(500e3 * 0.1278, -2)
  })
  it('conserves mass at every section and energy along the whole nozzle', () => {
    for (const p of flow.points) expect(p.rho * p.v * p.area).toBeCloseTo(flow.massFlow, 6)
    expect(flow.energyResidual).toBeLessThan(1e-12)
  })
  it('chokes at the textbook mass flow', () => {
    expect(flow.massFlow).toBeCloseTo(chokedFlux(AIR, 500e3, 600) * 1e-3, 6)
  })
  it('speeds up and cools all the way: M rises, T and p fall, from inlet to exit', () => {
    for (let i = 1; i < flow.points.length; i++) {
      expect(flow.points[i]!.M).toBeGreaterThan(flow.points[i - 1]!.M)
      expect(flow.points[i]!.T).toBeLessThan(flow.points[i - 1]!.T)
      expect(flow.points[i]!.p).toBeLessThan(flow.points[i - 1]!.p)
    }
  })
  it('a venturi (throat Mach number below 1) stays subsonic and passes less than the choked flow, and the pressure recovers', () => {
    const v = nozzleFlow({ p0: 500e3, T0: 300, throatMach: 0.6 })
    expect(Math.max(...v.points.map((p) => p.M))).toBeCloseTo(0.6, 3)
    expect(v.massFlow).toBeLessThan(chokedFlux(AIR, 500e3, 300) * 1e-3)
    expect(v.exit.M).toBeLessThan(0.6)
    expect(v.exit.p).toBeGreaterThan(Math.min(...v.points.map((p) => p.p)))
    expect(v.energyResidual).toBeLessThan(1e-12)
  })
  it('refuses impossible input with words', () => {
    expect(() => nozzleFlow({ p0: -1, T0: 300 })).toThrow(/stagnation pressure/)
    expect(() => nozzleFlow({ p0: 1e5, T0: 300, exitToThroat: 0.8 })).toThrow(/exit-to-throat/)
    expect(() => nozzleFlow({ p0: 1e5, T0: 300, throatMach: 1.2 })).toThrow(/throat Mach/)
    expect(() => machFromAreaRatio(0.9, 1.4, 'supersonic')).toThrow(/area ratio/)
  })
})
