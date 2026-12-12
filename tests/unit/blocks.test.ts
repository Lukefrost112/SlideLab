import { describe, expect, it } from 'vitest'
import type { BufferGeometry } from 'three'
import { bolt, boltCircle, boltRect, cylinder, extrude, frameShape, lathe, rectShape, roundedBox, sleeve, tube, withHoles } from '../../src/three/blocks.ts'

/** Closed means every edge is shared by an even number of triangles once vertices at the same place are welded. */
export function edgeCheck(g: BufferGeometry): { odd: number; volume: number } {
  const p = g.attributes.position!
  const idx = g.index
  const n = idx ? idx.count : p.count
  const id = new Map<string, number>()
  const vid = (i: number) => {
    const k = `${Math.round(p.getX(i) * 1e5)},${Math.round(p.getY(i) * 1e5)},${Math.round(p.getZ(i) * 1e5)}`
    if (!id.has(k)) id.set(k, id.size)
    return id.get(k)!
  }
  const edges = new Map<string, number>()
  let volume = 0
  for (let t = 0; t < n; t += 3) {
    const v = [0, 1, 2].map((k) => (idx ? idx.getX(t + k) : t + k))
    const w = v.map(vid)
    if (new Set(w).size < 3) continue // collapsed triangle
    for (let k = 0; k < 3; k++) {
      const a = w[k]!, b = w[(k + 1) % 3]!
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
    const P = v.map((i) => [p.getX(i), p.getY(i), p.getZ(i)] as const)
    const [a, b, c] = P as unknown as [number[], number[], number[]]
    volume += (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6
  }
  return { odd: [...edges.values()].filter((c) => c % 2 !== 0).length, volume }
}

describe('building blocks are closed solids facing outwards', () => {
  const cases: Record<string, () => BufferGeometry> = {
    roundedBox: () => roundedBox(0.1, 0.02, 0.05),
    cylinder: () => cylinder(0.01, 0.07),
    sleeve: () => sleeve(0.0106, 0.0104, 0.06),
    lathe: () => lathe([[0, 0], [0.01, 0], [0.01, 0.02], [0.005, 0.03], [0, 0.03]]),
    extrude: () => extrude(rectShape(0.2, 0.1, 0.01), 0.01),
    frame: () => extrude(frameShape(0.2, 0.1, 0.01, 0.01), 0.05),
    plateWithHoles: () => extrude(withHoles(rectShape(0.1, 0.1), [[-0.02, 0], [0.02, 0.01]], 0.008), 0.006),
    tube: () => tube([[0, 0, 0], [0.2, 0, 0], [0.2, 0.2, 0], [0.4, 0.2, 0.1]], 0.008),
    bolt: () => bolt(),
  }
  for (const [name, make] of Object.entries(cases)) {
    it(name, () => {
      const r = edgeCheck(make())
      expect(r.odd).toBe(0)
      expect(r.volume).toBeGreaterThan(0)
    })
  }
})

describe('placement helpers', () => {
  it('bolt circle', () => {
    const b = boltCircle(6, 0.05)
    expect(b).toHaveLength(6)
    expect(Math.hypot(b[3]![0], b[3]![1])).toBeCloseTo(0.05, 9)
  })
  it('bolt rect keeps the pitch and the corners', () => {
    const b = boltRect(1, 0.5, 0.1)
    expect(b.length).toBe(30)
    expect(b).toContainEqual([-0.5, -0.25])
  })
})
