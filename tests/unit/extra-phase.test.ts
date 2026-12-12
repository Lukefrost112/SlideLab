import { describe, expect, it } from 'vitest'
import { checkProcess, enclosedArea, processArea, processPoints, resolvePath } from '../../src/components/extra/phase.ts'
import type { Pt } from '../../src/components/extra/phase.ts'

// numerical integral of y dx along a polyline (trapezoids), to cross-check the exact formulas
const trapezoids = (pts: readonly Pt[]) => pts.slice(1).reduce((s, p, i) => s + ((p[1] + pts[i]![1]) / 2) * (p[0] - pts[i]![0]), 0)

describe('processArea (x = volume, y = pressure, work done by the gas)', () => {
  it('isobaric: p dV, 100 x 2 = 200', () => expect(processArea('isobaric', [1, 100], [3, 100])).toBe(200))
  it('isochoric: no change of volume, no work', () => expect(processArea('isochoric', [3, 100], [3, 50])).toBe(0))
  it('compression is negative: 50 from 3 to 1 is -100', () => expect(processArea('isobaric', [3, 50], [1, 50])).toBe(-100))
  it('line: trapezoid, (100 + 50) / 2 x 2 = 150', () => expect(processArea('line', [1, 100], [3, 50])).toBe(150))
  it('isothermal: p1 V1 ln(V2 / V1), 100 ln 2 = 69.3147', () => expect(processArea('isothermal', [1, 100], [2, 50])).toBeCloseTo(100 * Math.LN2, 10))
  it('adiabatic: (p2 V2 - p1 V1) / (1 - gamma), by hand for gamma 1.4', () => {
    const p2 = 100 / 2 ** 1.4
    expect(processArea('adiabatic', [1, 100], [2, p2], 1.4)).toBeCloseTo((p2 * 2 - 100) / (1 - 1.4), 10)
    expect(processArea('adiabatic', [1, 100], [2, p2], 1.4)).toBeCloseTo(60.5, 1)
  })
  it('the exact formulas agree with integrating the drawn curve', () => {
    const iso: [Pt, Pt] = [[1, 100], [4, 25]]
    expect(trapezoids(processPoints('isothermal', iso[0], iso[1], 1.4, 400))).toBeCloseTo(processArea('isothermal', iso[0], iso[1]), 3)
    const ad: [Pt, Pt] = [[1, 100], [3, 100 / 3 ** 1.4]]
    expect(trapezoids(processPoints('adiabatic', ad[0], ad[1], 1.4, 400))).toBeCloseTo(processArea('adiabatic', ad[0], ad[1], 1.4), 3)
  })
})

describe('processPoints', () => {
  it('starts and ends exactly on the states', () => {
    for (const kind of ['isothermal', 'adiabatic'] as const) {
      const b: Pt = kind === 'isothermal' ? [4, 25] : [4, 100 / 4 ** 1.4]
      const pts = processPoints(kind, [1, 100], b, 1.4)
      expect(pts[0]).toEqual([1, 100]); expect(pts.at(-1)).toEqual(b)
    }
  })
  it('an adiabat falls faster than an isotherm from the same point', () => {
    const iso = processPoints('isothermal', [1, 100], [2, 50])
    const ad = processPoints('adiabatic', [1, 100], [2, 100 / 2 ** 1.4], 1.4)
    expect(ad.at(-1)![1]).toBeLessThan(iso.at(-1)![1])
  })
})

