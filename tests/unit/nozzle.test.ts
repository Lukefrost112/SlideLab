import { Box3, Vector3 } from 'three'
import type { BufferGeometry, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { buildNozzle, defaultNozzle, gasSliceTemperatures, nozzleLength, nozzleParts, nozzleRadius, nozzleRig, nozzleStreamlines, stagePoints } from '../../src/three/index.ts'
import { areaRatio, temperatureRatio } from '../../src/three/models/isentropic.ts'

function signedVolume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index
  const n = idx ? idx.count : pos.count
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let sum = 0
  for (let i = 0; i < n; i += 3) sum += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return sum
}
const L = nozzleLength(defaultNozzle)
const nozzle = buildNozzle()
nozzle.updateMatrixWorld(true)
const byName = new Map<string, Object3D>()
nozzle.traverse((o) => { if (o.name) byName.set(o.name, o) })
const box = (o: Object3D) => new Box3().setFromObject(o)

describe('buildNozzle', () => {
  it('has every part its rig map names', () => {
    for (const spec of Object.values(nozzleParts())) {
      const names = typeof spec === 'string' ? [spec] : Array.isArray(spec) ? spec : []
      for (const n of names) expect(byName.has(n), n).toBe(true)
    }
    expect(byName.has('Gas_1') && byName.has('Gas_64')).toBe(true)
  })
  it('makes every part a closed solid with outward faces', () => {
    nozzle.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh) expect(signedVolume(m.geometry), m.name).toBeGreaterThan(1e-12)
    })
  })
  it('lies along x from the inlet face at 0 to the outlet face at its length', () => {
    const b = box(nozzle)
    expect(b.min.x).toBeGreaterThan(-0.01) // only the bolt heads stand out of the faces
    expect(b.max.x).toBeLessThan(L + 0.01)
    expect(box(byName.get('InletFlange')!).min.x).toBeCloseTo(0, 6)
    expect(box(byName.get('OutletFlange')!).max.x).toBeCloseTo(L, 6)
  })
  it('keeps the gas inside the bore: no gas slice reaches the wall', () => {
    const wall = box(byName.get('Wall')!)
    for (let i = 1; i <= 64; i++) {
      const g = box(byName.get(`Gas_${i}`)!)
      const x = (g.min.x + g.max.x) / 2
      expect(g.max.y).toBeLessThan(nozzleRadius(g.max.x, defaultNozzle) + 1e-9)
      expect(g.max.y).toBeLessThan(wall.max.y)
      expect(x).toBeGreaterThan(0)
    }
  })
  it('has the throat radius in the narrowest gas slice, and the isentropic area ratio at the outlet', () => {
    const slices = Array.from({ length: 64 }, (_, i) => box(byName.get(`Gas_${i + 1}`)!).max.y)
    expect(Math.min(...slices)).toBeGreaterThan(defaultNozzle.throatRadius * 0.96)
    expect((nozzleRadius(L, defaultNozzle) / defaultNozzle.throatRadius) ** 2).toBeCloseTo(areaRatio(2), 6)
  })
  it('gives each slice the temperature that belongs to its Mach number: warm at the inlet, cold at the outlet', () => {
    const t = gasSliceTemperatures({ t0: 600, p0: 5e5 })
    expect(t).toHaveLength(64)
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeLessThanOrEqual(t[i - 1]! + 1e-9)
    expect(t[0]! / 600).toBeGreaterThan(0.98)
    expect(t.at(-1)! / 600).toBeCloseTo(temperatureRatio(2), 2)
  })
  it('draws streamlines inside the bore from the inlet to the outlet', () => {
    for (const path of nozzleStreamlines()) {
      expect(path[0]![0]).toBe(0)
      expect(path.at(-1)![0]).toBeCloseTo(L, 9)
      for (const [x, y, z] of path) expect(Math.hypot(y, z)).toBeLessThan(nozzleRadius(x, defaultNozzle))
    }
  })
})

describe('stagePoints', () => {
  const rig = nozzleRig({ temperatures: gasSliceTemperatures({ t0: 600, p0: 5e5 }), range: [300, 600], frame: { left: 0.3, right: 0.2, top: 0.03, bottom: 0.44 } })
  it('puts the inlet left of the outlet, inside the free part of the stage, and the middle between them', () => {
    const [a, m, b] = stagePoints(rig, nozzle, 'flow', [[0, 0, 0], [L / 2, 0, 0], [L, 0, 0]], { frame: { left: 0.3, right: 0.2, top: 0.03, bottom: 0.44 } })
    expect(a![0]).toBeGreaterThan(0.3 * 1920 - 1)
    expect(b![0]).toBeLessThan(0.8 * 1920 + 1)
    expect(m![0]).toBeGreaterThan(a![0])
    expect(m![0]).toBeLessThan(b![0])
    expect(Math.abs(m![0] - (a![0] + b![0]) / 2)).toBeLessThan(40) // the side view is nearly flat
  })
})
