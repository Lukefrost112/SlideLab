import { Box3, Matrix4 } from 'three'
import type { InstancedMesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { buildBatteryPack, buildJourney, journeyCell, journeyParts } from '../../src/three/index.ts'

const named = (root: Object3D, name: string): Object3D => {
  let hit: Object3D | undefined
  root.traverse((o) => { if (o.name === name && !hit) hit = o })
  if (!hit) throw new Error(`no node ${name}`)
  return hit
}

describe('journey model', () => {
  const at = journeyCell()
  const root = buildJourney()
  root.updateMatrixWorld(true)

  it('has the same pack plus one detailed cell', () => {
    const names = new Set<string>()
    root.traverse((o) => { if (o.name) names.add(o.name) })
    for (const n of ['HeroCell', 'Can', 'Electrodes', 'Wrap', 'Module_8', 'Cans_8']) expect(names.has(n), n).toBe(true)
    expect(Object.keys(journeyParts())).toContain('cellCan')
  })

  it('puts the detailed cell exactly where the module had that cell', () => {
    const plain = buildBatteryPack()
    plain.updateMatrixWorld(true)
    const slot = new Box3().setFromObject(named(plain, `Wraps_${at.module}`)) // the whole module's sleeves: the cell must fit inside
    const hero = new Box3().setFromObject(named(root, 'HeroCell'))
    expect(hero.min.x).toBeGreaterThanOrEqual(slot.min.x - 1e-6)
    expect(hero.max.x).toBeLessThanOrEqual(slot.max.x + 1e-6)
    expect(hero.min.z).toBeGreaterThanOrEqual(slot.min.z - 1e-6)
    expect(hero.max.z).toBeLessThanOrEqual(slot.max.z + 1e-6)
    // centre line and size of that one cell: the pack's own cell diameter and height
    const L = at.layout
    expect((hero.min.x + hero.max.x) / 2).toBeCloseTo(at.position[0], 4)
    expect((hero.min.z + hero.max.z) / 2).toBeCloseTo(at.position[2], 4)
    expect(hero.max.x - hero.min.x).toBeCloseTo(L.cell.diameter + 0.00012, 4)
    expect(hero.min.y).toBeCloseTo(L.y.padTop, 3)
    expect(hero.max.y).toBeCloseTo(L.y.padTop + L.cell.height, 3)
  })

  it('switches off that cell of the module and no other', () => {
    for (const part of ['Cans', 'Windings', 'Wraps', 'Caps']) {
      const im = named(root, `${part}_${at.module}`) as InstancedMesh
      const m = new Matrix4()
      im.getMatrixAt(at.index, m)
      expect(m.elements[0]).toBe(0)
      im.getMatrixAt(at.index + 1, m)
      expect(m.elements[0]).toBe(1)
      const other = named(root, `${part}_1`) as InstancedMesh
      other.getMatrixAt(at.index, m)
      expect(m.elements[0]).toBe(1)
    }
  })

  it('is on the line a section through the second row of modules cuts', () => {
    expect(at.position[2]).toBeCloseTo(at.layout.rowCentre(1), 5)
  })

  it('names the choices for a cell that does not exist', () => {
    expect(() => journeyCell({ module: 99 })).toThrow(/module must be 1 to 10/)
    expect(() => journeyCell({ cell: { row: 50, col: 0 } })).toThrow(/row 0 to 20/)
  })
})

describe('phase change layer', () => {
  it('is one slab per module with a hole for every cell, and absent by default', () => {
    const plain = buildBatteryPack()
    let none = true
    plain.traverse((o) => { if (/^Pcm_/.test(o.name)) none = false })
    expect(none).toBe(true)
    const withPcm = buildBatteryPack({ cellsPerRow: 5, rows: 5, modulesX: 2, modulesZ: 1, pitch: 0.034, pcm: {} })
    const slabs: Object3D[] = []
    withPcm.traverse((o) => { if (/^Pcm_/.test(o.name)) slabs.push(o) })
    expect(slabs.length).toBe(2)
    const b = new Box3().setFromObject(slabs[0]!)
    expect(b.max.y - b.min.y).toBeCloseTo(0.07 * 0.78, 4)
  })
})
