import { Box3 } from 'three'
import type { BufferGeometry, InstancedMesh, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { buildZoom, carHero, carPackModules, zoomParts, zoomRig } from '../../src/three/index.ts'

const root = buildZoom()
root.updateMatrixWorld(true)
const named = (n: string): Object3D => { let f: Object3D | undefined; root.traverse((o) => { if (o.name === n && !f) f = o }); if (!f) throw new Error(n); return f }
const tris = (o: Object3D): number => {
  let n = 0
  o.traverse((c) => {
    const m = c as Mesh
    if (!m.isMesh) return
    const g: BufferGeometry = m.geometry
    const t = (g.index ? g.index.count : g.getAttribute('position').count) / 3
    n += t * ((c as InstancedMesh).isInstancedMesh ? (c as InstancedMesh).count : 1)
  })
  return n
}

describe('zoom', () => {
  it('has every part the rig names', () => {
    const names = new Set<string>()
    root.traverse((o) => names.add(o.name))
    for (const [k, v] of Object.entries(zoomParts())) if (typeof v === 'string') expect(names.has(v), `${k} -> ${v}`).toBe(true)
    expect(() => zoomRig()).not.toThrow()
  })
  it('the detailed cell stands exactly where one of the pack cell tops is, and is as big as the pack cells', () => {
    const hero = carHero()
    const mod = carPackModules()[hero.module]!
    expect(mod.cells[hero.cell]).toEqual(hero.position)
    const b = new Box3().setFromObject(named('HeroCell'))
    // cell axis on the cell top's centre, top just above its top, 21 mm across and 70 mm tall
    expect((b.min.x + b.max.x) / 2).toBeCloseTo(hero.position[0], 3)
    expect((b.min.z + b.max.z) / 2).toBeCloseTo(hero.position[2], 3)
    expect(b.max.y - hero.position[1]).toBeGreaterThan(0)
    expect(b.max.y - hero.position[1]).toBeLessThan(0.002)
    expect(b.max.x - b.min.x).toBeGreaterThan(0.0205)
    expect(b.max.x - b.min.x).toBeLessThan(0.0215)
    expect(b.max.y - b.min.y).toBeGreaterThan(0.069)
    expect(b.max.y - b.min.y).toBeLessThan(0.073)
    // inside its module's footprint and below the module's top
    expect(Math.abs(hero.position[0] - mod.x)).toBeLessThan(mod.w / 2)
    expect(b.min.y).toBeGreaterThan(mod.y - mod.h / 2)
  })
  it('keeps every cell of the pack: the split loses none', () => {
    const all = carPackModules().reduce((s, m) => s + m.cells.length, 0)
    const count = (n: string) => (named(n) as InstancedMesh).count
    expect(count('Cells') + count('HeroCells') + count('HeroTop')).toBe(all)
  })
  it('stays under 500k triangles at every step', () => {
    const t = (n: string) => tris(named(n))
    const everything = tris(root)
    const hidden = t('HeroCell') + t('HeroSocket')
    // car and floor: the whole model but the close-up; the later steps show less than that
    expect(everything - hidden).toBeLessThan(500_000)
    expect(t('HeroCell') + t('HeroModule') + t('HeroCells') + t('HeroSocket')).toBeLessThan(500_000)
  })
})
