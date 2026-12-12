import { describe, expect, it } from 'vitest'
import { solve } from '../../src/live/solve.ts'
import {
  coolantRise, coolantRow, coolingConductance, crossingTime, enthalpyAt, jouleHeat, liquidFractionAt, lumpedCurve, lumpedTemperature,
  lumpedTimeToReach, simulateMelting, steadyTemperature, temperatureAt, thin, timeConstant,
} from '../../src/live/thermal.ts'
import type { LumpedBody, MeltingBody } from '../../src/live/thermal.ts'

// Every reference value below is worked out by hand in the comment next to it.

describe('solve (RK4)', () => {
  it('dy/dt = -y, y(0) = 1 gives e^-t', () => {
    const f = (_t: number, y: number) => -y
    // exact: e^-1 = 0.36787944117
    const s = solve(f, { y0: 1, t: 1, dt: 0.1 })
    expect(s.t.at(-1)).toBe(1)
    expect(s.y.at(-1)!).toBeCloseTo(0.36787944117, 6)
  })
  it('error falls by about 16 when dt is halved (fourth order)', () => {
    const f = (_t: number, y: number) => -y
    const err = (dt: number) => Math.abs(solve(f, { y0: 1, t: 2, dt }).y.at(-1)! - Math.exp(-2))
    const r1 = err(0.2) / err(0.1)
    const r2 = err(0.1) / err(0.05)
    for (const r of [r1, r2]) {
      expect(r).toBeGreaterThan(15)
      expect(r).toBeLessThan(18)
    }
  })
  it('handles a vector: harmonic oscillator x" = -x, x(0)=1, v(0)=0 gives cos t and -sin t', () => {
    const f = (_t: number, y: number[]) => [y[1]!, -y[0]!]
    const s = solve(f, { y0: [1, 0], t: Math.PI, dt: Math.PI / 400 })
    // at t = pi: x = -1, v = 0
    expect(s.y.at(-1)![0]).toBeCloseTo(-1, 8)
    expect(s.y.at(-1)![1]).toBeCloseTo(0, 8)
  })
  it('lands exactly on t when t is not a multiple of dt', () => {
    const s = solve((_t, y) => -y, { y0: 1, t: 1, dt: 0.3 })
    expect(s.t).toEqual([0, 0.3, 0.6, 0.8999999999999999, 1].map((v, i, a) => (i === a.length - 1 ? 1 : v)))
    expect(s.y.at(-1)!).toBeCloseTo(Math.exp(-1), 4)
  })
  it('remembers results for the same function and options, and keeps a bounded number', () => {
    let calls = 0
    const f = (_t: number, y: number) => (calls++, -y)
    const a = solve(f, { y0: 1, t: 1, dt: 0.5 })
    const n = calls
    expect(solve(f, { y0: 1, t: 1, dt: 0.5 })).toBe(a)
    expect(calls).toBe(n)
    for (let i = 0; i < 100; i++) solve(f, { y0: 1 + i / 1000, t: 1, dt: 0.5 })
    calls = 0
    solve(f, { y0: 1, t: 1, dt: 0.5 }) // the first result was pushed out, so this computes again
    expect(calls).toBeGreaterThan(0)
  })
  it('rejects bad options by saying which', () => {
    expect(() => solve((_t, y) => -y, { y0: 1, t: 1, dt: 0 })).toThrow(/dt must be a positive number/)
    expect(() => solve((_t, y) => -y, { y0: 1, t: -1, dt: 1 })).toThrow(/t must be zero or more/)
  })
})

describe('heat in a resistor', () => {
  it('Q = I^2 R', () => {
    // 100 A through 8 mohm: 100^2 x 0.008 = 80 W; doubling the current gives 4 x
    expect(jouleHeat(100, 0.008)).toBeCloseTo(80, 12)
    expect(jouleHeat(200, 0.008)).toBeCloseTo(320, 12)
    expect(jouleHeat(200, 0.008) / jouleHeat(100, 0.008)).toBeCloseTo(4, 12)
    expect(jouleHeat(0, 0.008)).toBe(0)
  })
})

// A 6 kg module at 900 J/(kg K): C = 5400 J/K, h A = 5 W/K, so tau = 1080 s. Surroundings 25 degC.
const module: LumpedBody = { capacity: 5400, conductance: 5, ambient: 25 }

