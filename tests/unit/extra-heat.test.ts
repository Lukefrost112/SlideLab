import { describe, expect, it } from 'vitest'
import { bestInk, binEdges, binOf, contrastRatio, heatDomain, parseRgb } from '../../src/components/extra/heat.ts'

describe('binOf', () => {
  it('splits the range into equal bins and clamps the ends', () => {
    expect(binOf(0, 0, 70, 7)).toBe(0)
    expect(binOf(9.99, 0, 70, 7)).toBe(0)
    expect(binOf(10, 0, 70, 7)).toBe(1)
    expect(binOf(69.9, 0, 70, 7)).toBe(6)
    expect(binOf(70, 0, 70, 7)).toBe(6)
    expect(binOf(-5, 0, 70, 7)).toBe(0)
    expect(binOf(500, 0, 70, 7)).toBe(6)
  })
  it('puts a flat range in the middle bin', () => {
    expect(binOf(3, 3, 3, 7)).toBe(3)
  })
  it('has edges that start and end on the range', () => {
    const e = binEdges(20, 90, 7)
    expect(e).toHaveLength(8)
    expect(e[0]).toBe(20)
    expect(e[7]).toBeCloseTo(90)
  })
})

describe('heatDomain', () => {
  it('is the data range, or the one given', () => {
    expect(heatDomain([[1, 5], [null, 9]], {})).toEqual({ lo: 1, hi: 9 })
    expect(heatDomain([[1, 5]], { domain: [0, 10] })).toEqual({ lo: 0, hi: 10 })
  })
  it('is symmetric about the middle for a diverging scale, so the middle colour means the middle', () => {
    expect(heatDomain([[-2, 5], [1, 3]], { diverging: true })).toEqual({ lo: -5, hi: 5 })
    expect(heatDomain([[10, 14]], { diverging: true, mid: 10 })).toEqual({ lo: 6, hi: 14 })
    expect(binOf(0, -5, 5, 7)).toBe(3)
  })
  it('refuses nothing to colour, non-finite values and an upside-down domain', () => {
    expect(() => heatDomain([[null]], {})).toThrow(/every cell is null/)
    expect(() => heatDomain([[1, NaN]], {})).toThrow(/finite numbers, or null/)
    expect(() => heatDomain([[1, 2]], { domain: [5, 5] })).toThrow(/smaller to a larger/)
  })
})

describe('ink', () => {
  it('parses rgb strings', () => {
    expect(parseRgb('rgb(12, 34, 56)')).toEqual([12, 34, 56])
    expect(parseRgb('rgba(255, 0, 0, 0.5)')).toEqual([255, 0, 0])
    expect(parseRgb('#fff')).toBeNull()
  })
  it('knows the extremes of contrast', () => {
    expect(contrastRatio([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5)
  })
  it('picks the readable ink for light and dark fills', () => {
    const inks: [number, number, number][] = [[20, 20, 20], [250, 250, 250]]
    expect(bestInk([251, 220, 210], inks)).toBe(0)
    expect(bestInk([90, 22, 11], inks)).toBe(1)
  })
})

import { readFileSync } from 'node:fs'
describe('every colour step of every theme has a readable ink', () => {
  const css = readFileSync('src/theme.css', 'utf8')
  const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]
  for (const m of css.matchAll(/:where\(([^)]*)\)\s*\{([^}]*)\}/g)) {
    const body = m[2]!
    if (!body.includes('--seq-1')) continue
    const fg = /--color-fg: (#\w{6})/.exec(body)?.[1], bg = /--color-bg: (#\w{6})/.exec(body)?.[1]
    for (const ramp of ['seq', 'div']) {
      it(`${m[1]!.slice(0, 60)} ${ramp}`, () => {
        const inks = [hex(fg!), hex(bg!), [255, 255, 255], [0, 0, 0]] as [number, number, number][]
        for (let k = 1; k <= 7; k++) {
          const fill = hex(new RegExp(`--${ramp}-${k}: (#\\w{6})`).exec(body)![1]!)
          const best = Math.max(...inks.map((c) => contrastRatio(fill, c)))
          expect(best, `${ramp}-${k}`).toBeGreaterThanOrEqual(4.5)
        }
      })
    }
  }
})
