import { describe, expect, it } from 'vitest'
import { maxTotal, stackColumns } from '../../src/components/extra/stack.ts'

const cats = ['2024', '2025']
const series = [{ label: 'Heat', values: [30, 20] }, { label: 'Work', values: [50, 0] }, { label: 'Loss', values: [20, 30] }]

describe('stackColumns', () => {
  it('stacks first series at the bottom, each part starting where the one before ended', () => {
    const [a, b] = stackColumns(cats, series)
    expect(a!.segments.map((s) => [s.from, s.to])).toEqual([[0, 30], [30, 80], [80, 100]])
    expect(b!.segments.map((s) => [s.from, s.to])).toEqual([[0, 20], [20, 20], [20, 50]])
    expect(a!.total).toBe(100)
    expect(b!.total).toBe(50)
    expect(maxTotal([a!, b!])).toBe(100)
  })
  it('keeps the original value of a part while the height is a share in percent mode', () => {
    const [, b] = stackColumns(cats, series, true)
    expect(b!.total).toBeCloseTo(100)
    expect(b!.segments[0]!.to).toBeCloseTo(40)
    expect(b!.segments[0]!.value).toBe(20)
    expect(b!.segments[1]!.to - b!.segments[1]!.from).toBe(0)
  })
  it('adds up to 100 in every column in percent mode', () => {
    for (const col of stackColumns(['a', 'b', 'c'], [{ label: 'x', values: [1, 7, 0.5] }, { label: 'y', values: [3, 1, 0.25] }], true)) expect(col.total).toBeCloseTo(100)
  })
  it('refuses negative, non-finite, wrong-length and empty-in-percent input, naming the part', () => {
    expect(() => stackColumns(cats, [{ label: 'Heat', values: [1, -2] }])).toThrow(/"Heat" at "2025" is -2.*cannot be negative/)
    expect(() => stackColumns(cats, [{ label: 'Heat', values: [1, NaN] }])).toThrow(/finite/)
    expect(() => stackColumns(cats, [{ label: 'Heat', values: [1] }])).toThrow(/1 values for 2 categories/)
    expect(() => stackColumns(cats, [{ label: 'Heat', values: [1, 1] }], true)).not.toThrow()
    expect(() => stackColumns(cats, [{ label: 'Heat', values: [0, 0] }], true)).toThrow(/add up to 0/)
  })
})