describe('checkProcess refuses what cannot happen, naming the states and the numbers', () => {
  it('isobaric with different pressures', () => expect(() => checkProcess('isobaric', [1, 100], [2, 90], ['A', 'B'])).toThrow(/A has y = 100 and B has y = 90/))
  it('isochoric with different volumes', () => expect(() => checkProcess('isochoric', [1, 100], [2, 90], ['A', 'B'])).toThrow(/x fixed/))
  it('isothermal when pV differs', () => expect(() => checkProcess('isothermal', [1, 100], [2, 40], ['A', 'B'])).toThrow(/A gives 100 and B gives 80/))
  it('isothermal when pV matches within a typing slip', () => expect(() => checkProcess('isothermal', [1, 100], [2, 50.1], ['A', 'B'])).not.toThrow())
  it('adiabatic needs gamma above 1', () => {
    expect(() => checkProcess('adiabatic', [1, 100], [2, 38], ['A', 'B'])).toThrow(/gamma above 1/)
    expect(() => checkProcess('adiabatic', [1, 100], [2, 50], ['A', 'B'], 1)).toThrow(/gamma above 1/)
  })
  it('adiabatic with the wrong end pressure', () => expect(() => checkProcess('adiabatic', [1, 100], [2, 50], ['A', 'B'], 1.4)).toThrow(/x\^1.4 equal/))
  it('a power-law process at zero or below', () => expect(() => checkProcess('isothermal', [0, 100], [2, 0], ['A', 'B'])).toThrow(/above 0/))
  it('a process that goes nowhere', () => expect(() => checkProcess('line', [1, 1], [1, 1], ['A', 'B'])).toThrow(/same point/))
  it('non-finite numbers', () => expect(() => checkProcess('line', [1, NaN], [1, 1], ['A', 'B'])).toThrow(/finite/))
})

describe('resolvePath', () => {
  const states = { A: [1, 100], B: [3, 100], C: [3, 50], D: [1, 50] } as Record<string, Pt>
  const loop = [
    { from: 'A', to: 'B', kind: 'isobaric' as const },
    { from: 'B', to: 'C', kind: 'isochoric' as const },
    { from: 'C', to: 'D', kind: 'isobaric' as const },
    { from: 'D', to: 'A', kind: 'isochoric' as const },
  ]
  it('rectangle cycle: 200 - 100 = 100 net, the area of the rectangle, and it is closed', () => {
    const r = resolvePath(states, loop)
    expect(r.closed).toBe(true)
    expect(r.steps.map((s) => s.area)).toEqual([200, 0, -100, 0])
    expect(r.net).toBe(100)
    expect(enclosedArea(['A', 'B', 'C', 'D'].map((k) => states[k]!))).toBe(100)
  })
  it('net work equals the enclosed area for a cycle with curves (isotherm, isobar, adiabat back)', () => {
    // 1: (1,100)  2: (2,100) isobaric  3: (4,50) isothermal needs pV equal: (2,100) -> (4,50)  4: back by a line
    const s: Record<string, Pt> = { P: [1, 100], Q: [2, 100], R: [4, 50], S: [1, 100] }
    void s
    const st: Record<string, Pt> = { P: [1, 100], Q: [2, 100], R: [4, 50] }
    const r = resolvePath(st, [{ from: 'P', to: 'Q', kind: 'isobaric' }, { from: 'Q', to: 'R', kind: 'isothermal' }, { from: 'R', to: 'P', kind: 'line' }])
    // exact: 100 + 200 ln 2 - ((50 + 100) / 2) x 3 = 100 + 138.629 - 225 = 13.629
    expect(r.net).toBeCloseTo(100 + 200 * Math.LN2 - 225, 9)
    // and the drawn curve's polygon encloses the same area
    const poly = r.steps.flatMap((x) => x.points.slice(0, -1))
    expect(enclosedArea(poly)).toBeCloseTo(r.net, 1)
  })
  it('an open path is not closed and has no enclosed area to show', () => {
    expect(resolvePath(states, loop.slice(0, 2)).closed).toBe(false)
  })
  it('refuses unknown states, broken order, a wrong kind, too little input', () => {
    expect(() => resolvePath(states, [{ from: 'A', to: 'Z', kind: 'line' }])).toThrow(/state "Z" that does not exist.*A, B, C, D/)
    expect(() => resolvePath(states, [loop[0]!, loop[2]!])).toThrow(/process 2 starts at C, but the one before ended at B/)
    expect(() => resolvePath(states, [{ from: 'A', to: 'B', kind: 'isochoric' }])).toThrow(/x fixed/)
    expect(() => resolvePath(states, [{ from: 'A', to: 'B', kind: 'weird' as never }])).toThrow(/not one of/)
    expect(() => resolvePath({ A: [1, 1] }, [])).toThrow(/at least 2 states/)
    expect(() => resolvePath(states, [])).toThrow(/at least one process/)
  })
})
