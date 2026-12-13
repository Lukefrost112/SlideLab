import { describe, expect, it } from 'vitest'
import { packGeometry, SAMPLE_BARRIER, SAMPLE_PACK, simulateSpread } from '../../src/live/spread.ts'

// Every reference value below is worked out by hand in the comment next to it.

describe('pack geometry', () => {
  it('square grid: 2 x 3 cells have 7 touching pairs (2 rows x 2 horizontal + 3 vertical)', () => {
    expect(packGeometry(2, 3, 'square').pairs).toHaveLength(7)
  })
  it('hex grid: an inner cell touches six, a cell at the left end of an even row touches three', () => {
    const g = packGeometry(5, 8, 'hex')
    const touching = (i: number) => g.pairs.filter(([a, b]) => a === i || b === i).length
    expect(touching(2 * 8 + 3)).toBe(6) // row 2, column 3: left, right, two above, two below
    expect(touching(2 * 8)).toBe(3) // row 2, column 0: right, one above, one below
    // touching cells are one pitch apart, and nothing else is
    for (const [i, j] of g.pairs) expect(Math.hypot(g.centres[i]![0] - g.centres[j]![0], g.centres[i]![1] - g.centres[j]![1])).toBeCloseTo(1, 12)
  })
})

describe('two cells against the exact solution', () => {
  // Two cells in a row, C = 50 J/K, G between them 0.25 W/K, G to the coolant 0.5 W/K each, coolant 20 degC.
  // The first starts at the trigger temperature 100 degC, the second at 20. The release is 0 J, so nothing is added.
  // u = T0 - 20, v = T1 - 20.   C u' = -Gc u - G (u - v),  C v' = -Gc v - G (v - u).
  // Sum s = u + v: C s' = -Gc s, so s = 80 e^(-a t), a = Gc / C = 0.01 per s.
  // Difference d = u - v: C d' = -(Gc + 2G) d, so d = 80 e^(-b t), b = (Gc + 2G) / C = 0.02 per s.
  // T0 = 20 + (s + d) / 2 = 20 + 40 (e^-at + e^-bt),  T1 = 20 + (s - d) / 2 = 20 + 40 (e^-at - e^-bt).
  // At t = 100 s: e^-1 = 0.3678794, e^-2 = 0.1353353. T0 = 20 + 40 x 0.5032147 = 40.128588, T1 = 20 + 40 x 0.2325441 = 29.301764.
  const two = { rows: 1, cols: 2, layout: 'square' as const, first: 0, capacity: 50, neighbourConductance: 0.25, coolantConductance: 0.5, coolantTemperature: 20, triggerTemperature: 100, releaseEnergy: 0, horizon: 200 }
  it('matches T0 and T1 at 100 s', () => {
    const T = simulateSpread(two).temperatureAt(100)
    expect(T[0]!).toBeCloseTo(40.128588, 3)
    expect(T[1]!).toBeCloseTo(29.301764, 3)
  })
  it('matches at a time between two stored samples (150.3 s)', () => {
    // e^-1.503 = 0.2224 ..., e^-3.006 = 0.04946 ... computed with the same formula
    const t = 150.3
    const a = Math.exp(-0.01 * t), b = Math.exp(-0.02 * t)
    const T = simulateSpread(two).temperatureAt(t)
    expect(T[0]!).toBeCloseTo(20 + 40 * (a + b), 3)
    expect(T[1]!).toBeCloseTo(20 + 40 * (a - b), 3)
  })
})

describe('energy balance', () => {
  // released = stored + lost to the coolant. One cell releases 50 kJ x (1 - 0.4) = 30 kJ, so N cells in runaway (all done) released 30 kJ N.
  it('closes within 0.5 % at the end of the sample run, which crosses the whole pack', () => {
    const r = simulateSpread()
    const e = r.energyAt(360)
    expect(r.countAt(360)).toBe(40)
    expect(e.released).toBeCloseTo(40 * 30000, 6) // 40 cells x 30 kJ = 1.2 MJ, every release is finished by 360 s
    expect(Math.abs(e.released - e.stored - e.lost) / e.released).toBeLessThan(0.005)
  })
  it('closes at several times, also while releases are running and with a barrier', () => {
    for (const barrier of [0, 0.5, SAMPLE_BARRIER]) {
      const r = simulateSpread({ barrier })
      for (const t of [5, 20, 80, 150, 300]) {
        const e = r.energyAt(t)
        expect(Math.abs(e.released - e.stored - e.lost)).toBeLessThan(0.005 * Math.max(e.released, 1))
      }
    }
  })
  it('a single cell: after 20 s of release the whole 30 kJ has been released', () => {
    expect(simulateSpread({ barrier: SAMPLE_BARRIER }).energyAt(20).released).toBeCloseTo(30000, 6)
  })
})

