import { describe, expect, it } from 'vitest'
import { layoutLabels } from '../../src/three/labels.ts'

const model = { x0: 700, x1: 1500 }
const area = { w: 1920, h: 1080 }
const box = (id: string, ax: number, ay: number, side?: 'left' | 'right') => ({ id, ax, ay, w: 220, h: 46, side })

describe('layoutLabels', () => {
  it('is a pure function of its input', () => {
    const items = [box('a', 900, 300), box('b', 1300, 320), box('c', 1100, 700)]
    expect(layoutLabels(items, model, area)).toEqual(layoutLabels([...items].reverse(), model, area))
  })

  it('keeps labels apart and inside the area', () => {
    const items = [box('a', 900, 300), box('b', 920, 305), box('c', 940, 310), box('d', 1300, 1070)]
    const out = layoutLabels(items, model, area)
    for (const o of out) {
      expect(o.x).toBeGreaterThanOrEqual(64)
      expect(o.x + 220).toBeLessThanOrEqual(1920 - 64)
      expect(o.y).toBeGreaterThanOrEqual(64)
      expect(o.y + 46).toBeLessThanOrEqual(1080 - 64)
    }
    for (const side of ['left', 'right']) {
      const col = out.filter((o) => o.side === side).sort((p, q) => p.y - q.y)
      for (let i = 1; i < col.length; i++) expect(col[i]!.y).toBeGreaterThanOrEqual(col[i - 1]!.y + 46)
    }
  })

  it('stays in the free part of the stage', () => {
    const out = layoutLabels([box('a', 800, 300), box('b', 1400, 500)], model, { ...area, x0: 640 })
    for (const o of out) expect(o.x).toBeGreaterThanOrEqual(640 + 64)
  })

  it('goes beside the outline at its own height, not the widest point', () => {
    const outline = (y0: number) => (y0 < 400 ? { x0: 1000, x1: 1200 } : { x0: 700, x1: 1500 })
    const [near] = layoutLabels([box('a', 1100, 200, 'right')], model, area, undefined, outline)
    const [far] = layoutLabels([box('a', 1100, 700, 'right')], model, area, undefined, outline)
    expect(near!.x).toBeLessThan(far!.x)
  })

  it('balances labels near the middle between the two sides', () => {
    const out = layoutLabels([box('a', 1100, 300), box('b', 1100, 500), box('c', 1100, 700), box('d', 1100, 900)], model, area)
    expect(out.filter((o) => o.side === 'left')).toHaveLength(2)
  })
})
