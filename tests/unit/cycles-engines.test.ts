import { describe, expect, it } from 'vitest'
import { airStandard, brayton, EngineError } from '../../src/cycles/airStandard.ts'

describe('air-standard Otto cycle', () => {
  // The textbook efficiency of the ideal Otto cycle with k = 1.4 and compression ratio 8 is 56.5 %.
  const c = airStandard({ kind: 'otto', compressionRatio: 8, maxTemp: 1500 })
  it('has the textbook efficiency, 1 - r^(1-k), whatever the heat added', () => {
    expect(c.efficiency).toBeCloseTo(0.5647, 4)
    expect(airStandard({ kind: 'otto', compressionRatio: 8, maxTemp: 2200 }).efficiency).toBeCloseTo(1 - Math.pow(8, -0.4), 9)
  })
  it('states follow the isentropic relations', () => {
    const [s1, s2, s3, s4] = c.states
    expect(s2.T / s1.T).toBeCloseTo(Math.pow(8, 0.4), 9)
    expect(s2.p / s1.p).toBeCloseTo(Math.pow(8, 1.4), 9)
    expect(s3.v).toBe(s2.v)
    expect(s4.v).toBe(s1.v)
    expect(s4.T / s3.T).toBeCloseTo(Math.pow(1 / 8, 0.4), 9)
    expect(s2.s).toBeCloseTo(0, 6) // compression is isentropic
    expect(s4.s).toBeCloseTo(s3.s, 6) // and so is the expansion
    expect(s3.s).toBeGreaterThan(s2.s) // heat in raises the entropy
  })
  it('conserves energy, stays under Carnot, and the processes join up on the diagram', () => {
    expect(c.work).toBeCloseTo(c.qIn - c.qOut, 6)
    expect(c.checks.firstLawResidual).toBeLessThan(1e-12)
    expect(c.efficiency).toBeLessThan(c.carnot)
    const [comp, heat, expa, rej] = c.processes
    for (const [a, b] of [[comp, heat], [heat, expa], [expa, rej], [rej, comp]] as const) {
      expect(a.at(-1)!.v).toBeCloseTo(b[0]!.v, 12)
      expect(a.at(-1)!.p / b[0]!.p).toBeCloseTo(1, 9)
    }
    // the area of the loop on the p-v diagram is the net work: integrate p dv round the cycle
    let area = 0
    for (const proc of c.processes) for (let i = 1; i < proc.length; i++) area += ((proc[i]!.p + proc[i - 1]!.p) / 2) * (proc[i]!.v - proc[i - 1]!.v)
    expect(area / c.work).toBeCloseTo(1, 2)
  })
  it('mean effective pressure is the work over the swept volume', () => {
    expect(c.mep * (c.states[0].v - c.states[1].v)).toBeCloseTo(c.work, 6)
  })
})

describe('air-standard Diesel cycle', () => {
  const T2 = (27 + 273.15) * Math.pow(18, 0.4)
  const c = airStandard({ kind: 'diesel', compressionRatio: 18, maxTemp: 2 * T2 - 273.15 }) // cut-off ratio 2
  it('has the textbook efficiency for r = 18 and cut-off ratio 2: 63.2 %', () => {
    expect(c.cutoffRatio).toBeCloseTo(2, 9)
    expect(c.efficiency).toBeCloseTo(0.6316, 3)
  })
  it('adds heat at constant pressure and is less efficient than the Otto cycle of the same compression ratio', () => {
    expect(c.states[2].p).toBe(c.states[1].p)
    expect(c.efficiency).toBeLessThan(1 - Math.pow(18, -0.4))
    let area = 0
    for (const proc of c.processes) for (let i = 1; i < proc.length; i++) area += ((proc[i]!.p + proc[i - 1]!.p) / 2) * (proc[i]!.v - proc[i - 1]!.v)
    expect(area / c.work).toBeCloseTo(1, 2)
  })
})

describe('Brayton cycle', () => {
  it('has the textbook efficiency 1 - rp^((1-k)/k): 44.8 % at a pressure ratio of 8', () => {
    const b = brayton({ pressureRatio: 8, maxTemp: 1027 })
    expect(b.efficiency).toBeCloseTo(0.4480, 3)
    expect(b.netWork).toBeCloseTo(b.qIn - b.qOut, 6)
    expect(b.efficiency).toBeLessThan(b.carnot)
    expect(b.backWorkRatio).toBeGreaterThan(0.3) // a big part of the turbine's work goes to the compressor
    expect(b.backWorkRatio).toBeLessThan(1)
  })
})

describe('refusals', () => {
  it('explain what is wrong', () => {
    expect(() => airStandard({ kind: 'otto', compressionRatio: 1.2, maxTemp: 1500 })).toThrow(EngineError)
    expect(() => airStandard({ kind: 'otto', compressionRatio: 12, maxTemp: 400 })).toThrow(/leaves no room to add heat/)
    expect(() => airStandard({ kind: 'diesel', compressionRatio: 4, maxTemp: 2500 })).toThrow(/cut-off/)
    expect(() => brayton({ pressureRatio: 0.9, maxTemp: 1000 })).toThrow(/above 1/)
    expect(() => brayton({ pressureRatio: 40, maxTemp: 500 })).toThrow(/nothing to add/)
  })
})
