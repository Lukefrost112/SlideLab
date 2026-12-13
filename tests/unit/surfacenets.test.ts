import { Vector3 } from 'three'
import type { BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { surfaceNets } from '../../src/three/models/surfacenets.ts'

function volume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index!
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx.getX(i))
  let s = 0
  for (let i = 0; i < idx.count; i += 3) s += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return s
}
function edgesClosed(g: BufferGeometry): boolean {
  const idx = g.index!, m = new Map<string, number>()
  for (let i = 0; i < idx.count; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx.getX(i + k), b = idx.getX(i + ((k + 1) % 3))
    const key = a < b ? `${a}_${b}` : `${b}_${a}`
    m.set(key, (m.get(key) ?? 0) + (a < b ? 1 : -1))
  }
  return [...m.values()].every((c) => c === 0)
}
describe('surfaceNets', () => {
  const sphere = (x: number, y: number, z: number) => Math.hypot(x - 0.1, y, z + 0.05) - 0.5
  const g = surfaceNets(sphere, [-0.45, -0.5, -0.55], [0.65, 0.5, 0.45], 0.05)
  it('makes a closed surface (every edge used once each way) with outward faces', () => {
    expect(edgesClosed(g)).toBe(true)
    expect(volume(g)).toBeGreaterThan(0)
  })
  it('has the volume of the sphere and its vertices lie on it', () => {
    expect(volume(g)).toBeCloseTo((4 / 3) * Math.PI * 0.125, 1)
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i++) expect(Math.abs(sphere(p.getX(i), p.getY(i), p.getZ(i)))).toBeLessThan(0.004)
  })
  it('normals point outward', () => {
    const p = g.getAttribute('position'), n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i += 7) expect((p.getX(i) - 0.1) * n.getX(i) + p.getY(i) * n.getY(i) + (p.getZ(i) + 0.05) * n.getZ(i)).toBeGreaterThan(0.3)
  })
})
