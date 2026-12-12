import { describe, expect, it } from 'vitest'
import { C, fluid, K } from '../../src/cycles/fluids.ts'
import { CycleError, refrigeration } from '../../src/cycles/refrigeration.ts'

describe('published reference points', () => {
  it('R134a saturation temperature at 1 MPa is 39.37 degC (Cengel and Boles, Thermodynamics, saturated R134a table)', () => {
    expect(C(fluid('R134a').satP(1e6))).toBeCloseTo(39.37, 1)
  })
  it('R134a: heat of vaporisation at 0 degC is 198.6 kJ/kg and p = 292.8 kPa (IIR reference: hf 200, hg 398.6)', () => {
    const s = fluid('R134a').satT(K(0))
    expect(s.hf / 1000).toBeCloseTo(200, 2)
    expect((s.hg - s.hf) / 1000).toBeCloseTo(198.6, 1)
    expect(s.p / 1000).toBeCloseTo(292.8, 0)
  })
  it('water at 101.325 kPa boils at 99.97 degC with h_fg = 2256.5 kJ/kg (IAPWS-95, steam tables)', () => {
    const w = fluid('water')
    const e = w.edge(101325)
    expect(C(e.Ts)).toBeCloseTo(99.97, 1)
    expect((e.hg - e.hf) / 1000).toBeCloseTo(2256.5, 0)
  })
  it('water: steam at 1 MPa and 300 degC has h = 3051.6 kJ/kg and s = 7.1246 kJ/(kg K) (IAPWS-95)', () => {
    const s = fluid('water').pT(1e6, K(300))
    expect(s.h / 1000).toBeCloseTo(3051.6, 0)
    expect(s.s / 1000).toBeCloseTo(7.1246, 2)
  })
  it('CO2 vapour pressure at 0 degC is 3485 kPa (Span and Wagner)', () => {
    expect(fluid('R744').satT(K(0)).p / 1000).toBeCloseTo(3485, -1)
  })
  it('propane boils at -42.1 degC at 1 atm, R1234yf at -29.5 degC', () => {
    expect(C(fluid('R290').satP(101325))).toBeCloseTo(-42.1, 1)
    expect(C(fluid('R1234yf').satP(101325))).toBeCloseTo(-29.5, 1)
  })
  it('critical points: R134a 101.06 degC, R744 30.98 degC, water 373.95 degC', () => {
    expect(C(fluid('R134a').Tc)).toBeCloseTo(101.06, 1)
    expect(C(fluid('R744').Tc)).toBeCloseTo(30.98, 1)
    expect(C(fluid('water').Tc)).toBeCloseTo(373.95, 1)
  })
  it('ideal R134a cycle between 0.14 MPa and 0.8 MPa has COP 3.97 (Cengel and Boles, ideal vapour-compression example)', () => {
    // Saturated vapour in, saturated liquid out, isentropic compressor: no superheat, no subcooling, efficiency 1.
    const f = fluid('R134a')
    const Te = C(f.satP(140e3)), Tc = C(f.satP(800e3))
    const c = refrigeration({ fluid: 'R134a', evaporating: Te, condensing: Tc, superheat: 0, subcooling: 0, efficiency: 1 })
    expect(c.copCooling).toBeCloseTo(3.97, 1)
    const h = (i: 0 | 1 | 2 | 3) => c.states[i].h / 1000
    // the book's table uses another zero of enthalpy (hf = 0 at -40 degC): differences must agree, 239.16, 275.39, 95.47
    expect(h(1) - h(0)).toBeCloseTo(275.39 - 239.16, 0)
    expect(h(0) - h(2)).toBeCloseTo(239.16 - 95.47, 0)
  })
})

