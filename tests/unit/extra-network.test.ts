import { describe, expect, it } from 'vitest'
import { isLeaf, layoutNetwork, networkCells, resistance, solveNetwork, staircase, validateNetwork } from '../../src/components/extra/network.ts'
import type { NetNode, Placed } from '../../src/components/extra/network.ts'

const R = (value: number, name?: string): NetNode => ({ value, name })
const S = (...series: NetNode[]): NetNode => ({ series })
const P = (...parallel: NetNode[]): NetNode => ({ parallel })

describe('resistance (hand calculations)', () => {
  it('adds in series', () => expect(resistance(S(R(2), R(3), R(5)))).toBe(10))
  it('adds as reciprocals in parallel: 6 and 3 make 2', () => expect(resistance(P(R(6), R(3)))).toBeCloseTo(2, 12))
  it('three equal in parallel make a third: 12 x3 = 4', () => expect(resistance(P(R(12), R(12), R(12)))).toBeCloseTo(4, 12))
  it('mixes: 2 in series with (3 and 6 in parallel) is 4', () => expect(resistance(S(R(2), P(R(3), R(6))))).toBeCloseTo(4, 12))
  it('nests: (4 + 4) in parallel with 8, then + 1 is 5', () => expect(resistance(S(P(S(R(4), R(4)), R(8)), R(1)))).toBeCloseTo(5, 12))
  it('a parallel total is always below its smallest member', () => expect(resistance(P(R(0.5), R(100)))).toBeLessThan(0.5))
})

describe('solveNetwork: Kirchhoff checks and hand numbers', () => {
  const net = S(R(2, 'a'), P(R(3, 'b'), R(6, 'c')))
  it('12 across 2 + (3 || 6): 3 in all, 6 across a, 6 across the pair, 2 through b and 1 through c', () => {
    const r = solveNetwork(net, { across: 12 })
    const by = (path: string) => r.find((x) => x.path === path)!
    expect(by('network').through).toBeCloseTo(3, 12)
    expect(by('network.series[0]').across).toBeCloseTo(6, 12)
    expect(by('network.series[1]').across).toBeCloseTo(6, 12)
    expect(by('network.series[1].parallel[0]').through).toBeCloseTo(2, 12)
    expect(by('network.series[1].parallel[1]').through).toBeCloseTo(1, 12)
  })
  it('the same network driven by 3 of flow gives 12 across', () => {
    expect(solveNetwork(net, { through: 3 })[0]!.across).toBeCloseTo(12, 12)
  })
  it('heat path: 100 W through 0.5 + 0.3 K/W is 80 K, split 50 and 30', () => {
    const r = solveNetwork(S(R(0.5), R(0.3)), { through: 100 })
    expect(r[0]!.across).toBeCloseTo(80, 12)
    expect(r[1]!.across).toBeCloseTo(50, 12)
    expect(r[2]!.across).toBeCloseTo(30, 12)
  })
  it('flow and difference obey KCL and KVL in a random-looking nested network', () => {
    const n = S(R(1.5), P(S(R(2), R(4)), R(7), P(R(5), R(9))), R(0.25))
    const r = solveNetwork(n, { across: 9.3 })
    const root = r[0]!
    // KVL: members of the series add up to the whole
    const top = r.filter((x) => /^network\.series\[\d\]$/.test(x.path))
    expect(top.reduce((a, x) => a + x.across, 0)).toBeCloseTo(9.3, 10)
    // KCL: parallel branches add up to the flow into the group
    const grp = r.find((x) => x.path === 'network.series[1]')!
    const branches = r.filter((x) => /^network\.series\[1\]\.parallel\[\d\]$/.test(x.path))
    expect(branches.reduce((a, x) => a + x.through, 0)).toBeCloseTo(grp.through, 10)
    // and every branch sees the same difference
    for (const b of branches) expect(b.across).toBeCloseTo(grp.across, 10)
    expect(root.through * root.resistance).toBeCloseTo(9.3, 10)
  })
  it('zero drive gives zero everywhere (no division blow-up)', () => {
    for (const x of solveNetwork(net, { across: 0 })) { expect(x.through).toBe(0); expect(x.across).toBe(0) }
  })
  it('refuses a drive with both or neither, or a negative or non-finite one', () => {
    expect(() => solveNetwork(net, { across: 1, through: 1 })).toThrow(/exactly one/)
    expect(() => solveNetwork(net, {})).toThrow(/exactly one/)
    expect(() => solveNetwork(net, { across: -1 })).toThrow(/0 or more/)
    expect(() => solveNetwork(net, { through: Infinity })).toThrow(/finite/)
  })
})

describe('validateNetwork refuses impossible input and says where', () => {
  it('zero resistance, with the reason', () => expect(() => validateNetwork(S(R(1), P(R(2), R(0, 'x'))))).toThrow(/network\.series\[1\]\.parallel\[1\] \("x"\).*above 0.*short/))
  it('negative resistance', () => expect(() => validateNetwork(P(R(1), R(-2)))).toThrow(/Negative resistance/))
  it('not a number', () => expect(() => validateNetwork(S(R(1), R(NaN)))).toThrow(/finite number/))
  it('a group of one or none', () => {
    expect(() => validateNetwork(S(R(1)))).toThrow(/at least 2/)
    expect(() => validateNetwork({ parallel: [] })).toThrow(/at least 2/)
  })
  it('both series and parallel on one group', () => expect(() => validateNetwork({ series: [R(1), R(2)], parallel: [R(1), R(2)] } as NetNode)).toThrow(/one or the other/))
})

