import { describe, expect, it } from 'vitest'
import { rankine } from '../../src/cycles/rankine.ts'
import { exchanger } from '../../src/cycles/exchanger.ts'

describe('Rankine cycle', () => {
  // Cengel and Boles, Thermodynamics, the simple ideal Rankine cycle example: 3 MPa and 350 degC into the turbine, 75 kPa in the condenser.
  // The textbook rounds to 0.1 kJ/kg; its tables and IAPWS-95 differ in the last digit, hence the tolerances.
  const ideal = rankine({ boilerBar: 30, condenserBar: 0.75, inletTemp: 350, turbineEfficiency: 1, pumpEfficiency: 1 })
  it('matches the textbook ideal cycle', () => {
    const [s1, , s3, s4] = ideal.states
    expect(s1.h / 1000).toBeCloseTo(384.4, 0)
    expect(ideal.pumpWork / 1000).toBeCloseTo(3.03, 1)
    expect(s3.h / 1000).toBeCloseTo(3116.1, 0)
    expect(s4.x).toBeCloseTo(0.886, 2)
    expect(s4.h / 1000).toBeCloseTo(2403, -1)
    expect(ideal.heatIn / 1000).toBeCloseTo(2728.6, -1)
    expect(ideal.efficiency).toBeCloseTo(0.26, 2)
  })
  it('closes the first law, stays under Carnot, and a real turbine does less than an ideal one', () => {
    const real = rankine({ boilerBar: 30, condenserBar: 0.75, inletTemp: 350 })
    for (const c of [ideal, real]) {
      expect(c.checks.firstLawResidual).toBeLessThan(1e-12)
      expect(c.efficiency).toBeLessThan(c.carnot)
    }
    expect(real.efficiency).toBeLessThan(ideal.efficiency)
    expect(real.states[3].h).toBeGreaterThan(ideal.states[3].h) // drier and hotter at the exit
    expect(real.checks.secondLawMargin).toBeGreaterThan(0)
  })
  it('the ideal turbine expands at constant entropy', () => {
    expect(ideal.states[3].s).toBeCloseTo(ideal.states[2].s, 0)
  })
  it('a higher boiler pressure and a lower condenser pressure both raise the efficiency', () => {
    const a = rankine({ boilerBar: 30, condenserBar: 0.75, inletTemp: 450 }).efficiency
    expect(rankine({ boilerBar: 80, condenserBar: 0.75, inletTemp: 450 }).efficiency).toBeGreaterThan(a)
    expect(rankine({ boilerBar: 30, condenserBar: 0.1, inletTemp: 450 }).efficiency).toBeGreaterThan(a)
  })
  it('refuses what is not a cycle', () => {
    expect(() => rankine({ boilerBar: 1, condenserBar: 2 })).toThrow(/must be above the condenser/)
    expect(() => rankine({ boilerBar: 30, condenserBar: 0.75, inletTemp: 100 })).toThrow(/below the boiling point/)
    expect(() => rankine({ boilerBar: 300, condenserBar: 0.75 })).toThrow(/critical pressure/)
    expect(() => rankine({ boilerBar: 30, condenserBar: -1 })).toThrow(/pressure in bar/)
  })
})

describe('heat exchanger', () => {
  const base = { hot: { T: 90, C: 2000 }, cold: { T: 20, C: 3000 }, UA: 4000 }
  it('counterflow: energy balance, UA times LMTD equals the heat, profile joins the end temperatures', () => {
    const e = exchanger(base)
    expect(e.heat).toBeCloseTo(2000 * (90 - e.hotOut), 6)
    expect(e.heat).toBeCloseTo(3000 * (e.coldOut - 20), 6)
    expect(e.heat).toBeCloseTo(base.UA * e.lmtd, 4)
    expect(e.profile[0]!.hot).toBeCloseTo(90, 9)
    expect(e.profile.at(-1)!.hot).toBeCloseTo(e.hotOut, 6)
    expect(e.profile.at(-1)!.cold).toBeCloseTo(20, 6)
    expect(e.profile[0]!.cold).toBeCloseTo(e.coldOut, 6)
    expect(e.residual).toBeLessThan(1e-9)
    expect(e.effectiveness).toBeGreaterThan(0)
    expect(e.effectiveness).toBeLessThan(1)
  })
  it('the cold stream can leave hotter than the hot stream does in a counterflow exchanger, never in a parallel one', () => {
    const c = exchanger({ hot: { T: 90, C: 3000 }, cold: { T: 20, C: 2000 }, UA: 20000 })
    expect(c.coldOut).toBeGreaterThan(c.hotOut)
    const p = exchanger({ hot: { T: 90, C: 3000 }, cold: { T: 20, C: 2000 }, UA: 20000, arrangement: 'parallel' })
    expect(p.coldOut).toBeLessThan(p.hotOut + 1e-9)
    expect(p.residual).toBeLessThan(1e-9)
    expect(p.heat).toBeCloseTo(20000 * p.lmtd, 3)
  })
  it('known limits: balanced counterflow has effectiveness NTU/(1+NTU); a large UA in counterflow approaches 1; parallel flow stops at 1/(1+Cr)', () => {
    const bal = exchanger({ hot: { T: 80, C: 1000 }, cold: { T: 20, C: 1000 }, UA: 3000 })
    expect(bal.effectiveness).toBeCloseTo(3 / 4, 9)
    expect(bal.lmtd).toBeCloseTo(15, 6) // equal capacity rates: the difference is the same everywhere (60 K x (1 - 0.75))
    expect(exchanger({ ...base, UA: 1e7 }).effectiveness).toBeCloseTo(1, 6)
    expect(exchanger({ hot: { T: 80, C: 1000 }, cold: { T: 20, C: 1000 }, UA: 1e7, arrangement: 'parallel' }).effectiveness).toBeCloseTo(0.5, 6)
  })
  it('counterflow beats parallel flow for the same streams', () => {
    expect(exchanger(base).effectiveness).toBeGreaterThan(exchanger({ ...base, arrangement: 'parallel' }).effectiveness)
  })
  it('refuses impossible input with words', () => {
    expect(() => exchanger({ ...base, UA: 0 })).toThrow(/UA/)
    expect(() => exchanger({ hot: { T: 10, C: 1 }, cold: { T: 20, C: 1 }, UA: 1 })).toThrow(/must be hotter/)
    expect(() => exchanger({ ...base, hot: { T: 90, C: -1 } })).toThrow(/capacity rate/)
  })
})
