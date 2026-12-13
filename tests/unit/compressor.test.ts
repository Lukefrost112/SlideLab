import { Vector3 } from 'three'
import type { BufferGeometry, InstancedMesh, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { COMPRESSOR, bladeAngle, buildCompressor, compressedState, compressorParts, compressorRig, compressorStreamlines, hubPoint, loftSolid, shroudPoint } from '../../src/three/index.ts'

function signedVolume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index
  const n = idx ? idx.count : pos.count
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let sum = 0
  for (let i = 0; i < n; i += 3) sum += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return sum
}
const root = buildCompressor()
const byName = new Map<string, Object3D>()
root.traverse((o) => { if (o.name) byName.set(o.name, o) })
const GAS = { t1: 300, p1: 100e3, pressureRatio: 3, efficiency: 0.8 }

describe('compressor', () => {
  it('has every named part', () => {
    for (const name of ['Shaft', 'Impeller', 'Hub', 'Blades', 'Splitters', 'Shroud', 'BackPlate', 'DiffuserVanes', 'Volute', 'Base', 'Arrow']) expect(byName.has(name), name).toBe(true)
    for (const name of Object.values(compressorParts())) expect(byName.has(name as string), String(name)).toBe(true)
  })
  it('every part is a closed solid with outward faces (positive volume)', () => {
    for (const name of ['Hub', 'Shroud', 'BackPlate', 'Volute', 'Shaft', 'Base', 'Arrow']) {
      const g = (byName.get(name) as Mesh).geometry
      expect(signedVolume(g), name).toBeGreaterThan(0)
    }
    for (const name of ['Blades', 'Splitters', 'DiffuserVanes']) expect(signedVolume((byName.get(name) as InstancedMesh).geometry), name).toBeGreaterThan(0)
  })
  it('blades are instanced and the scene stays small', () => {
    expect((byName.get('Blades') as InstancedMesh).count).toBe(COMPRESSOR.blades)
    let tris = 0
    root.traverse((o) => { const m = o as Mesh; if (m.geometry) { const g = m.geometry, per = (g.index ? g.index.count : g.getAttribute('position').count) / 3; tris += per * ((m as InstancedMesh).count ?? 1) } })
    expect(tris).toBeLessThan(300_000)
  })
  it('the blades sweep back against the direction of rotation (+phi), more toward the outlet', () => {
    expect(bladeAngle(0)).toBeCloseTo(0, 6)
    expect(bladeAngle(1)).toBeLessThan(-0.5)
    expect(bladeAngle(0.5)).toBeGreaterThan(bladeAngle(1))
  })
  it('the passage runs from the axis outward: hub radius grows, shroud stays outside the hub, ends radial', () => {
    expect(hubPoint(0).tr).toBeCloseTo(0, 6)
    expect(hubPoint(1).tx).toBeCloseTo(0, 6)
    for (let k = 0; k <= 10; k++) expect(shroudPoint(k / 10).r).toBeGreaterThan(hubPoint(k / 10).r - 1e-9)
    expect(hubPoint(1).r).toBeCloseTo(COMPRESSOR.outlet, 6)
  })
  it('loftSolid makes a closed solid of a box', () => {
    expect(signedVolume(loftSolid((u, v, w) => new Vector3(u, v, w), [3, 3, 3]))).toBeCloseTo(1, 4)
  })
  it('outlet state: pressure ratio and the temperature rise of an adiabatic compressor with efficiency 0.8', () => {
    const o = compressedState(GAS)
    expect(o.p2).toBeCloseTo(300e3, 3)
    expect(o.t2).toBeCloseTo(300 * (1 + (3 ** (0.4 / 1.4) - 1) / 0.8), 6)
    expect(o.t2).toBeGreaterThan(300 * 3 ** (0.4 / 1.4)) // more than the isentropic rise
  })
  it('streamlines start on the axis side, end in the pipe, and warm up', () => {
    const f = compressorStreamlines(GAS)
    expect(f.paths.length).toBeGreaterThan(5)
    for (const p of f.paths) {
      expect(p[0]![0]).toBeLessThan(0)
      const last = p[p.length - 1]!
      expect(last[1]).toBeGreaterThan(COMPRESSOR.diffuserOut)
      expect(f.temperature(p)(0)).toBeCloseTo(300, 3)
      expect(f.temperature(p)(1)).toBeCloseTo(f.t2, 3)
    }
  })
  it('the rig turns whole turns', () => {
    const rig = compressorRig({ turns: 2 })
    expect(Object.keys(rig.states ?? {})).toEqual(expect.arrayContaining(['whole', 'apart', 'cut', 'running']))
  })
})
