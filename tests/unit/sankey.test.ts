import { describe, expect, it } from 'vitest'
import { assignColumns, nodeValueStep, sankeyLayout } from '../../src/components/chart/sankey.ts'

const nodes = [{ id: 'fuel' }, { id: 'engine' }, { id: 'work' }, { id: 'heat' }, { id: 'drive' }, { id: 'friction' }]
const links = [
  { from: 'fuel', to: 'engine', value: 100 },
  { from: 'engine', to: 'work', value: 30 },
  { from: 'engine', to: 'heat', value: 70 },
  { from: 'work', to: 'drive', value: 25 },
  { from: 'work', to: 'friction', value: 5 },
]
describe('sankey layout', () => {
  it('puts nodes in columns along the longest path', () => {
    const c = assignColumns(nodes, links)
    expect([c.get('fuel'), c.get('engine'), c.get('work'), c.get('heat'), c.get('drive')]).toEqual([0, 1, 2, 2, 3])
  })
  it('keeps ribbon thickness proportional to value, and nodes inside the box', () => {
    const l = sankeyLayout(nodes, links, { width: 1200, height: 500 })
    for (const lk of l.links) expect(lk.thickness).toBeCloseTo(lk.value * l.scale)
    for (const n of l.nodes) {
      expect(n.y).toBeGreaterThanOrEqual(-1e-6)
      expect(n.y + n.h).toBeLessThanOrEqual(500 + 1e-6)
    }
  })
  it('does not overlap nodes in one column', () => {
    const l = sankeyLayout(nodes, links, { width: 1200, height: 500 })
    for (const c of [0, 1, 2, 3]) {
      const col = l.nodes.filter((n) => n.column === c).sort((a, b) => a.y - b.y)
      for (let i = 1; i < col.length; i++) expect(col[i]!.y).toBeGreaterThanOrEqual(col[i - 1]!.y + col[i - 1]!.h - 1e-6)
    }
  })
  it('lets the links of a node fill it without overlapping', () => {
    const l = sankeyLayout(nodes, links, { width: 1200, height: 500 })
    const out = l.links.filter((x) => x.from === 'engine').sort((a, b) => a.sy - b.sy)
    expect(out[1]!.sy).toBeCloseTo(out[0]!.sy + out[0]!.thickness)
  })
  it('names the unknown node and detects cycles', () => {
    expect(() => sankeyLayout(nodes, [{ from: 'fuel', to: 'nope', value: 1 }], { width: 100, height: 100 })).toThrow(/"nope"/)
    expect(() => sankeyLayout([{ id: 'a' }, { id: 'b' }], [{ from: 'a', to: 'b', value: 1 }, { from: 'b', to: 'a', value: 1 }], { width: 100, height: 100 })).toThrow(/cycle/)
  })
})

describe('nodeValueStep', () => {
  it('keeps whole values whole and gives fractions one decimal step', () => {
    expect(nodeValueStep(8)).toBe(1)
    expect(nodeValueStep(100)).toBe(1)
    expect(nodeValueStep(8.5)).toBeCloseTo(0.1)
    expect(nodeValueStep(85.5)).toBeCloseTo(1)
  })
})
