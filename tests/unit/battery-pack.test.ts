import { Box3, Mesh, Vector3 } from 'three'
import type { InstancedMesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { batteryPackParts, buildBatteryPack, coolantLanes, defaultPack, packLayout } from '../../src/three/index.ts'

const L = packLayout(defaultPack)
const pack = buildBatteryPack()
pack.updateMatrixWorld(true)

const find = (name: string): Object3D => {
  let hit: Object3D | undefined
  pack.traverse((o) => { if (o.name === name && !hit) hit = o })
  if (!hit) throw new Error(`no node ${name}`)
  return hit
}
const box = (name: string) => new Box3().setFromObject(find(name))

describe('battery pack model', () => {
  it('has every part the rig names', () => {
    const names = new Set<string>()
    pack.traverse((o) => { if (o.name) names.add(o.name) })
    for (const [part, spec] of Object.entries(batteryPackParts)) {
      const patterns = typeof spec === 'string' ? [spec] : Array.isArray(spec) ? spec : [spec.each]
      for (const p of patterns) {
        const re = new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$')
        expect([...names].some((n) => re.test(n)), `${part}: ${p}`).toBe(true)
      }
    }
  })

  it('has the cell count the parameters say', () => {
    let cells = 0
    pack.traverse((o) => { if (/^Cans_/.test(o.name)) cells += (o as InstancedMesh).count })
    expect(cells).toBe(defaultPack.cellsPerRow * defaultPack.rows * defaultPack.modulesX * defaultPack.modulesZ)
  })

  it('stacks the layers so each touches the next', () => {
    const tol = 1e-4
    const plate = box('CoolantPlate'), tray = box('Tray_Floor'), lid = box('Lid')
    expect(tray.min.y).toBeCloseTo(plate.max.y, 4) // the tray floor sits on the cooling plate
    expect(lid.min.y).toBeGreaterThan(box('Seal').min.y - tol) // the lid sits on the seal, which sits on the flange
    expect(box('Seal').min.y).toBeCloseTo(box('Tray_Flange').max.y, 4)
    expect(lid.min.y).toBeCloseTo(box('Seal').max.y, 4)
  })

  it('keeps the cells inside the tray and clear of the lid', () => {
    const inner = new Box3(new Vector3(-L.innerX / 2, L.y.floorTop, -L.innerZ / 2), new Vector3(L.innerX / 2, L.y.flangeTop, L.innerZ / 2))
    const lid = box('Lid')
    for (let n = 1; n <= defaultPack.modulesX * defaultPack.modulesZ; n++) {
      const m = box(`Module_${n}`)
      expect(inner.clone().expandByScalar(1e-6).containsBox(m), `module ${n} inside the tray`).toBe(true)
      expect(m.max.y, `module ${n} below the lid`).toBeLessThan(lid.min.y)
    }
  })

  it('keeps neighbouring modules apart', () => {
    const count = defaultPack.modulesX * defaultPack.modulesZ
    const boxes = Array.from({ length: count }, (_, i) => box(`Module_${i + 1}`))
    for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) {
      expect(boxes[a]!.intersectsBox(boxes[b]!), `modules ${a + 1} and ${b + 1} overlap`).toBe(false)
    }
  })

  it('keeps the electronics beside the modules, on the tray floor', () => {
    const e = box('Electronics')
    expect(e.min.y).toBeGreaterThanOrEqual(L.y.floorTop - 1e-4)
    for (let n = 1; n <= defaultPack.modulesX * defaultPack.modulesZ; n++) expect(e.intersectsBox(box(`Module_${n}`)), `electronics hit module ${n}`).toBe(false)
  })

  it('has cooling lanes that fit the plate and whose ribs leave a way through', () => {
    const C = coolantLanes(L)
    const plate = box('CoolantPlate')
    expect(C.z[0]! - C.channel / 2).toBeGreaterThanOrEqual(plate.min.z + C.wall - 1e-6)
    expect(C.z.at(-1)! + C.channel / 2).toBeLessThanOrEqual(plate.max.z - C.wall + 1e-6)
    for (let k = 0; k < C.lanes - 1; k++) {
      const rib = box(`Plate_Rib_${k + 1}`)
      expect(rib.min.z).toBeGreaterThanOrEqual(C.z[k]! + C.channel / 2 - 1e-6)
      expect(rib.max.z).toBeLessThanOrEqual(C.z[k + 1]! - C.channel / 2 + 1e-6)
      // The rib stops short of one end wall: that gap is where the flow turns round.
      const gap = k % 2 === 0 ? C.xMax - rib.max.x : rib.min.x - C.xMin
      expect(gap).toBeGreaterThan(C.channel)
    }
  })

  it('only holds meshes with geometry', () => {
    pack.traverse((o) => { if ((o as Mesh).isMesh) expect((o as Mesh).geometry.attributes.position!.count).toBeGreaterThan(0) })
  })
})
