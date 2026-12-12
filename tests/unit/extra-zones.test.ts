import { describe, expect, it } from 'vitest'
import { validateZones, zoneFraction, zoneIndex, zoneSpans, zonesDomain } from '../../src/components/extra/zones.ts'

const Z = [{ from: 0, to: 15, label: 'Cold' }, { from: 15, to: 35, label: 'Ideal' }, { from: 35, to: 60, label: 'Hot' }, { from: 60, to: 80, label: 'Runaway' }]

describe('zones', () => {
  it('knows its domain and puts a value in its range, boundaries going up', () => {
    expect(zonesDomain(Z)).toEqual([0, 80])
    expect([0, 14.9, 15, 34.9, 35, 59, 60, 80].map((v) => zoneIndex(Z, v))).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
  it('places a value along the bar by value, or inside its own range when even', () => {
    expect(zoneFraction(Z, 20)).toBeCloseTo(0.25, 12)
    expect(zoneFraction(Z, 80)).toBe(1)
    expect(zoneFraction(Z, 25, true)).toBeCloseTo((1 + 0.5) / 4, 12) // halfway through the second of four
    expect(zoneFraction(Z, 0, true)).toBe(0)
  })
  it('spans add up to the whole bar, both ways', () => {
    for (const even of [false, true]) {
      const s = zoneSpans(Z, even)
      expect(s.reduce((a, x) => a + x.w, 0)).toBeCloseTo(1, 12)
      s.slice(1).forEach((x, i) => expect(x.x).toBeCloseTo(s[i]!.x + s[i]!.w, 12))
    }
  })
  it('refuses gaps, overlaps, reversed ranges, too few or too many, and values outside', () => {
    expect(() => validateZones([Z[0]!, { from: 20, to: 35, label: 'X' }])).toThrow(/gap between "Cold".*"X"/)
    expect(() => validateZones([Z[0]!, { from: 10, to: 35, label: 'X' }])).toThrow(/overlap/)
    expect(() => validateZones([{ from: 5, to: 5, label: 'Flat' }, Z[1]!])).toThrow(/must go up/)
    expect(() => validateZones([Z[0]!])).toThrow(/2 to 6/)
    expect(() => zoneIndex(Z, 81)).toThrow(/outside/)
    expect(() => zoneIndex(Z, NaN)).toThrow(/outside/)
    expect(() => validateZones(Z)).not.toThrow()
  })
})