describe('lumped body with cooling', () => {
  it('time constant and steady temperature', () => {
    expect(timeConstant(5400, 5)).toBe(1080)
    // 320 W / 5 W/K = 64 K above 25 degC
    expect(steadyTemperature(module, 320)).toBeCloseTo(89, 12)
    expect(steadyTemperature(module, 80)).toBeCloseTo(41, 12)
  })
  it('matches T_inf + (T0 - T_inf) e^-t/tau at hand-worked points', () => {
    // after one time constant: 89 - 64 e^-1 = 89 - 23.5442842 = 65.4557158
    expect(lumpedTemperature(module, 320, 1080)).toBeCloseTo(65.4557158, 6)
    // at t = 0 it is the start temperature; a warm start decays towards T_inf
    expect(lumpedTemperature(module, 320, 0)).toBe(25)
    expect(lumpedTemperature({ ...module, start: 60 }, 80, 1080)).toBeCloseTo(41 + 19 * Math.exp(-1), 10)
  })
  it('without loss it is a straight line: 320 W into 5400 J/K warms 0.059259 K/s', () => {
    const b = { ...module, conductance: 0 }
    expect(lumpedTemperature(b, 320, 100)).toBeCloseTo(25 + (320 * 100) / 5400, 10) // 30.92593
    expect(lumpedTimeToReach(b, 320, 45)).toBeCloseTo((5400 * 20) / 320, 10) // 337.5 s
  })
  it('time to reach 45 degC: tau ln((T_inf - T0)/(T_inf - limit))', () => {
    // 320 W: 1080 ln(64/44) = 1080 x 0.3746934 = 404.669 s
    expect(lumpedTimeToReach(module, 320, 45)).toBeCloseTo(404.669, 2)
    // putting that time back in gives the limit
    expect(lumpedTemperature(module, 320, lumpedTimeToReach(module, 320, 45)!)).toBeCloseTo(45, 9)
  })
  it('says null, not a number, when the limit is never reached', () => {
    expect(lumpedTimeToReach(module, 80, 45)).toBeNull() // settles at 41
    expect(lumpedTimeToReach(module, 100, 45)).toBeNull() // settles at exactly 45: reached only at infinity
    expect(lumpedTimeToReach(module, 0, 45)).toBeNull()
    expect(lumpedTimeToReach({ ...module, conductance: 0 }, 0, 45)).toBeNull()
    expect(lumpedTimeToReach({ ...module, start: 50 }, 0, 45)).toBe(0)
  })
  it('RK4 follows the closed form, and its error falls 16 times when dt is halved', () => {
    const err = (dt: number) => Math.abs(lumpedCurve(module, 320, { t: 1080, dt }).temperature.at(-1)! - 65.4557158)
    const e1 = err(240), e2 = err(120), e3 = err(60)
    expect(e1 / e2).toBeGreaterThan(14)
    expect(e1 / e2).toBeLessThan(18)
    expect(e2 / e3).toBeGreaterThan(14)
    expect(e2 / e3).toBeLessThan(18)
    expect(err(10)).toBeLessThan(1e-7)
  })
  it('stays stable and right when the sliders make tau short (h A large, C small)', () => {
    const quick: LumpedBody = { capacity: 100, conductance: 50, ambient: 20 } // tau = 2 s, solved with dt = 1 s
    const T = lumpedCurve(quick, 500, { t: 20, dt: 1 }).temperature.at(-1)!
    expect(T).toBeCloseTo(20 + 10 - 10 * Math.exp(-10), 3) // T_inf = 20 + 500/50 = 30
  })
  it('follows heat that changes with time: a ramp Q = 0.2 W/s x t', () => {
    // theta = T - 25 solves C theta' = a t - G theta, so theta = (a/G)(t - tau + tau e^-t/tau).
    // At t = tau = 1080 s: 0.04 x 1080 e^-1 = 15.8924 K, so T = 40.8924 degC
    const c = lumpedCurve(module, (t) => 0.2 * t, { t: 1080, dt: 2 })
    expect(c.temperature.at(-1)!).toBeCloseTo(40.8924, 3)
  })
  it('heat that jumps is only first-order accurate across the jump (a known limit, so keep steps in heat out of fast loops)', () => {
    const q = (t: number) => (t < 600 ? 80 : 320)
    const T600 = 41 - 16 * Math.exp(-600 / 1080)
    const exact = 89 + (T600 - 89) * Math.exp(-(1080 - 600) / 1080)
    const err = (dt: number) => Math.abs(lumpedCurve(module, q, { t: 1080, dt }).temperature.at(-1)! - exact)
    expect(err(0.5)).toBeLessThan(0.01)
    expect(err(0.25)).toBeLessThan(err(0.5))
  })
})

