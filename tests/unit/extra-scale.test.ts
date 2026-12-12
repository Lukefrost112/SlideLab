import { describe, expect, it } from 'vitest'
import { formatRatio, formatValue, placeLabels, ratioOf, scaleDomain, scalePos, scaleTicks, validateScale } from '../../src/components/extra/scale.ts'

describe('scale', () => {
  it('writes values with SI prefixes and three digits', () => {
    expect(formatValue(2e-5, 'm')).toBe('20 µm')
    expect(formatValue(0.7, 'm')).toBe('700 mm')
    expect(formatValue(1.5, 'kg')).toBe('1.5 kg')
    expect(formatValue(1500, 'm')).toBe('1.5 km')
    expect(formatValue(1, 'm')).toBe('1 m')
    expect(formatValue(999.9, 'm')).toBe('1 km')
    expect(formatValue(3.6e6, 'J', false)).toBe('3.6×10⁶ J')
    expect(formatValue(250, 'K', false)).toBe('250 K')
    expect(formatValue(0, 'm')).toBe('0 m')
    expect(() => formatValue(NaN)).toThrow(/finite/)
  })
  it('log domain: whole powers of ten around the values, at least one decade', () => {
    const items = [{ name: 'a', value: 2e-6 }, { name: 'b', value: 0.4 }, { name: 'c', value: 3 }]
    expect(scaleDomain(items, 'log')).toEqual([1e-6, 10])
    expect(scaleDomain([{ name: 'a', value: 10 }, { name: 'b', value: 10 }].map((x, i) => ({ ...x, name: x.name + i })), 'log')).toEqual([10, 100])
  })
  it('log position: equal ratios are equal distances, the ends are 0 and 1', () => {
    const d: [number, number] = [1e-6, 1]
    expect(scalePos(1e-6, d, 'log')).toBeCloseTo(0, 12)
    expect(scalePos(1, d, 'log')).toBeCloseTo(1, 12)
    expect(scalePos(1e-3, d, 'log')).toBeCloseTo(0.5, 12)
    expect(scalePos(1e-2, d, 'log') - scalePos(1e-3, d, 'log')).toBeCloseTo(scalePos(1, d, 'log') - scalePos(1e-1, d, 'log'), 12)
    expect(() => scalePos(0, d, 'log')).toThrow()
  })
  it('linear: 0 to a nice top, evenly placed', () => {
    const items = [{ name: 'a', value: 12 }, { name: 'b', value: 87 }]
    const d = scaleDomain(items, 'linear')
    expect(d[0]).toBe(0); expect(d[1]).toBeGreaterThanOrEqual(87)
    expect(scalePos(d[1] / 2, d, 'linear')).toBeCloseTo(0.5, 12)
    const t = scaleTicks(d, 'linear')
    expect(t[0]).toBe(0); expect(t[t.length - 1]).toBe(d[1])
  })
  it('log ticks are every power of ten', () => {
    expect(scaleTicks([1e-6, 1], 'log')).toEqual([1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 1e-1, 1])
    expect(() => scaleTicks([1e-9, 1e9], 'log')).toThrow(/powers of ten/)
  })
  it('refuses zero or negative on a log scale, negative on a linear one, repeated names, too few or too many', () => {
    expect(() => validateScale([{ name: 'a', value: 0 }, { name: 'b', value: 1 }], 'log')).toThrow(/above zero/)
    expect(() => validateScale([{ name: 'a', value: -1 }, { name: 'b', value: 1 }], 'linear')).toThrow(/starts at zero/)
    expect(() => validateScale([{ name: 'a', value: 1 }, { name: 'a', value: 2 }], 'log')).toThrow(/twice/)
    expect(() => validateScale([{ name: 'a', value: 1 }], 'log')).toThrow(/2 to 12/)
  })
  it('labels never overlap in a lane and a far leader never crosses a near label', () => {
    const xs = [100, 190, 280, 400, 410, 900, 1500]
    const ws = xs.map(() => 150)
    const p = placeLabels(xs, ws, 1700)
    for (const a of p) {
      expect(a.x0).toBeGreaterThanOrEqual(0); expect(a.x1).toBeLessThanOrEqual(1700)
      for (const b of p) {
        if (a.index >= b.index || a.side !== b.side) continue
        if (a.lane === b.lane) expect(a.x0 >= b.x1 || b.x0 >= a.x1).toBe(true)
        else { const [n, f] = a.lane < b.lane ? [a, b] : [b, a]; expect(f.x < n.x0 || f.x > n.x1).toBe(true) }
      }
    }
  })
  it('says so when 4 lanes are not enough', () => {
    const xs = [500, 501, 502, 503, 504, 505]
    expect(() => placeLabels(xs, xs.map(() => 300), 1700)).toThrow(/crowd/)
  })
  it('ratio: pack 2.2 m over particle 5 micrometres is 440 000 (hand calculation)', () => {
    const items = [{ name: 'Particle', value: 5e-6 }, { name: 'Pack', value: 2.2 }]
    expect(ratioOf(items, 'Particle', 'Pack')).toBeCloseTo(440000, 3)
    expect(formatRatio(440000)).toBe('440 000\u00d7')
    expect(formatRatio(2.5)).toBe('2.5\u00d7')
    expect(formatRatio(0.5)).toBe('0.5\u00d7')
    expect(formatRatio(1234567)).toBe('1 230 000\u00d7')
    expect(() => ratioOf(items, 'Nope', 'Pack')).toThrow(/ratio.from "Nope".*Particle, Pack/)
    expect(() => ratioOf(items, 'Pack', 'Pack')).toThrow(/two different/)
  })
})