describe('layoutNetwork', () => {
  const sizes = { cw: 200, ch: 150, rail: 30, pad: 16, cap: 40 }
  const net = S(R(2, 'a'), P(R(3, 'b'), S(R(6, 'c'), R(1, 'd')), R(5, 'e')), R(4, 'f'))
  const lay = layoutNetwork(net, sizes)
  const absMid = (p: Placed) => p.y + p.mid
  it('has one cell per element, none overlapping, all inside the box', () => {
    expect(lay.leaves).toHaveLength(6)
    for (const a of lay.leaves) {
      expect(a.x).toBeGreaterThanOrEqual(-1e-9); expect(a.y).toBeGreaterThanOrEqual(-1e-9)
      expect(a.x + a.w).toBeLessThanOrEqual(lay.w + 1e-9); expect(a.y + a.h).toBeLessThanOrEqual(lay.h + 1e-9)
      for (const b of lay.leaves) if (a !== b) expect(a.x + a.w <= b.x + 1e-9 || b.x + b.w <= a.x + 1e-9 || a.y + a.h <= b.y + 1e-9 || b.y + b.h <= a.y + 1e-9).toBe(true)
    }
  })
  it('puts series members on one line and stacks parallel branches', () => {
    const by = (name: string) => lay.leaves.find((l) => (l.node as { name?: string }).name === name)!
    expect(absMid(by('a'))).toBeCloseTo(absMid(by('f')), 9)
    expect(absMid(by('c'))).toBeCloseTo(absMid(by('d')), 9)
    expect(by('b').y).toBeLessThan(by('c').y)
    expect(by('c').y).toBeLessThan(by('e').y)
    expect(by('c').x).toBeLessThan(by('d').x)
    expect(by('a').x + by('a').w).toBeLessThanOrEqual(by('b').x - sizes.rail + 1e-9)
  })
  it('the line into the parallel group meets the rails halfway between the first and last branch', () => {
    const by = (name: string) => lay.leaves.find((l) => (l.node as { name?: string }).name === name)!
    expect(absMid(by('a'))).toBeCloseTo((absMid(by('b')) + absMid(by('e'))) / 2, 9)
  })
  it('the main line passes through every element of the series at the same height', () => {
    const ys = new Set(lay.leaves.filter((l) => ['a', 'f'].includes((l.node as { name: string }).name)).map((l) => absMid(l).toFixed(6)))
    expect(ys.size).toBe(1)
  })
  it('makes room for the equivalent of a group that has one, with the caption inside', () => {
    const boxed = layoutNetwork(S(R(2), { parallel: [R(3), R(6)], equiv: 'x' }), sizes)
    expect(boxed.groups).toHaveLength(1)
    const g = boxed.groups[0]!
    for (const l of boxed.leaves.slice(1)) { expect(l.x).toBeGreaterThanOrEqual(g.x + sizes.pad - 1e-9); expect(l.y + l.h).toBeLessThanOrEqual(g.y + g.h - sizes.cap - sizes.pad + 1e-9) }
  })
  it('wires stay inside the box and counts of cells agree with networkCells', () => {
    for (const [x1, y1, x2, y2] of lay.wires) for (const v of [x1, x2]) { expect(v).toBeGreaterThanOrEqual(-1e-9); expect(v).toBeLessThanOrEqual(lay.w + 1e-9); void y1; void y2 }
    expect(networkCells(net)).toEqual({ cols: 4, rows: 3 })
    expect(lay.w).toBe(4 * sizes.cw + 2 * sizes.rail)
    void isLeaf
  })
})

describe('staircase', () => {
  const heat = S(R(0.8, 'roll'), R(0.2, 'can'), R(1.5, 'pad'), R(0.5, 'plate'), R(1, 'film'))
  it('10 W through 0.8 + 0.2 + 1.5 + 0.5 + 1.0 K/W is 40 K, in drops of 8, 2, 15, 5 and 10', () => {
    const { steps, total } = staircase(heat, { through: 10 })
    expect(total).toBeCloseTo(40, 10)
    expect(steps.map((s) => s.across)).toEqual([8, 2, 15, 5, 10].map((v) => expect.closeTo(v, 10)))
  })
  it('each step starts where the one before ended, from the total down to 0', () => {
    const { steps, total } = staircase(heat, { through: 10 })
    expect(steps[0]!.from).toBeCloseTo(total, 10)
    steps.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(steps[i]!.to, 10))
    expect(steps.at(-1)!.to).toBeCloseTo(0, 9)
  })
  it('a parallel group is one step, with the drop across the group', () => {
    const { steps } = staircase(S(R(2), P(R(3), R(6))), { across: 12 })
    expect(steps.map((s) => s.across)).toEqual([expect.closeTo(6, 10), expect.closeTo(6, 10)])
  })
  it('a network that is a single group is one step of the whole', () => {
    const { steps, total } = staircase(P(R(6), R(3)), { through: 5 })
    expect(steps).toHaveLength(1)
    expect(steps[0]!.across).toBeCloseTo(total, 10)
  })
})
