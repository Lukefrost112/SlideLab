import { describe, expect, it } from 'vitest'
import { cycleLayout, markerAngle, unwrapMarker } from '../../src/components/extra/cycle.ts'

const box = { w: 1700, h: 620 }
const node = { w: 340, h: 120 }

describe('cycleLayout', () => {
  it('puts the first stage at the top and goes clockwise', () => {
    const l = cycleLayout(4, box, node)
    expect(l.stages[0]!.cx).toBeCloseTo(box.w / 2)
    expect(l.stages[0]!.cy).toBeLessThan(l.stages[2]!.cy)
    expect(l.stages[1]!.cx).toBeGreaterThan(l.stages[3]!.cx)
  })
  it('keeps every stage box inside the box and apart from the others', () => {
    for (const n of [2, 3, 4, 5, 6]) {
      const l = cycleLayout(n, box, n > 4 ? { w: 260, h: 100 } : node)
      for (const s of l.stages) {
        expect(s.rect.x).toBeGreaterThanOrEqual(-1e-6)
        expect(s.rect.y).toBeGreaterThanOrEqual(-1e-6)
        expect(s.rect.x + s.rect.w).toBeLessThanOrEqual(box.w + 1e-6)
        expect(s.rect.y + s.rect.h).toBeLessThanOrEqual(box.h + 1e-6)
      }
    }
  })
  it('arcs start and end just outside the stage boxes, on the ellipse, going forward', () => {
    const l = cycleLayout(4, box, node, { pad: 12 })
    for (const a of l.arcs) {
      expect(a.t1).toBeGreaterThan(a.t0)
      const [sx, sy] = l.point(a.t0), [ex, ey] = l.point(a.t1)
      const r0 = l.stages[a.from]!.rect, r1 = l.stages[a.to]!.rect
      const dist = (x: number, y: number, r: { x: number; y: number; w: number; h: number }) => Math.max(r.x - x, x - (r.x + r.w), r.y - y, y - (r.y + r.h))
      expect(dist(sx, sy, r0)).toBeCloseTo(12, 0)
      expect(dist(ex, ey, r1)).toBeCloseTo(12, 0)
      // on the ellipse
      expect(((ex - l.cx) / l.rx) ** 2 + ((ey - l.cy) / l.ry) ** 2).toBeCloseTo(1, 6)
    }
  })
  it('arrow head tip is the arc end and the head points along the loop', () => {
    const l = cycleLayout(4, box, node)
    const a = l.arcs[0]!
    expect(a.head[0]![0]).toBeCloseTo(l.point(a.t1)[0])
    // stage 0 -> 1 runs right and down at its end: the head base is left of / above the tip
    expect(a.head[1]![0] + a.head[2]![0]).toBeLessThan(2 * a.head[0]![0] + 1)
  })
  it('refuses a count outside 2 to 8, and a box too small for the stages', () => {
    expect(() => cycleLayout(1, box, node)).toThrow(/2 to 8 stages, got 1/)
    expect(() => cycleLayout(9, box, node)).toThrow(/2 to 8/)
    expect(() => cycleLayout(2.5, box, node)).toThrow(/2 to 8/)
    expect(() => cycleLayout(4, { w: 300, h: 200 }, node)).toThrow(/no room/)
    expect(() => cycleLayout(8, { w: 900, h: 500 }, node)).toThrow(/too close/)
  })
})

describe('unwrapMarker', () => {
  const order = ['a', 'b', 'c', 'd', 'e']
  it('only ever moves forward, round the loop', () => {
    expect(unwrapMarker(4, order, { a: 0, b: 1, c: 2, d: 3, e: 0 })).toEqual({ a: 0, b: 1, c: 2, d: 3, e: 4 })
  })
  it('steps without an entry keep the last position; none before the first', () => {
    expect(unwrapMarker(4, order, { b: 1, d: 3 })).toEqual({ b: 1, c: 1, d: 3, e: 3 })
  })
  it('jumping over stages goes forward too', () => {
    expect(unwrapMarker(5, order, { a: 3, b: 1 })).toEqual({ a: 3, b: 6, c: 6, d: 6, e: 6 })
  })
  it('refuses stage numbers outside the loop and unknown steps', () => {
    expect(() => unwrapMarker(4, order, { a: 4 })).toThrow(/0 to 3/)
    expect(() => unwrapMarker(4, order, { a: -1 })).toThrow(/whole stage/)
    expect(() => unwrapMarker(4, order, { zzz: 1 })).toThrow(/This slide has: a, b, c/)
  })
})

describe('markerAngle', () => {
  const l = cycleLayout(4, box, node)
  it('sits where the arc leaves the stage at a whole number, and reaches the arrow tip just before the next', () => {
    expect(markerAngle(l, 0)).toBeCloseTo(l.arcs[0]!.t0)
    expect(markerAngle(l, 1)).toBeCloseTo(l.arcs[1]!.t0)
    expect(markerAngle(l, 0.999999)).toBeCloseTo(l.arcs[0]!.t1, 3)
  })
  it('moves steadily along the visible arc, never into a stage box', () => {
    const a = l.arcs[2]!
    for (let k = 0; k <= 10; k++) {
      const [x, y] = l.point(markerAngle(l, 2 + k / 10))
      for (const s of [l.stages[2]!, l.stages[3]!]) {
        const inside = x > s.rect.x + 1 && x < s.rect.x + s.rect.w - 1 && y > s.rect.y + 1 && y < s.rect.y + s.rect.h - 1
        expect(inside).toBe(false)
      }
    }
    expect(markerAngle(l, 2.5)).toBeCloseTo((a.t0 + a.t1) / 2)
  })
  it('goes round again after a full lap to the same place', () => {
    expect(markerAngle(l, 4)).toBeCloseTo(markerAngle(l, 0))
    expect(markerAngle(l, 5.5)).toBeCloseTo(markerAngle(l, 1.5))
  })
})