describe('coolant', () => {
  it('temperature rise: dT = Q / (mdot c)', () => {
    // 400 W into 0.05 kg/s of water at 4180 J/(kg K): 400 / 209 = 1.913876 K
    expect(coolantRise(400, 0.05, 4180)).toBeCloseTo(1.913876, 6)
    expect(coolantRise(0, 0, 4180)).toBe(0)
    expect(coolantRise(100, 0, 4180)).toBe(Infinity)
  })
  it('effective conductance G = mdot c (1 - e^-NTU)', () => {
    // UA = 50 W/K, mdot c = 100 W/K: 100 (1 - e^-0.5) = 39.346934 W/K
    expect(coolingConductance(50, 1, 100)).toBeCloseTo(39.346934, 5)
    // a very large flow cannot beat the surface: G tends to UA
    expect(coolingConductance(50, 1e9, 1)).toBeCloseTo(50, 4) // 50 - UA^2 / (2 mdot c)
    // almost no flow: G tends to mdot c
    expect(coolingConductance(50, 1e-3, 100)).toBeCloseTo(0.1, 8)
    expect(coolingConductance(50, 0, 4180)).toBe(0)
  })
  it('energy balance of the stream: heat taken = mdot c x rise = G (T - T_in) at steady state', () => {
    const ua = 60, mdot = 0.04, c = 4180
    const G = coolingConductance(ua, mdot, c)
    const Q = 300
    const T = 20 + Q / G // steady body temperature
    const outlet = T - (T - 20) * Math.exp(-ua / (mdot * c))
    expect(mdot * c * (outlet - 20)).toBeCloseTo(Q, 9)
  })
  it('a row of cells: coolant warms evenly, cell = local coolant + Q_cell / G_cell', () => {
    // 4 cells, 10 W each, 0.01 kg/s water: rise per cell 10 / 41.8 = 0.2392344 K; cell sits 10 / 2 = 5 K above its coolant
    const T = coolantRow({ cells: 4, heatPerCell: 10, inlet: 25, flow: 0.01, specificHeat: 4180, cellConductance: 2 })
    const dT = 10 / 41.8
    expect(T[0]).toBeCloseTo(25 + 0.5 * dT + 5, 10)
    expect(T[3]).toBeCloseTo(25 + 3.5 * dT + 5, 10)
    // coolant leaving the last cell has taken all the heat: total rise = 4 dT = 40 W / 41.8 W/K
    expect(4 * dT).toBeCloseTo(coolantRise(40, 0.01, 4180), 12)
  })
})

// Melting. Wax-in-module sample: solid 6000 J/K, liquid 7000 J/K, latent 100 kJ, melts at 40 degC, h A = 5 W/K, surroundings 25 degC.
const wax: MeltingBody = { capacitySolid: 6000, capacityLiquid: 7000, latent: 100000, meltAt: 40, conductance: 5, ambient: 25 }

/** Piecewise closed form, worked by hand: exponential to Tm, a plateau at constant net power, exponential towards T_inf. */
function exactMelt(b: MeltingBody, Q: number, t: number): number {
  const Ts = b.start ?? b.ambient
  const G = b.conductance
  const inf = b.ambient + Q / G
  const t1 = (b.capacitySolid / G) * Math.log((inf - Ts) / (inf - b.meltAt))
  const t2 = t1 + b.latent / (Q - G * (b.meltAt - b.ambient))
  if (t <= t1) return inf + (Ts - inf) * Math.exp((-t * G) / b.capacitySolid)
  if (t <= t2) return b.meltAt
  return inf + (b.meltAt - inf) * Math.exp((-(t - t2) * G) / b.capacityLiquid)
}