describe('time step', () => {
  it('half the step gives the same trigger times within 1 %', () => {
    for (const barrier of [0, 0.1]) {
      const a = simulateSpread({ barrier, dt: 0.5 })
      const b = simulateSpread({ barrier, dt: 0.25 })
      expect(a.countAt(360)).toBe(40)
      a.triggerTimes.forEach((t, i) => {
        expect(t).not.toBeNull()
        if (i !== SAMPLE_PACK.first) expect(Math.abs(t! - b.triggerTimes[i]!) / b.triggerTimes[i]!).toBeLessThan(0.01)
      })
    }
  })
  it('a step that is too long is shortened to half of C / sum of G, never run as asked', () => {
    // worst cell: 6 neighbours x 0.2 + 0.05 = 1.25 W/K, so C / sum G = 48 / 1.25 = 38.4 s and half of it is 19.2 s: the stored interval of 0.5 s is already shorter
    const r = simulateSpread({ dt: 100 })
    expect(r.step).toBeLessThanOrEqual(0.5)
    // a stiff pack: C 0.5 J/K, G 10 W/K per pair: C / sum G is about 0.01 s, the step must be at most half of it
    const stiff = simulateSpread({ capacity: 0.5, neighbourConductance: 10, coolantConductance: 10, dt: 0.5, horizon: 5 })
    expect(stiff.step).toBeLessThanOrEqual(0.5 * 0.5 / (6 * 10 + 10) + 1e-12)
    expect(stiff.temperatureAt(5).every((x) => Number.isFinite(x))).toBe(true)
  })
})

describe('spreading and stopping', () => {
  it('with zero neighbour conductance nothing spreads: only the first cell is ever in runaway', () => {
    const r = simulateSpread({ neighbourConductance: 0 })
    expect(r.countAt(360)).toBe(1)
    expect(r.triggerTimes.filter((x) => x !== null)).toEqual([0])
  })
  it('without a barrier the runaway crosses the pack: all 40 cells, the far column last', () => {
    const r = simulateSpread()
    expect(r.countAt(0)).toBe(1)
    expect(r.countAt(360)).toBe(40)
    const t = (row: number, col: number) => r.triggerTimes[row * 8 + col]!
    expect(t(2, 7)).toBeGreaterThan(t(2, 3)) // the heat travels from the first cell to the far end
    expect(t(2, 3)).toBeGreaterThan(t(2, 1))
    expect(t(2, 1)).toBeGreaterThan(30) // neighbours take tens of seconds, not milliseconds
    expect(Math.max(...r.triggerTimes.map((x) => x!))).toBeLessThan(360)
  })
  it('with the sample barrier it stops at the first cell, and no later one goes', () => {
    const r = simulateSpread({ barrier: SAMPLE_BARRIER })
    expect(r.countAt(360)).toBe(1)
    expect(r.countAt(60)).toBe(1)
    // the cells next to it get warm but stay below the trigger temperature all the time
    const peak = Math.max(...Array.from({ length: 73 }, (_, k) => r.temperatureAt(k * 5)[2 * 8 + 1]!))
    expect(peak).toBeLessThan(SAMPLE_PACK.triggerTemperature)
    expect(peak).toBeGreaterThan(SAMPLE_PACK.coolantTemperature + 5)
  })
  it('the count curve is a step curve from 0 to the horizon that ends at the count', () => {
    const c = simulateSpread().countCurve()
    expect(c[0]).toEqual([0, 0])
    expect(c.at(-1)).toEqual([360, 40])
    expect(c.some(([t, n]) => t === 0 && n === 1)).toBe(true)
  })
})

describe('determinism and checks', () => {
  it('the same inputs give identical output twice (also after the memory is bypassed by a copy of the inputs)', () => {
    const a = simulateSpread({ barrier: 0.2 })
    const b = simulateSpread({ ...SAMPLE_PACK, barrier: 0.2 })
    expect(b).toBe(a) // remembered
    const c = simulateSpread({ barrier: 0.2, horizon: 360, dt: 0.25 + 1e-12 }) // a different key: computed again
    expect(c).not.toBe(a)
    expect(c.temperatureAt(100.25)).toEqual(simulateSpread({ barrier: 0.2, horizon: 360, dt: 0.25 + 1e-12 }).temperatureAt(100.25))
    expect(a.temperatureAt(200)).toEqual(simulateSpread({ barrier: 0.2 }).temperatureAt(200))
    expect(a.triggerTimes).toEqual(b.triggerTimes)
  })
  it('refuses nonsense and says which input', () => {
    expect(() => simulateSpread({ capacity: 0 })).toThrow(/capacity must be a number above 0/)
    expect(() => simulateSpread({ barrier: 1.5 })).toThrow(/barrier must be between 0 and 1/)
    expect(() => simulateSpread({ first: 99 })).toThrow(/first must be a cell index/)
    expect(() => simulateSpread({ triggerTemperature: 20 })).toThrow(/triggerTemperature/)
    expect(() => simulateSpread({ neighbourConductance: Number.NaN })).toThrow(/neighbourConductance/)
  })
})

describe('sample values are plausible', () => {
  it('peak temperature of the first cell is several hundred degrees, not thousands', () => {
    const r = simulateSpread({ barrier: SAMPLE_BARRIER })
    const peak = Math.max(...Array.from({ length: 73 }, (_, k) => r.temperatureAt(k * 5)[SAMPLE_PACK.first]!))
    // adiabatic bound: 100 + 30000 / 48 = 725 degC; losses to the neighbours and the coolant take some of it
    expect(peak).toBeGreaterThan(450)
    expect(peak).toBeLessThan(725)
  })

  it('where it starts matters: from an edge or a corner it crosses the sample pack, from the middle six neighbours share the heat and it stops', () => {
    const gone = (first: number) => simulateSpread({ first }).countAt(1e9)
    expect([gone(16), gone(0), gone(2 * 8 + 3)]).toEqual([40, 40, 1])
  })
})
