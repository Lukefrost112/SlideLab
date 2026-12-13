import { describe, expect, it } from 'vitest'
import { angleValue, bandAt, gaugeDomain, labelFits, polar, ringPath, valueAngle, validateGauge } from '../../src/components/extra/gauge.ts'

const bands = [
  { from: 0, to: 20, label: 'Cold' }, { from: 20, to: 40, label: 'Ideal' }, { from: 40, to: 60, label: 'Hot' },
]

describe('gauge', () => {
  it('240 degrees: -120 at the bottom-left end, 0 straight up at the middle, +120 at the end', () => {
    expect(valueAngle(0, [0, 60])).toBeCloseTo(-120, 9)
    expect(valueAngle(30, [0, 60])).toBeCloseTo(0, 9)
    expect(valueAngle(60, [0, 60])).toBeCloseTo(120, 9)
    expect(valueAngle(45, [0, 60])).toBeCloseTo(60, 9)
    expect(angleValue(valueAngle(17.3, [-10, 90]), [-10, 90])).toBeCloseTo(17.3, 9)
  })
  it('points on the circle: up is above the centre, +90 is to the right, -90 to the left', () => {
    const u = polar(100, 100, 50, 0), r = polar(100, 100, 50, 90), l = polar(100, 100, 50, -90), d = polar(100, 100, 50, 180)
    expect(u.x).toBeCloseTo(100, 9); expect(u.y).toBeCloseTo(50, 9)
    expect(r.x).toBeCloseTo(150, 9); expect(r.y).toBeCloseTo(100, 9)
    expect(l.x).toBeCloseTo(50, 9)
    expect(d.y).toBeCloseTo(150, 9)
  })
  it('a ring segment starts at the outer start, ends at the inner start, and uses the large arc only above 180 degrees', () => {
    const p = ringPath(0, 0, 80, 100, 0, 90)
    expect(p.startsWith('M0 -100A100 100 0 0 1 100 0L80 0A80 80 0 0 0 0 -80Z')).toBe(true)
    expect(ringPath(0, 0, 80, 100, -120, 120)).toContain(' 0 1 1 ')
    expect(() => ringPath(0, 0, 100, 80, 0, 10)).toThrow()
    expect(() => ringPath(0, 0, 80, 100, 10, 10)).toThrow()
  })
  it('the dial comes from the bands or from min and max, and says which', () => {
    expect(gaugeDomain({ bands })).toEqual([0, 60])
    expect(gaugeDomain({ min: -5, max: 5 })).toEqual([-5, 5])
    expect(() => gaugeDomain({})).toThrow(/min.*max.*bands/)
    expect(() => gaugeDomain({ min: 5, max: 5 })).toThrow(/go up/)
    expect(() => gaugeDomain({ bands, min: 3 })).toThrow(/first band/)
    expect(() => gaugeDomain({ bands: [bands[0]!, { from: 25, to: 40, label: 'x' }] })).toThrow(/gap/)
  })
  it('refuses a needle that would point off the dial, and a target off the dial', () => {
    expect(() => validateGauge({ bands, values: { a: 61 } })).toThrow(/off the dial/)
    expect(() => validateGauge({ bands, values: { a: -1 } })).toThrow(/off the dial/)
    expect(() => validateGauge({ bands, values: { a: NaN } })).toThrow(/off the dial/)
    expect(() => validateGauge({ bands, values: { a: 10 }, target: 99 })).toThrow(/target/)
    expect(() => validateGauge({ bands, values: {} })).toThrow(/at least one/)
    expect(validateGauge({ bands, values: { a: 60, b: 0 }, target: 30 })).toEqual([0, 60])
  })
  it('which band: a value on an edge belongs to the upper band, the very top to the last', () => {
    expect(bandAt(bands, 10)).toBe(0); expect(bandAt(bands, 20)).toBe(1); expect(bandAt(bands, 60)).toBe(2)
    expect(bandAt(undefined, 10)).toBe(-1)
  })
  it('a label fits along an arc only if it is shorter than the arc', () => {
    expect(labelFits(5, 24, 260, 80)).toBe(true)   // 66 px of text on 0.85 x 363 px
    expect(labelFits(30, 24, 260, 40)).toBe(false)
  })
})
