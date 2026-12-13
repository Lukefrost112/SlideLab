import { describe, expect, it } from 'vitest'
import {
  areaRatio, defaultNozzle, densityRatio, gasState, machFromAreaRatio, nozzleEnds, nozzleLength, nozzleMach, nozzleRadius, nozzleStation, nozzleStations, pressureRatio, soundSpeed, temperatureRatio,
} from '../../src/three/models/isentropic.ts'

// Values from the standard isentropic-flow table for gamma = 1.4.
const TABLE = [
  { m: 0.2, a: 2.9635, t: 0.9921, p: 0.9725 },
  { m: 0.5, a: 1.3398, t: 0.9524, p: 0.8430 },
  { m: 1, a: 1, t: 0.8333, p: 0.5283 },
  { m: 2, a: 1.6875, t: 0.5556, p: 0.1278 },
  { m: 3, a: 4.2346, t: 0.3571, p: 0.02722 },
]

describe('isentropic relations (gamma 1.4)', () => {
  for (const row of TABLE) {
    it(`M = ${row.m} matches the table`, () => {
      expect(areaRatio(row.m)).toBeCloseTo(row.a, 3)
      expect(temperatureRatio(row.m)).toBeCloseTo(row.t, 4)
      expect(pressureRatio(row.m)).toBeCloseTo(row.p, row.p < 0.05 ? 5 : 4)
    })
  }
  it('density ratio is p ratio over T ratio', () => {
    for (const m of [0.3, 1, 2.4]) expect(densityRatio(m)).toBeCloseTo(pressureRatio(m) / temperatureRatio(m), 10)
  })
  it('inverts the area ratio on both branches', () => {
    expect(machFromAreaRatio(1.6875, 'supersonic')).toBeCloseTo(2, 4)
    expect(machFromAreaRatio(2.9635, 'subsonic')).toBeCloseTo(0.2, 3)
    expect(machFromAreaRatio(1.3398, 'subsonic')).toBeCloseTo(0.5, 3)
    expect(machFromAreaRatio(1, 'supersonic')).toBe(1)
    for (const m of [0.1, 0.4, 0.9]) expect(machFromAreaRatio(areaRatio(m), 'subsonic')).toBeCloseTo(m, 6)
    for (const m of [1.1, 2.5, 4]) expect(machFromAreaRatio(areaRatio(m), 'supersonic')).toBeCloseTo(m, 6)
  })
  it('speed of sound in air at 300 K is about 347 m/s', () => {
    expect(soundSpeed(300)).toBeCloseTo(347.2, 1)
  })
  it('gas at rest conditions: speed of the gas at M = 2 from T0 = 600 K', () => {
    const g = gasState(2, { t0: 600, p0: 500e3 })
    expect(g.t).toBeCloseTo(333.3, 1)
    expect(g.p).toBeCloseTo(63.9e3, -2)
    expect(g.velocity).toBeCloseTo(2 * soundSpeed(333.33), 1)
    // energy: h0 = h + v^2/2, i.e. cp (T0 - T) = v^2 / 2
    const cp = (1.4 * 287) / 0.4
    expect(cp * (600 - g.t)).toBeCloseTo((g.velocity * g.velocity) / 2, -1)
  })
})

describe('the nozzle shape', () => {
  const s = defaultNozzle
  const gas = { t0: 600, p0: 500e3 }
  it('has the inlet and outlet areas the isentropic relations give for its Mach numbers', () => {
    const e = nozzleEnds(s)
    expect((e.exitRadius / s.throatRadius) ** 2).toBeCloseTo(1.6875, 4)
    expect(nozzleRadius(0, s)).toBeCloseTo(e.inletRadius, 10)
    expect(nozzleRadius(nozzleLength(s), s)).toBeCloseTo(e.exitRadius, 10)
    expect(nozzleRadius(s.convergeLength, s)).toBeCloseTo(s.throatRadius, 10)
  })
  it('is narrowest at the throat, and smooth: radius never has a jump', () => {
    const n = 400
    let prev = nozzleRadius(0, s)
    for (let i = 1; i <= n; i++) {
      const x = (i / n) * nozzleLength(s)
      const r = nozzleRadius(x, s)
      expect(r).toBeGreaterThanOrEqual(s.throatRadius - 1e-12)
      expect(Math.abs(r - prev)).toBeLessThan(0.0015)
      prev = r
    }
  })
  it('is subsonic before the throat, exactly sonic in it, supersonic after it and M = 2 at the outlet', () => {
    expect(nozzleMach(0, s)).toBeCloseTo(0.2, 4)
    expect(nozzleMach(s.convergeLength * 0.7, s)).toBeLessThan(1)
    expect(nozzleMach(s.convergeLength, s)).toBe(1)
    expect(nozzleMach(s.convergeLength + 0.02, s)).toBeGreaterThan(1)
    expect(nozzleMach(nozzleLength(s), s)).toBeCloseTo(2, 4)
  })
  it('speeds up while pressure and temperature fall, everywhere along the axis', () => {
    const st = nozzleStations(80, gas, s)
    for (let i = 1; i < st.length; i++) {
      expect(st[i]!.mach).toBeGreaterThanOrEqual(st[i - 1]!.mach - 1e-9)
      expect(st[i]!.velocity).toBeGreaterThanOrEqual(st[i - 1]!.velocity - 1e-6)
      expect(st[i]!.p).toBeLessThanOrEqual(st[i - 1]!.p + 1e-6)
      expect(st[i]!.t).toBeLessThanOrEqual(st[i - 1]!.t + 1e-9)
    }
  })
  it('conserves mass flow: rho v A is the same at every station', () => {
    const st = nozzleStations(40, gas, s)
    const flow = (k: (typeof st)[number]) => k.density * k.velocity * Math.PI * k.radius * k.radius
    for (const k of st) expect(flow(k) / flow(st[0]!)).toBeCloseTo(1, 6)
  })
  it('at the throat the pressure is 0.5283 p0 and the temperature 0.8333 T0', () => {
    const k = nozzleStation(s.convergeLength, gas, s)
    expect(k.p / gas.p0).toBeCloseTo(0.5283, 4)
    expect(k.t / gas.t0).toBeCloseTo(0.8333, 4)
  })
})
