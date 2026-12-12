import { describe, expect, it } from 'vitest'
import { stackLabels, segmentsCross } from '../../src/components/extra/place.ts'
import { placeCallouts } from '../../src/components/extra/annotate.ts'

describe('stackLabels', () => {
  it('leaves labels that fit where they want to be', () => {
    expect(stackLabels([100, 300], [40, 40], 10, 0, 600)).toEqual([80, 280])
  })
  it('pushes a crowd apart, keeps order, centres the cluster on its wish', () => {
    const tops = stackLabels([200, 205, 210], [40, 40, 40], 10, 0, 600)
    expect(tops[1]! - tops[0]!).toBeCloseTo(50)
    expect(tops[2]! - tops[1]!).toBeCloseTo(50)
    // the cluster's middle label stays centred on its wish (205)
    expect(tops[1]! + 20).toBeCloseTo(205, 5)
  })
  it('stays inside the range and never overlaps, for many inputs', () => {
    for (let seed = 1; seed < 60; seed++) {
      let s = seed
      const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
      const n = 2 + Math.floor(rnd() * 6)
      const centers = Array.from({ length: n }, () => rnd() * 500)
      const heights = Array.from({ length: n }, () => 30 + rnd() * 50)
      const tops = stackLabels(centers, heights, 8, 0, 600)
      const idx = centers.map((_, i) => i).sort((a, b) => centers[a]! - centers[b]!)
      for (let k = 0; k < n; k++) {
        const i = idx[k]!
        expect(tops[i]!).toBeGreaterThanOrEqual(-1e-6)
        if (k) expect(tops[i]!).toBeGreaterThanOrEqual(tops[idx[k - 1]!]! + heights[idx[k - 1]!]! + 8 - 1e-6)
      }
      const last = idx[n - 1]!
      const total = heights.reduce((a, b) => a + b, 0) + 8 * (n - 1)
      if (total <= 600) expect(tops[last]! + heights[last]!).toBeLessThanOrEqual(600 + 1e-6)
    }
  })
  it('stacks from the top when nothing fits', () => {
    expect(stackLabels([10, 20], [400, 400], 10, 0, 300)).toEqual([0, 410])
  })
})

describe('segmentsCross', () => {
  it('detects a proper crossing only', () => {
    expect(segmentsCross([0, 0], [10, 10], [0, 10], [10, 0])).toBe(true)
    expect(segmentsCross([0, 0], [10, 0], [0, 5], [10, 5])).toBe(false)
    expect(segmentsCross([0, 0], [5, 5], [5, 5], [10, 0])).toBe(false)
  })
})

describe('placeCallouts', () => {
  it('uses the side each callout asks for and keeps labels apart', () => {
    const plan = placeCallouts(
      [
        { point: [300, 100], side: 'right', height: 80 },
        { point: [320, 120], side: 'right', height: 80 },
        { point: [100, 400], side: 'left', height: 60 },
      ],
      { left: 0, right: 800 }, 12, 0, 600,
    )
    expect(plan.map((p) => p.side)).toEqual(['right', 'right', 'left'])
    const r = plan.filter((p) => p.side === 'right').sort((a, b) => a.top - b.top)
    expect(r[1]!.top).toBeGreaterThanOrEqual(r[0]!.top + r[0]!.height + 12 - 1e-6)
  })
  it('swaps labels until no leader crosses another', () => {
    // point A is higher but far from the column; point B is lower and close: straight order would cross
    const items = [
      { point: [100, 100] as [number, number], side: 'right' as const, height: 50 },
      { point: [700, 130] as [number, number], side: 'right' as const, height: 50 },
      { point: [300, 160] as [number, number], side: 'right' as const, height: 50 },
    ]
    const plan = placeCallouts(items, { left: 0, right: 800 }, 10, 0, 600)
    for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) expect(segmentsCross(plan[a]!.point, plan[a]!.anchor, plan[b]!.point, plan[b]!.anchor)).toBe(false)
  })
})

import { fitRatio, nudgeMarkers } from '../../src/components/extra/annotate.ts'
describe('nudgeMarkers and fitRatio', () => {
  it('moves close markers apart and keeps them inside the box', () => {
    const out = nudgeMarkers([[100, 100], [105, 100], [100, 3]], 60, { x: 0, y: 0, w: 400, h: 300 })
    for (let i = 0; i < out.length; i++) {
      expect(out[i]![0]).toBeGreaterThanOrEqual(0)
      expect(out[i]![1]).toBeGreaterThanOrEqual(0)
      for (let j = i + 1; j < out.length; j++) expect(Math.hypot(out[i]![0] - out[j]![0], out[i]![1] - out[j]![1])).toBeGreaterThanOrEqual(59.5)
    }
  })
  it('leaves markers that are far enough apart where they are', () => {
    expect(nudgeMarkers([[10, 10], [200, 200]], 60, { x: 0, y: 0, w: 400, h: 300 })).toEqual([[10, 10], [200, 200]])
  })
  it('fits a ratio inside a box, centred', () => {
    expect(fitRatio({ x: 100, y: 0, w: 1000, h: 500 }, 0.8)).toEqual({ x: 100 + 300, y: 0, w: 400, h: 500 })
    expect(fitRatio({ x: 0, y: 0, w: 300, h: 500 }, 2)).toEqual({ x: 0, y: 175, w: 300, h: 150 })
    expect(() => fitRatio({ x: 0, y: 0, w: 1, h: 1 }, 0)).toThrow(/above 0/)
  })
})
