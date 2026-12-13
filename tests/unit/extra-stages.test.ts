import { describe, expect, it } from 'vitest'
import { clipCurve, curveAt, stageRanges, validateCurve } from '../../src/components/extra/stages.ts'

const stages = [{ from: 60, label: 'Onset' }, { from: 90, label: 'Venting' }, { from: 130, label: 'Runaway' }]

describe('stageRanges', () => {
  it('each stage ends where the next starts, the last at end', () => {
    expect(stageRanges(stages, 200).map((r) => [r.from, r.to])).toEqual([[60, 90], [90, 130], [130, 200]])
  })
  it('refuses stages out of order, a too-low end, and too few or too many', () => {
    expect(() => stageRanges([stages[1]!, stages[0]!], 200)).toThrow(/starts at 60, not above "Venting" at 90/)
    expect(() => stageRanges(stages, 130)).toThrow(/end must be above/)
    expect(() => stageRanges([stages[0]!], 200)).toThrow(/at least 2/)
    expect(() => stageRanges(Array.from({ length: 8 }, (_, i) => ({ from: i, label: 'x' + i })), 20)).toThrow(/at most 7/)
  })
})

describe('curve', () => {
  const c = [[60, 0], [90, 10], [130, 50], [200, 400]] as const
  it('clips at a value inside a segment by interpolation: at 110 it is 30', () => {
    const out = clipCurve(c, 110)
    expect(out.at(-1)).toEqual([110, 30])
    expect(out).toHaveLength(3)
  })
  it('clips exactly at a point, before the start and past the end', () => {
    expect(clipCurve(c, 90).at(-1)).toEqual([90, 10])
    expect(clipCurve(c, 10)).toEqual([[60, 0]])
    expect(clipCurve(c, 999)).toHaveLength(4)
  })
  it('values are linear between points and undefined outside', () => {
    expect(curveAt(c, 165)).toBeCloseTo(225, 10)
    expect(curveAt(c, 50)).toBeUndefined()
  })
  it('refuses a curve that is too short, not finite, outside the axis or not going right', () => {
    expect(() => validateCurve([[60, 1]], [60, 200])).toThrow(/at least 2/)
    expect(() => validateCurve([[60, 1], [70, NaN]], [60, 200])).toThrow(/finite/)
    expect(() => validateCurve([[60, 1], [300, 2]], [60, 200])).toThrow(/outside the axis/)
    expect(() => validateCurve([[60, 1], [60, 2]], [60, 200])).toThrow(/not above the one before/)
    expect(() => validateCurve(c as never, [60, 200])).not.toThrow()
  })
})