describe('refrigeration cycle laws', () => {
  const cases = [
    { fluid: 'R134a', evaporating: -10, condensing: 40 },
    { fluid: 'R1234yf', evaporating: -20, condensing: 45 },
    { fluid: 'R1234yf', evaporating: 5, condensing: 55, superheat: 10, subcooling: 10, efficiency: 0.6 },
    { fluid: 'R290', evaporating: -5, condensing: 50 },
    { fluid: 'R744', evaporating: -20, condensing: 20 },
    { fluid: 'R134a', evaporating: 0, condensing: 60, efficiency: 0.9, superheat: 0, subcooling: 0 },
  ]
  for (const c of cases) {
    it(`${c.fluid} ${c.evaporating}/${c.condensing}: energy closes, COP below Carnot, entropy rises`, () => {
      const r = refrigeration(c)
      expect(r.qCond).toBeCloseTo(r.qEvap + r.work, 6)
      expect(r.copHeating).toBeCloseTo(r.copCooling + 1, 9)
      expect(r.copHeating).toBeLessThan(r.carnotHeating)
      expect(r.copCooling).toBeLessThan(r.carnotCooling)
      expect(r.checks.carnotMargin).toBeGreaterThan(0)
      expect(r.checks.secondLawMargin).toBeGreaterThan(0)
      expect(r.states[3].h).toBeCloseTo(r.states[2].h, 6) // valve is isenthalpic
      expect(r.states[3].phase).toBe('mix')
      expect(r.states[0].p).toBeCloseTo(r.states[3].p, 6)
      expect(r.states[1].p).toBeCloseTo(r.states[2].p, 6)
    })
  }
  it('isentropic compression is at constant entropy (state 2s has the entropy of state 1)', () => {
    const r = refrigeration({ fluid: 'R134a', evaporating: -10, condensing: 40 })
    const f = r.fluid
    // check through an independent route: pT at the found temperature gives the same entropy as state 1
    expect(r.state2s.s).toBeCloseTo(r.states[0].s, 6)
    const back = f.pT(r.state2s.p, r.state2s.T)
    expect(back.s).toBeCloseTo(r.states[0].s, -1) // table interpolation: within ~5 J/(kg K)
    expect(Math.abs(back.s - r.states[0].s)).toBeLessThan(5)
  })
  it('a lower efficiency gives a hotter discharge and a lower COP', () => {
    const a = refrigeration({ fluid: 'R134a', evaporating: 0, condensing: 40, efficiency: 0.8 })
    const b = refrigeration({ fluid: 'R134a', evaporating: 0, condensing: 40, efficiency: 0.6 })
    expect(b.states[1].T).toBeGreaterThan(a.states[1].T)
    expect(b.copHeating).toBeLessThan(a.copHeating)
  })
  it('COP falls as the lift grows', () => {
    const cop = (te: number) => refrigeration({ fluid: 'R1234yf', evaporating: te, condensing: 50 }).copHeating
    expect(cop(10)).toBeGreaterThan(cop(0))
    expect(cop(0)).toBeGreaterThan(cop(-10))
    expect(cop(-10)).toBeGreaterThan(cop(-25))
  })
})

describe('impossible input is refused with a clear message', () => {
  it('evaporating above condensing', () => {
    expect(() => refrigeration({ fluid: 'R134a', evaporating: 50, condensing: 40 })).toThrow(/evaporating temperature.*below the condensing/)
  })
  it('transcritical CO2', () => {
    expect(() => refrigeration({ fluid: 'R744', evaporating: 0, condensing: 35 })).toThrow(/transcritical/)
  })
  it('above critical for others, unknown fluid, bad numbers', () => {
    expect(() => refrigeration({ fluid: 'R134a', evaporating: 0, condensing: 105 })).toThrow(CycleError)
    expect(() => refrigeration({ fluid: 'R12', evaporating: 0, condensing: 40 })).toThrow(/Unknown fluid.*R134a/)
    expect(() => refrigeration({ fluid: 'R134a', evaporating: 0, condensing: 40, efficiency: 1.2 })).toThrow(/efficiency/)
    expect(() => refrigeration({ fluid: 'R134a', evaporating: 0, condensing: 40, superheat: -3 })).toThrow(/superheat/)
    expect(() => refrigeration({ fluid: 'R134a', evaporating: Number.NaN, condensing: 40 })).toThrow(/numbers/)
  })
  it('a discharge hotter than the tables cover says so', () => {
    expect(() => refrigeration({ fluid: 'R134a', evaporating: -60, condensing: 90, efficiency: 0.4, superheat: 40 })).toThrow(CycleError)
  })
})
