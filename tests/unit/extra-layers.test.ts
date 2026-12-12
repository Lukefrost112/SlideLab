import { describe, expect, it } from 'vitest'
import { boundaries, curvePoints, layerBands } from '../../src/components/extra/layers.ts'

describe('layerBands', () => {
  it('to scale: heights are in the ratio of the thicknesses and fill the column', () => {
    const b = layerBands([2, 10, 8], 400, { toScale: true })
    expect(b.map((x) => x.h)).toEqual([40, 200, 160])
    expect(b[2]!.y + b[2]!.h).toBeCloseTo(400)
  })
  it('to scale with gaps: the gaps are taken out of the room, ratios still hold', () => {
    const b = layerBands([1, 3], 410, { toScale: true, gap: 10 })
    expect(b[1]!.h / b[0]!.h).toBeCloseTo(3)
    expect(b[1]!.y + b[1]!.h).toBeCloseTo(410)
  })
  it('not to scale: thin layers get the minimum, order of heights follows thickness, column is filled', () => {
    const b = layerBands([0.1, 5, 50, 1], 600, { toScale: false, minH: 84 })
    expect(b[0]!.h).toBeCloseTo(84)
    expect(b[3]!.h).toBeGreaterThanOrEqual(84 - 1e-6)
    expect(b[2]!.h).toBeGreaterThan(b[1]!.h)
    expect(b[1]!.h).toBeGreaterThanOrEqual(b[3]!.h)
    expect(b.reduce((a, x) => a + x.h, 0)).toBeCloseTo(600)
  })
  it('refuses empty, zero, negative or non-finite thickness, naming the layer', () => {
    expect(() => layerBands([], 100, { toScale: true })).toThrow(/at least one layer/)
    expect(() => layerBands([1, 0], 100, { toScale: true })).toThrow(/layer 1 has thickness 0/)
    expect(() => layerBands([-2], 100, { toScale: false })).toThrow(/above 0/)
    expect(() => layerBands([NaN], 100, { toScale: true })).toThrow(/above 0/)
  })
})

describe('curvePoints', () => {
  const bands = layerBands([1, 1, 2], 400, { toScale: true })
  it('puts a value on every boundary', () => {
    expect(boundaries(bands)).toEqual([0, 100, 200, 400])
    expect(curvePoints([20, 18, 10, 5], bands)).toEqual([[20, 0], [18, 100], [10, 200], [5, 400]])
  })
  it('asks for one value more than there are layers', () => {
    expect(() => curvePoints([1, 2, 3], bands)).toThrow(/3 values but 3 layers need 4/)
    expect(() => curvePoints([1, 2, NaN, 3], bands)).toThrow(/value 2/)
  })
})
