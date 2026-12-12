import { describe, expect, it } from 'vitest'
import { axisTicks, formatNumber, labelRoom, linearTicks, logTicks, makeScale, niceDomain, spreadLabels, timeTicks } from '../../src/components/chart/scales.ts'

describe('linear ticks', () => {
  it('uses steps of 1, 2 or 5', () => {
    expect(linearTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10])
    expect(linearTicks(0, 1, 5)).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1])
    expect(linearTicks(0, 1000, 4)).toEqual([0, 200, 400, 600, 800, 1000])
  })
  it('rounds a domain outwards', () => {
    expect(niceDomain(0.3, 9.4, 5)).toEqual([0, 10])
    expect(niceDomain(12, 87, 5)).toEqual([0, 100])
  })
  it('does not leave float noise', () => {
    expect(linearTicks(0, 0.5, 5)).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5])
  })
})
describe('log ticks', () => {
  it('gives the powers of ten inside the domain', () => {
    expect(logTicks(1, 1000)).toEqual([1, 10, 100, 1000])
    expect(logTicks(3, 5000)).toEqual([10, 100, 1000])
  })
  it('maps decades evenly', () => {
    const s = makeScale('log', [1, 100], [0, 200])
    expect(s(10)).toBeCloseTo(100)
  })
  it('refuses zero', () => {
    expect(() => makeScale('log', [0, 10], [0, 1])).toThrow(/above 0/)
  })
})
describe('time ticks', () => {
  it('picks years for a decade', () => {
    const { ticks, unit } = timeTicks(Date.UTC(2010, 5, 1), Date.UTC(2020, 5, 1), 6)
    expect(unit).toBe('year')
    expect(ticks[0]).toBe(Date.UTC(2012, 0, 1))
    expect(ticks.length).toBeGreaterThanOrEqual(4)
  })
  it('picks months for a year', () => {
    const r = timeTicks(Date.UTC(2021, 0, 1), Date.UTC(2021, 11, 31), 6)
    expect(r.unit).toBe('month')
    expect(r.ticks.every((t) => new Date(t).getUTCDate() === 1)).toBe(true)
  })
  it('labels', () => {
    expect(axisTicks('time', [Date.UTC(2010, 0, 1), Date.UTC(2020, 0, 1)], 5, false).map((t) => t.label)[0]).toBe('2010')
  })
})
describe('number format', () => {
  it('matches decimals to the step', () => {
    expect(formatNumber(2, 0.5)).toBe('2.0')
    expect(formatNumber(1200, 1)).toBe('1,200')
    expect(formatNumber(1200000, 1, true)).toBe('1.2M')
    expect(formatNumber(-3, 1)).toBe('−3')
  })
})
describe('spreadLabels', () => {
  it('keeps order and separates overlapping labels', () => {
    const out = spreadLabels([100, 102, 104], 30, 0, 500)
    expect(out[1]! - out[0]!).toBeGreaterThanOrEqual(29.9)
    expect(out[2]! - out[1]!).toBeGreaterThanOrEqual(29.9)
    expect(out[0]).toBeLessThan(out[1]!)
  })
  it('stays inside the bounds', () => {
    const out = spreadLabels([5, 8], 30, 0, 500)
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0)
  })
  it('returns results in the original order', () => {
    const out = spreadLabels([300, 100], 30, 0, 500)
    expect(out[0]).toBeGreaterThan(out[1]!)
  })
})
describe('labelRoom', () => {
  it('is nothing without labels and grows with the longest one', () => {
    expect(labelRoom([])).toBe(0)
    expect(labelRoom(['Warm', 'Cool'])).toBe(labelRoom(['Cool']))
    expect(labelRoom(['Warmer'])).toBeGreaterThan(labelRoom(['Warm']))
  })
  it('leaves room for a wide font: 30 px semibold, 20 px a character, plus the 24 px gap', () => {
    expect(labelRoom(['Warm'])).toBeGreaterThanOrEqual(4 * 20 + 24)
  })
  it('is capped', () => {
    expect(labelRoom(['x'.repeat(100)])).toBe(380)
  })
})
