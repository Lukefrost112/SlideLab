import { describe, expect, it } from 'vitest'
import { fluid, FLUID_IDS } from '../../src/cycles/fluids.ts'
import { refrigeration } from '../../src/cycles/refrigeration.ts'
import { cycleProcesses, dome, idealCompression, toXY } from '../../src/cycles/plotMath.ts'

describe('property plot numbers', () => {
  for (const id of FLUID_IDS) {
    it(`${id}: the dome comes from saturation data and is closed at the critical point`, () => {
      const f = fluid(id)
      const d = dome(f, 'ph')
      expect(d.liquid.length).toBeGreaterThan(80)
      // liquid branch is always left of the vapour branch, and they meet at the critical point
      for (let i = 0; i < d.liquid.length - 1; i++) {
        expect(d.liquid[i]![0]).toBeLessThan(d.vapour[i]![0])
        expect(d.liquid[i]![1]).toBeCloseTo(d.vapour[i]![1], 6) // same pressure on both branches
      }
      expect(d.liquid.at(-1)).toEqual(d.vapour.at(-1))
      // T-s: the same line, entropy of liquid below that of vapour
      const ts = dome(f, 'ts')
      for (let i = 0; i < ts.liquid.length - 1; i++) expect(ts.liquid[i]![0]).toBeLessThan(ts.vapour[i]![0])
    })
  }
  const c = refrigeration({ fluid: 'R1234yf', evaporating: -5, condensing: 50, efficiency: 0.7 })
  it('the ideal compression curve is at constant entropy, in the table and in T-s plot units', () => {
    const ideal = idealCompression(c)
    for (const s of ideal) expect(s.s).toBeCloseTo(c.states[0].s, 3)
    const xs = ideal.map((s) => toXY('ts', s)[0])
    for (const x of xs) expect(x).toBeCloseTo(xs[0]!, 4)
  })
  it('processes join up: each ends where the next begins, at the four states', () => {
    const pr = cycleProcesses(c)
    expect(pr.map((p) => `${p.from}${p.to}`)).toEqual(['12', '23', '34', '41'])
    pr.forEach((p, i) => {
      const next = pr[(i + 1) % 4]!
      expect(p.states.at(-1)!.h).toBeCloseTo(next.states[0]!.h, 0)
      expect(p.states.at(-1)!.p).toBeCloseTo(next.states[0]!.p, 0)
    })
    // condensation and evaporation are isobars, expansion is isenthalpic, compression gains entropy
    for (const s of pr[1]!.states) expect(s.p).toBeCloseTo(c.pCond, 0)
    for (const s of pr[3]!.states) expect(s.p).toBeCloseTo(c.pEvap, 0)
    for (const s of pr[2]!.states) expect(s.h).toBeCloseTo(c.states[2].h, 0)
    expect(pr[0]!.states.at(-1)!.s).toBeGreaterThan(pr[0]!.states[0]!.s)
    // entropy never falls in compression or in the valve
    for (const k of [0, 2]) for (let i = 1; i < pr[k]!.states.length; i++) expect(pr[k]!.states[i]!.s).toBeGreaterThanOrEqual(pr[k]!.states[i - 1]!.s - 1)
  })
  it('the cycle sits inside the dome the way a heat pump does: state 4 is a mixture, 3 is liquid, 1 and 2 are vapour', () => {
    expect(c.states.map((s) => s.phase)).toEqual(['vapour', 'vapour', 'liquid', 'mix'])
  })
})
