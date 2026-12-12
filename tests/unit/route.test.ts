import { describe, expect, it } from 'vitest'
import { routeEdges, segmentHits } from '../../src/components/chart/route.ts'
import type { Box } from '../../src/components/chart/route.ts'

// a 3 x 2 grid of 200 x 100 boxes with 100 px gutters
const at = (id: string, col: number, row: number): Box => ({ id, x: col * 300, y: row * 200, w: 200, h: 100 })
const boxes = [at('a', 0, 0), at('b', 1, 0), at('c', 2, 0), at('d', 0, 1), at('e', 1, 1), at('f', 2, 1)]
const orthogonal = (pts: [number, number][]) => pts.slice(1).every((q, i) => q[0] === pts[i]![0] || q[1] === pts[i]![1])
const clear = (pts: [number, number][], others: Box[]) => !others.some((o) => pts.slice(1).some((q, i) => segmentHits(pts[i]!, q, o, 0)))

describe('diagram routing', () => {
  it('goes straight between neighbours', () => {
    const [r] = routeEdges(boxes, [{ from: 'a', to: 'b' }], { w: 800, h: 400 })
    expect(r!.kind).toBe('H')
    expect(r!.points).toHaveLength(2)
  })
  it('goes round a box that is in the way', () => {
    const [r] = routeEdges(boxes, [{ from: 'a', to: 'c' }], { w: 800, h: 400 })
    expect(r!.points.length).toBeGreaterThan(2)
    expect(clear(r!.points, boxes.filter((b) => b.id === 'b'))).toBe(true)
  })
  it('only draws horizontal and vertical lines and touches no third box', () => {
    const edges = [
      { from: 'a', to: 'e' }, { from: 'a', to: 'c' }, { from: 'd', to: 'c' }, { from: 'f', to: 'a' }, { from: 'b', to: 'd' }, { from: 'c', to: 'd' },
    ]
    for (const r of routeEdges(boxes, edges, { w: 800, h: 400 })) {
      expect(orthogonal(r.points)).toBe(true)
      expect(clear(r.points, boxes.filter((b) => b.id !== r.from && b.id !== r.to))).toBe(true)
    }
  })
  it('ends on the sides of the boxes', () => {
    const [r] = routeEdges(boxes, [{ from: 'a', to: 'e' }], { w: 800, h: 400 })
    const [x, y] = r!.points.at(-1)!
    const e = boxes[4]!
    const onEdge = (x === e.x || x === e.x + e.w) && y >= e.y && y <= e.y + e.h || (y === e.y || y === e.y + e.h) && x >= e.x && x <= e.x + e.w
    expect(onEdge).toBe(true)
  })
  it('spreads two arrows that enter the same side', () => {
    const rs = routeEdges(boxes, [{ from: 'a', to: 'e' }, { from: 'b', to: 'e' }, { from: 'c', to: 'e' }], { w: 800, h: 400 })
    const ys = rs.map((r) => r.points.at(-1)!.join(','))
    expect(new Set(ys).size).toBe(ys.length)
  })
  it('names an unknown node', () => {
    expect(() => routeEdges(boxes, [{ from: 'a', to: 'zz' }], { w: 1, h: 1 })).toThrow(/"zz"/)
  })
})
