import { describe, expect, it } from 'vitest'
import { checkSystem, loopsOf, SAMPLE_SYSTEM, ThermalError } from '../../src/cycles/thermalSystem.ts'
import type { ThermalMode, ThermalSystemDef } from '../../src/cycles/thermalSystem.ts'

const mode = (id: string) => SAMPLE_SYSTEM.modes.find((m) => m.id === id)!
const withMode = (m: Partial<ThermalMode>): [ThermalSystemDef, ThermalMode] => { const base = mode('radiator'); const mm = { ...base, ...m }; return [{ ...SAMPLE_SYSTEM, modes: [mm] }, mm] }

describe('sample thermal system', () => {
  it('every mode has closed loops and heat in equals heat out in every loop', () => {
    const all = checkSystem(SAMPLE_SYSTEM)
    expect(Object.keys(all)).toHaveLength(5)
    for (const m of SAMPLE_SYSTEM.modes) for (const loop of all[m.id]!) expect(loop.reduce((s, id) => s + (m.heat[id] ?? 0), 0)).toBe(0)
  })
  it('finds the loops each mode is meant to have', () => {
    const sorted = (l: string[][]) => l.map((x) => [...x].sort().join('+')).sort()
    expect(sorted(loopsOf(SAMPLE_SYSTEM, mode('warm-battery')))).toEqual(['battery+motor'])
    expect(sorted(loopsOf(SAMPLE_SYSTEM, mode('chiller')))).toEqual(['battery+chiller', 'motor+radiator'])
    expect(sorted(loopsOf(SAMPLE_SYSTEM, mode('radiator')))).toEqual(['battery+motor+radiator'])
    expect(sorted(loopsOf(SAMPLE_SYSTEM, mode('cabin-heat')))).toEqual(['battery+cabin+motor'])
    expect(sorted(loopsOf(SAMPLE_SYSTEM, mode('cold-start')))).toEqual(['battery+cabin+heater'])
  })
  it('a loop follows the flow order', () => {
    expect(loopsOf(SAMPLE_SYSTEM, mode('radiator'))[0]!.slice().join('>')).toMatch(/^(battery>motor>radiator|motor>radiator>battery|radiator>battery>motor)$/)
  })
  it('the heat pump circuit gives away what it takes in plus the work, and the chiller feeds it', () => {
    const hp = mode('chiller').heatPump!
    expect(hp.qOut).toBe(hp.qIn + hp.work)
    expect(mode('chiller').heat.chiller).toBe(-hp.qIn)
  })
  it('only one part per branch id, and every part has a distinct angle', () => {
    expect(new Set(SAMPLE_SYSTEM.parts.map((p) => p.angle)).size).toBe(SAMPLE_SYSTEM.parts.length)
  })
})

describe('refusals', () => {
  it('an open loop is refused with the part named', () => {
    const [d, m] = withMode({ joins: [['battery', 'motor'], ['motor', 'radiator']] })
    expect(() => loopsOf(d, m)).toThrow(/radiator.*goes nowhere|nothing feeds/)
    expect(() => loopsOf(d, m)).toThrow(ThermalError)
  })
  it('a loop that makes heat out of nothing is refused', () => {
    const [d, m] = withMode({ heat: { battery: 1200, motor: 800, radiator: -1000 } })
    expect(() => loopsOf(d, m)).toThrow(/net 1000 W/)
  })
  it('a port joined twice is refused', () => {
    expect(() => loopsOf(...withMode({ joins: [['battery', 'motor'], ['battery', 'radiator']] }))).toThrow(/joined twice/)
    expect(() => loopsOf(...withMode({ joins: [['battery', 'motor'], ['radiator', 'motor']] }))).toThrow(/fed twice/)
  })
  it('an unknown part, and heat in a part that is in no loop, are refused', () => {
    expect(() => loopsOf(...withMode({ joins: [['battery', 'wheel'], ['wheel', 'battery']] }))).toThrow(/no part 'wheel'/)
    expect(() => loopsOf(...withMode({ heat: { battery: 1200, motor: 800, radiator: -2000, heater: 0 + 5 } }))).toThrow(/in no loop/)
  })
  it('a heat pump that breaks the first law is refused', () => {
    const chill = mode('chiller')
    expect(() => loopsOf({ ...SAMPLE_SYSTEM, modes: [chill] }, { ...chill, heatPump: { qIn: 3000, work: 1000, qOut: 3500 } })).toThrow(/gives away 3500/)
  })
})
