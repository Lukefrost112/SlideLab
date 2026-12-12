import { Box3, Vector3 } from 'three'
import type { BufferGeometry, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { buildCell, cellParts, defaultCell } from '../../src/three/index.ts'
import type { CellKind } from '../../src/three/index.ts'

const KINDS: CellKind[] = ['cylindrical', 'prismatic', 'pouch']

function signedVolume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index
  const n = idx ? idx.count : pos.count
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let sum = 0
  for (let i = 0; i < n; i += 3) sum += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return sum
}
const nodes = (root: Object3D) => { const out = new Map<string, Object3D>(); root.traverse((o) => { if (o.name) out.set(o.name, o) }); return out }
const box = (o: Object3D) => new Box3().setFromObject(o)

describe('buildCell', () => {
  for (const kind of KINDS) {
    describe(kind, () => {
      const cell = buildCell({ kind })
      cell.updateMatrixWorld(true)
      const byName = nodes(cell)

      it('has every part its rig map names', () => {
        for (const [part, spec] of Object.entries(cellParts(kind))) {
          const names = typeof spec === 'string' ? [spec] : Array.isArray(spec) ? spec : [spec.each]
          for (const n of names) expect(byName.has(n), `${part}: ${n}`).toBe(true)
        }
      })

      it('makes every part a closed solid with outward faces (a section cap needs that)', () => {
        cell.traverse((o) => {
          const m = o as Mesh
          if (!m.isMesh) return
          expect(signedVolume(m.geometry), m.name).toBeGreaterThan(1e-12)
        })
      })

      it('stands on y = 0, is centred, and keeps the terminals on opposite sides or ends', () => {
        const b = box(cell)
        expect(b.min.y).toBeLessThanOrEqual(0.0001)
        expect(b.min.y).toBeGreaterThan(-0.001)
        expect((b.min.x + b.max.x) / 2).toBeCloseTo(0, 3)
        expect((b.min.z + b.max.z) / 2).toBeCloseTo(0, 3)
        const pos = box(byName.get('PositiveTerminal')!), neg = box(byName.get('NegativeTerminal')!)
        if (kind === 'cylindrical') expect(pos.min.y).toBeGreaterThan(neg.max.y + 0.05)
        else expect(pos.min.x).toBeGreaterThan(neg.max.x)
      })

      it('holds the layers inside the case', () => {
        const inner = byName.get('Electrodes')!
        const outer = byName.get(kind === 'pouch' ? 'Pouch' : 'Can')!
        const a = box(inner), c = box(outer)
        for (const ax of ['x', 'y', 'z'] as const) {
          expect(a.min[ax]).toBeGreaterThanOrEqual(c.min[ax] - 1e-6)
          expect(a.max[ax]).toBeLessThanOrEqual(c.max[ax] + 1e-6)
        }
      })
    })
  }

  it('uses the sizes it is given', () => {
    const c = buildCell({ kind: 'cylindrical', diameter: 0.046, height: 0.08 })
    const b = box(c)
    expect(b.max.x - b.min.x).toBeCloseTo(0.046, 3)
    const p = buildCell({ kind: 'prismatic', width: 0.2, height: 0.1, thickness: 0.04 })
    expect(box(nodes(p).get('Can')!).max.x * 2).toBeCloseTo(0.2, 3)
  })

  it('has the default size of each kind', () => {
    expect(box(buildCell({ kind: 'cylindrical' })).max.x * 2).toBeCloseTo(defaultCell.cylindrical.diameter, 3)
  })

  it('names the choices when the kind is wrong', () => {
    expect(() => buildCell({ kind: 'cube' as CellKind })).toThrow(/cylindrical, prismatic or pouch/)
  })
})