describe('melting (enthalpy method)', () => {
  it('temperature and liquid fraction as functions of enthalpy', () => {
    expect(temperatureAt(wax, -6000 * 15)).toBeCloseTo(25, 12)
    expect(temperatureAt(wax, 0)).toBe(40)
    expect(temperatureAt(wax, 50000)).toBe(40)
    expect(liquidFractionAt(wax, 50000)).toBe(0.5)
    expect(temperatureAt(wax, 100000 + 7000 * 5)).toBeCloseTo(45, 12)
    expect(liquidFractionAt(wax, -1)).toBe(0)
    expect(liquidFractionAt(wax, 1e9)).toBe(1)
    expect(temperatureAt(wax, enthalpyAt(wax, 33))).toBeCloseTo(33, 12)
    expect(temperatureAt(wax, enthalpyAt(wax, 51))).toBeCloseTo(51, 12)
  })

  it('hand-worked milestones at 200 W', () => {
    // reaches 40 degC after (6000/5) ln((65-25)/(65-40)) = 1200 ln 1.6 = 564.004 s
    // plateau lasts 100000 / (200 - 5 x 15) = 100000 / 125 = 800 s, so melting ends at 1364.004 s
    // then T = 65 - 25 e^-((t - 1364.004)/1400); one liquid time constant later (t = 2764.004 s) it is 65 - 25/e = 55.80301 degC
    const r = simulateMelting(wax, 200, { t: 3000, dt: 0.5 })
    const at = (s: number) => r.temperature[Math.round(s / 0.5)]!
    expect(at(500)).toBeCloseTo(65 - 40 * Math.exp(-500 / 1200), 3)
    expect(at(564)).toBeCloseTo(40, 1)
    expect(at(1000)).toBe(40) // on the plateau
    expect(r.liquid[Math.round(964 / 0.5)]!).toBeCloseTo(0.5, 3) // 400 s into the plateau: 400 / 800 melted
    expect(at(1364)).toBeCloseTo(40, 1)
    expect(at(2764)).toBeCloseTo(55.80301, 2)
    expect(r.liquid.at(-1)).toBe(1)
  })

  it('agrees with the piecewise closed form at many times, with the plateau where it should be', () => {
    const r = simulateMelting(wax, 200, { t: 3000, dt: 0.5 })
    let worst = 0
    for (let i = 0; i < r.t.length; i += 20) worst = Math.max(worst, Math.abs(r.temperature[i]! - exactMelt(wax, 200, r.t[i]!)))
    expect(worst).toBeLessThan(0.002) // K
  })

  it('does not depend on the time step: halve it and compare', () => {
    const sample = [0, 300, 564, 800, 1364, 1500, 2000, 3000]
    const run = (dt: number) => {
      const r = simulateMelting(wax, 200, { t: 3000, dt })
      return sample.map((s) => r.temperature[Math.round(s / dt)]!)
    }
    const coarse = run(4), mid = run(2), fine = run(1), finer = run(0.5)
    const worst = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i]!)))
    expect(worst(coarse, mid)).toBeLessThan(0.02) // K
    expect(worst(mid, fine)).toBeLessThan(0.005)
    expect(worst(fine, finer)).toBeLessThan(0.001)
    // the time it crosses 45 degC: 1364.004 + 1400 ln 1.25 = 1676.405 s
    const cross = (dt: number) => {
      const r = simulateMelting(wax, 200, { t: 3000, dt })
      return crossingTime(r.t, r.temperature, 45)!
    }
    expect(cross(1)).toBeCloseTo(1676.405, 1)
    expect(Math.abs(cross(2) - cross(1))).toBeLessThan(0.05)
    expect(Math.abs(cross(4) - cross(2))).toBeLessThan(0.2)
  })

  it('closes the energy balance: heat in = sensible + latent + lost, within 0.1 percent', () => {
    for (const [Q, T] of [[200, 3000], [200, 1000], [200, 1200], [150, 5000], [300, 2000]] as const) {
      const r = simulateMelting(wax, Q, { t: T, dt: 1 })
      const { in: ein, sensible, latent, lost } = r.energy
      expect(ein).toBeCloseTo(Q * T, 6) // Q t
      expect(Math.abs(ein - (sensible + latent + lost)) / ein).toBeLessThan(0.001)
    }
  })

  it('splits the energy right in a case worked by hand: 200 W for 3000 s', () => {
    // in 600 kJ. Latent 100 kJ (melted completely). Sensible: 6000 x 15 K + 7000 x (T_end - 40).
    // T_end = 65 - 25 e^-((3000 - 1364.004)/1400) = 65 - 25 x 0.31090 = 57.2275; sensible = 90000 + 7000 x 17.2275 = 210592 J.
    // Lost = 600000 - 100000 - 210592 = 289408 J
    const r = simulateMelting(wax, 200, { t: 3000, dt: 0.5 })
    expect(r.energy.latent).toBeCloseTo(100000, 6)
    expect(r.energy.sensible).toBeCloseTo(210592, -2)
    expect(r.energy.lost).toBeCloseTo(289408, -2)
  })

  it('measures the lost heat on its own: it matches the integral of G (T - ambient) from the closed-form curve', () => {
    const r = simulateMelting(wax, 200, { t: 3000, dt: 0.5 })
    let integral = 0
    const n = 30000 // midpoint rule on the exact curve
    for (let i = 0; i < n; i++) integral += 5 * (exactMelt(wax, 200, ((i + 0.5) * 3000) / n) - 25) * (3000 / n)
    expect(Math.abs(r.energy.lost - integral) / integral).toBeLessThan(0.001)
  })

  it('without loss the plateau lasts exactly m L / Q', () => {
    const b = { ...wax, conductance: 0 }
    // 200 W: reaches 40 degC after 6000 x 15 / 200 = 450 s; melts for 100000 / 200 = 500 s; then 200 / 7000 K/s
    const r = simulateMelting(b, 200, { t: 1500, dt: 0.5 })
    const at = (s: number) => r.temperature[Math.round(s / 0.5)]!
    expect(at(449)).toBeLessThan(40)
    expect(at(700)).toBe(40)
    expect(at(949)).toBe(40)
    expect(at(1000)).toBeCloseTo(40 + (200 * 50) / 7000, 2)
    expect(at(1450)).toBeCloseTo(40 + (200 * 500) / 7000, 2) // 54.2857
    expect(crossingTime(r.t, r.temperature, 45)).toBeCloseTo(950 + (5 * 7000) / 200, 2) // 1125 s
    expect(r.energy.lost).toBe(0)
  })

  it('never reaches the melting point when the heat is too low (settles at 25 + 50/5 = 35 degC)', () => {
    const r = simulateMelting(wax, 50, { t: 20000, dt: 5 })
    expect(Math.max(...r.temperature)).toBeLessThan(35.0001)
    expect(r.liquid.at(-1)).toBe(0)
    expect(r.energy.latent).toBe(0)
  })

  it('never finishes melting when the net power on the plateau is small: 76 W gives 1 W of net power', () => {
    // net = 76 - 5 x 15 = 1 W, so 100 kJ would take 100000 s; in 3000 s it has taken only what the plateau gives
    const r = simulateMelting(wax, 76, { t: 3000, dt: 1 })
    const t1 = 1200 * Math.log((25 + 76 / 5 - 25) / (25 + 76 / 5 - 40)) // 1200 ln(15.2 / 0.2) = 1200 ln 76 = 5199 s: never even starts in 3000 s
    expect(t1).toBeGreaterThan(3000)
    expect(r.liquid.at(-1)).toBe(0)
    const r2 = simulateMelting(wax, 76, { t: 9000, dt: 2 }) // after 5199 s it melts 1 J per second
    expect(r2.liquid.at(-1)!).toBeCloseTo((9000 - 1200 * Math.log(76)) / 100000, 3) // about 0.038
    expect(r2.liquid.at(-1)!).toBeLessThan(0.05)
  })

  it('starting liquid, above the melting point, cools without a plateau at first', () => {
    const b = { ...wax, start: 60 }
    const r = simulateMelting(b, 0, { t: 700, dt: 1 })
    // T = 25 + 35 e^-(t/1400) while liquid
    expect(r.temperature[700]).toBeCloseTo(25 + 35 * Math.exp(-0.5), 1)
    expect(r.liquid[0]).toBe(1)
  })

  it('more wax gives a longer plateau, in proportion', () => {
    const body = (kg: number): MeltingBody => ({ ...wax, capacitySolid: 5400 + 2000 * kg, capacityLiquid: 5400 + 2200 * kg, latent: 200000 * kg })
    const plateau = (kg: number) => {
      const r = simulateMelting(body(kg), 200, { t: 5000, dt: 1 })
      return r.temperature.filter((T) => T === 40).length // seconds on the plateau at dt = 1
    }
    // 0.5 kg: 100000 / 125 = 800 s; 1 kg: 1600 s
    expect(plateau(0.5)).toBeGreaterThan(795)
    expect(plateau(0.5)).toBeLessThan(805)
    expect(plateau(1) / plateau(0.5)).toBeCloseTo(2, 1)
    expect(plateau(0)).toBeLessThanOrEqual(1) // no wax: no plateau, at most the one sample that lands on 40 degC
  })
})

describe('reading curves', () => {
  it('crossing time is interpolated, not snapped to the grid', () => {
    expect(crossingTime([0, 10, 20], [0, 10, 30], 20)).toBe(15)
    expect(crossingTime([0, 10], [50, 60], 45)).toBe(0)
    expect(crossingTime([0, 10], [0, 10], 45)).toBeNull()
    expect(crossingTime([], [], 1)).toBeNull()
  })
  it('thin keeps the ends and no more than about the number asked for', () => {
    const a = Array.from({ length: 1001 }, (_, i) => i)
    const t = thin(a, 200)
    expect(t[0]).toBe(0)
    expect(t.at(-1)).toBe(1000)
    expect(t.length).toBeLessThanOrEqual(201)
    expect(thin([1, 2, 3], 10)).toEqual([1, 2, 3])
  })
})
