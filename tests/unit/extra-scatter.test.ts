import { describe, expect, it } from 'vitest'
import { linearFit, placeGroupTags } from '../../src/components/extra/scatter.ts'

describe('linearFit', () => {
  it('matches a hand calculation', () => {
    // x mean 3, y mean 4; Sxy = 6, Sxx = 10, Syy = 6 -> slope 0.6, intercept 2.2, r2 = 36 / 60
    const f = linearFit([[1, 2], [2, 4], [3, 5], [4, 4], [5, 5]])
    expect(f.slope).toBeCloseTo(0.6, 12)
    expect(f.intercept).toBeCloseTo(2.2, 12)
    expect(f.r2).toBeCloseTo(0.6, 12)
  })
  it('is exact for points on a line', () => {
    const f = linearFit([[0, 1], [2, 5], [4, 9]])
    expect(f.slope).toBeCloseTo(2)
    expect(f.intercept).toBeCloseTo(1)
    expect(f.r2).toBeCloseTo(1)
  })
  it('gives r2 of 1 for a flat line and refuses what cannot be fitted', () => {
    expect(linearFit([[0, 3], [1, 3]]).r2).toBe(1)
    expect(() => linearFit([[1, 1]])).toThrow(/at least 2 points/)
    expect(() => linearFit([[2, 1], [2, 5]])).toThrow(/different x/)
  })
})

describe('placeGroupTags', () => {
  it('leaves tags that do not collide above their groups', () => {
    expect(placeGroupTags([{ x: 100, y: 300 }, { x: 600, y: 300 }], [120, 120], 36, 30)).toEqual([270, 270])
  })
  it('moves a colliding tag up until it clears', () => {
    const ys = placeGroupTags([{ x: 100, y: 300 }, { x: 140, y: 290 }], [120, 120], 36, 30)
    expect(Math.abs(ys[0]! - ys[1]!)).toBeGreaterThanOrEqual(36)
  })
})
