import { describe, expect, it } from 'vitest'
import { gridFor, insideFirst, LEAF_ASPECT, layoutHierarchy, leavesIn, validateLevels } from '../../src/components/extra/hierarchy.ts'
import type { LevelSpec, Rect } from '../../src/components/extra/hierarchy.ts'

const levels: LevelSpec[] = [{ name: 'Cell' }, { name: 'Module', count: 24 }, { name: 'Pack', count: 12 }]
const inside = (a: Rect, p: Rect) => a.x >= p.x - 1e-9 && a.y >= p.y - 1e-9 && a.x + a.w <= p.x + p.w + 1e-9 && a.y + a.h <= p.y + p.h + 1e-9
const overlap = (a: Rect, b: Rect) => a.x < b.x + b.w - 1e-9 && b.x < a.x + a.w - 1e-9 && a.y < b.y + b.h - 1e-9 && b.y < a.y + a.h - 1e-9

describe('hierarchy', () => {
  it('a pack of 12 modules of 24 cells holds 288 cells (hand count)', () => {
    expect(leavesIn(levels, 0)).toBe(1)
    expect(leavesIn(levels, 1)).toBe(24)
    expect(leavesIn(levels, 2)).toBe(288)
  })
  it('lays out one pack, 12 modules and 288 cells, every box inside its parent and none overlapping a sibling', () => {
    const L = layoutHierarchy(levels, 1600, 800)
    expect(L.boxes.map((b) => b.length)).toEqual([288, 12, 1])
    L.boxes[1]!.forEach((m, i) => {
      expect(inside(m, L.boxes[2]![0]!)).toBe(true)
      L.boxes[1]!.slice(i + 1).forEach((o) => expect(overlap(m, o)).toBe(false))
    })
    // cells 24i .. 24i + 23 belong to module i
    L.boxes[0]!.forEach((c, i) => expect(inside(c, L.boxes[1]![Math.floor(i / 24)]!)).toBe(true))
    L.boxes[0]!.slice(0, 24).forEach((c, i) => L.boxes[0]!.slice(i + 1, 24).forEach((o) => expect(overlap(c, o)).toBe(false)))
  })
  it('the top level fits the frame and is centred in it; the camera of each level is its first box', () => {
    const L = layoutHierarchy(levels, 1600, 800)
    const t = L.focus[2]!
    expect(t.w).toBeLessThanOrEqual(1600 + 1e-9); expect(t.h).toBeLessThanOrEqual(800 + 1e-9)
    expect(Math.abs(t.w - 1600) < 1e-6 || Math.abs(t.h - 800) < 1e-6).toBe(true)
    expect(t.x + t.w / 2).toBeCloseTo(800, 6); expect(t.y + t.h / 2).toBeCloseTo(400, 6)
    expect(L.focus[1]).toEqual(L.boxes[1]![0])
    expect(L.focus[0]!.w).toBeLessThan(L.focus[1]!.w)
  })
  it('a cell is always the same tall shape, whatever the frame', () => {
    for (const [w, h] of [[1600, 800], [800, 800], [600, 1000]]) {
      const c = layoutHierarchy(levels, w!, h!).boxes[0]![0]!
      expect(c.w / c.h).toBeCloseTo(LEAF_ASPECT, 9)
    }
  })
  it('the grid has room for every child, keeps no empty column and aims at the shape asked for', () => {
    for (const n of [2, 3, 7, 12, 24, 30]) {
      const g = gridFor(n, 0.6, 1, 1.5)
      expect(g.cols * g.rows).toBeGreaterThanOrEqual(n)
      expect((g.cols - 1) * g.rows).toBeLessThan(n + g.rows)
    }
    const wide = gridFor(12, 0.6, 1, 2.4), tall = gridFor(12, 0.6, 1, 0.5)
    expect(wide.cols).toBeGreaterThan(tall.cols)
  })
  it('knows which boxes lie inside the first box of a level: 24 cells in a module, 288 in the pack, none above', () => {
    expect(insideFirst(levels, 0, 1)).toBe(24); expect(insideFirst(levels, 0, 2)).toBe(288)
    expect(insideFirst(levels, 1, 2)).toBe(12); expect(insideFirst(levels, 1, 1)).toBe(1)
    expect(insideFirst(levels, 2, 1)).toBe(0)
  })
  it('refuses a first level with a count, a count below 2 or not whole, too many or too few levels, repeated names, too many leaves', () => {
    expect(() => validateLevels([{ name: 'A', count: 3 }, { name: 'B', count: 2 }])).toThrow(/smallest thing/)
    expect(() => validateLevels([{ name: 'A' }, { name: 'B', count: 1 }])).toThrow(/count of 2 or more/)
    expect(() => validateLevels([{ name: 'A' }, { name: 'B', count: 2.5 }])).toThrow(/whole/)
    expect(() => validateLevels([{ name: 'A' }])).toThrow(/2 to 5/)
    expect(() => validateLevels([{ name: 'A' }, { name: 'A', count: 2 }])).toThrow(/different/)
    expect(() => validateLevels([{ name: 'A' }, { name: 'B', count: 30 }, { name: 'C', count: 30 }])).toThrow(/limit is 640/)
    expect(() => validateLevels(levels)).not.toThrow()
  })
})
