import { describe, expect, it } from 'vitest'
import { fillOf, percentText, unitGrid, unitPos, validateCounts, validateTotal } from '../../src/components/extra/units.ts'

describe('units', () => {
  it('100 things in a wide box make a 10 x 10 grid, with no empty place', () => {
    const g = unitGrid(100, 1000, 640, 'square')
    expect(g.cols).toBe(10); expect(g.rows).toBe(10)
  })
  it('the grid fits the box, is centred, and holds every thing', () => {
    for (const [n, w, h, s] of [[100, 1000, 640, 'square'], [8, 1200, 500, 'cell'], [37, 900, 600, 'dot'], [250, 1400, 700, 'square']] as const) {
      const g = unitGrid(n, w, h, s)
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n)
      const gw = g.cols * g.w + (g.cols - 1) * g.gapX, gh = g.rows * g.h + (g.rows - 1) * g.gapY
      expect(gw).toBeLessThanOrEqual(w + 1e-6); expect(gh).toBeLessThanOrEqual(h + 1e-6)
      expect(g.x0).toBeCloseTo((w - gw) / 2, 6); expect(g.y0).toBeCloseTo((h - gh) / 2, 6)
    }
  })
  it('8 battery cells in a wide, low box stand in one row', () => {
    const g = unitGrid(8, 1200, 300, 'cell')
    expect(g.rows).toBe(1); expect(g.cols).toBe(8)
  })
  it('reading order: thing 0 top-left, thing cols on the second row', () => {
    const g = unitGrid(100, 1000, 640, 'square')
    const a = unitPos(g, 0), b = unitPos(g, 1), c = unitPos(g, 10)
    expect(b.x).toBeGreaterThan(a.x); expect(b.y).toBe(a.y)
    expect(c.x).toBe(a.x); expect(c.y).toBeGreaterThan(a.y)
  })
  it('a count of 36.5 fills 36 things and half of the next, and nothing after', () => {
    expect(fillOf(0, 36.5)).toBe(1); expect(fillOf(35, 36.5)).toBe(1)
    expect(fillOf(36, 36.5)).toBeCloseTo(0.5, 12); expect(fillOf(37, 36.5)).toBe(0)
    expect(fillOf(0, 0)).toBe(0)
    const total = Array.from({ length: 100 }, (_, i) => fillOf(i, 36.5)).reduce((a, b) => a + b, 0)
    expect(total).toBeCloseTo(36.5, 12)
  })
  it('percent', () => {
    expect(percentText(36, 100)).toBe('36 %'); expect(percentText(5, 8)).toBe('63 %'); expect(percentText(0.4, 100)).toBe('0.4 %'); expect(percentText(100, 100)).toBe('100 %')
  })
  it('refuses a total that is not a whole number from 1 to 400, and counts off the grid', () => {
    expect(() => validateTotal(0)).toThrow(/1 to 400/); expect(() => validateTotal(2.5)).toThrow(); expect(() => validateTotal(401)).toThrow()
    expect(() => validateCounts({ a: 101 }, 100)).toThrow(/outside 0 to 100/)
    expect(() => validateCounts({ a: -1 }, 100)).toThrow()
    expect(() => validateCounts({}, 100)).toThrow(/at least one/)
    expect(() => validateCounts({ a: 0, b: 100, c: 36.5 }, 100)).not.toThrow()
  })
})
