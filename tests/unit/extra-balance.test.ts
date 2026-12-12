import { describe, expect, it } from 'vitest'
import { crossings, regions, sharedGrid, validateCurve, valueAt } from '../../src/components/extra/balance.ts'
import type { Pt } from '../../src/components/extra/balance.ts'

const up: Pt[] = [[0, 0], [4, 4]]          // y = x
const down: Pt[] = [[0, 4], [4, 0]]        // y = 4 - x

describe('crossings', () => {
  it('y = x and y = 4 - x cross at (2, 2)', () => {
    const c = crossings(up, down)
    expect(c).toHaveLength(1)
    expect(c[0]!.x).toBeCloseTo(2, 12); expect(c[0]!.y).toBeCloseTo(2, 12)
  })
  it('finds a crossing inside a segment of a curve with many points, in order', () => {
    const wave: Pt[] = [[0, 0], [1, 2], [2, 0], [3, 2], [4, 0]]
    const flat: Pt[] = [[0, 1], [4, 1]]
    const c = crossings(wave, flat)
    expect(c.map((p) => p.x)).toEqual([0.5, 1.5, 2.5, 3.5].map((v) => expect.closeTo(v, 12)))
  })
  it('works when the two curves have different points', () => {
    const a: Pt[] = [[0, 0], [10, 10]]
    const b: Pt[] = [[0, 8], [2, 6], [4, 4], [10, -2]]
    const c = crossings(a, b)
    expect(c).toHaveLength(1); expect(c[0]!.x).toBeCloseTo(4, 12)
  })
  it('parallel lines never cross, and a mere touch is not a crossing', () => {
    expect(crossings([[0, 0], [4, 4]], [[0, 1], [4, 5]])).toEqual([])
    expect(crossings([[0, 0], [2, 2], [4, 0]], [[0, 2], [4, 2]])).toEqual([])
  })
  it('a curve that meets another at a point and carries on to the other side crosses there', () => {
    const c = crossings([[0, 0], [2, 2], [4, 4]], [[0, 4], [2, 2], [4, 0]])
    expect(c).toHaveLength(1); expect(c[0]!.x).toBe(2)
  })
})

describe('regions', () => {
  it('the two triangles between y = x and y = 4 - x are 4 each, b on top first, then a', () => {
    const r = regions(up, down)
    expect(r.map((x) => x.top)).toEqual(['b', 'a'])
    expect(r[0]!.area).toBeCloseTo(4, 12); expect(r[1]!.area).toBeCloseTo(4, 12)
    expect([r[0]!.from, r[0]!.to, r[1]!.from, r[1]!.to].map((v) => Number(v.toFixed(9)))).toEqual([0, 2, 2, 4])
  })
  it('no crossing means one region over the whole shared range', () => {
    const r = regions([[0, 0], [4, 4]], [[1, 0], [3, 0]])
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ from: 1, to: 3, top: 'a' })
    expect(r[0]!.area).toBeCloseTo(4, 12) // y = x from 1 to 3 over 0: (1 + 3) / 2 x 2
  })
  it('the areas add up to the integral of |a - b| even with a kink inside a region', () => {
    const a: Pt[] = [[0, 5], [2, 1], [4, 5]]
    const b: Pt[] = [[0, 0], [4, 0]]
    const total = regions(a, b).reduce((s, x) => s + x.area, 0)
    expect(total).toBeCloseTo(12, 12) // two trapezoids: (5 + 1) / 2 x 2 each
  })
})

describe('helpers and checks', () => {
  it('valueAt is linear between points and undefined outside', () => {
    expect(valueAt([[0, 0], [2, 4], [4, 4]], 1)).toBe(2)
    expect(valueAt([[0, 0], [2, 4]], 3)).toBeUndefined()
  })
  it('the grid has every x of either curve inside the shared range', () => {
    expect(sharedGrid([[0, 0], [1, 1], [5, 5]], [[2, 0], [3, 0], [9, 1]])).toEqual([2, 3, 5])
  })
  it('refuses short, non-finite or non-increasing curves and curves with no shared range', () => {
    expect(() => validateCurve('a', [[0, 0]])).toThrow(/at least 2/)
    expect(() => validateCurve('a', [[0, 0], [1, NaN]])).toThrow(/finite/)
    expect(() => validateCurve('a', [[0, 0], [0, 1]])).toThrow(/x goes up/)
    expect(() => regions([[0, 0], [1, 1]], [[2, 0], [3, 1]])).toThrow(/share no x range/)
  })
})
