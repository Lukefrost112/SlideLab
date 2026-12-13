import { Box3, Vector3 } from 'three'
import type { BufferGeometry, InstancedMesh, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { CAR, AXLE_X, WHEEL_R, carBody as body, buildCar, carParts, carRig, COOLANT_PATH, COOLANT_STAGES, carGreenhouse as greenhouse } from '../../src/three/index.ts'
import { curve } from '../../src/three/models/carbody.ts'

const car = buildCar()
car.updateMatrixWorld(true)
const byName = new Map<string, Object3D>()
car.traverse((o) => { if (o.name) byName.set(o.name, o) })
const box = (o: Object3D) => new Box3().setFromObject(o)

function volume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index
  const n = idx ? idx.count : pos.count
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let s = 0
  for (let i = 0; i < n; i += 3) s += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return s
}
/** Every directed edge must have its opposite (a closed surface), counting vertices by position. */
function closed(g: BufferGeometry): boolean {
  const pos = g.getAttribute('position'), idx = g.index!
  const key = (i: number) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`
  const e = new Map<string, number>()
  for (let t = 0; t < idx.count; t += 3) for (let k = 0; k < 3; k++) {
    const a = key(idx.getX(t + k)), b = key(idx.getX(t + ((k + 1) % 3)))
    if (a === b) continue
    const f = `${a}>${b}`, r = `${b}>${a}`
    if (e.get(r)) e.set(r, e.get(r)! - 1)
    else e.set(f, (e.get(f) ?? 0) + 1)
  }
  return [...e.values()].every((c) => c === 0)
}

describe('car', () => {
  it('has the size of a mid-size sedan: 4.6 m long, 1.85 m wide, 1.45 m high, wheelbase 2.9 m, wheels 0.68 m', () => {
    const b = box(byName.get('Body')!), g = box(byName.get('Glass')!), r = box(byName.get('Roof')!)
    const length = b.max.x - b.min.x, width = b.max.z - b.min.z
    const height = Math.max(g.max.y, r.max.y)
    expect(length).toBeGreaterThan(CAR.length - 0.08)
    expect(length).toBeLessThan(CAR.length + 0.02)
    expect(width).toBeGreaterThan(CAR.width - 0.1)
    expect(width).toBeLessThan(CAR.width + 0.03)
    expect(height).toBeGreaterThan(CAR.height - 0.03)
    expect(height).toBeLessThan(CAR.height + 0.02)
    const w1 = box(byName.get('Wheel_1')!), w3 = box(byName.get('Wheel_3')!)
    expect((w1.min.x + w1.max.x) / 2 - (w3.min.x + w3.max.x) / 2).toBeCloseTo(CAR.wheelbase, 3)
    expect(w1.max.y - w1.min.y).toBeCloseTo(CAR.wheelDiameter, 2)
    expect(w1.min.y).toBeCloseTo(0, 3)
    expect(AXLE_X * 2).toBeCloseTo(CAR.wheelbase, 6)
    expect(WHEEL_R * 2).toBeCloseTo(CAR.wheelDiameter, 6)
  })
  it('every part the rig names is in the model, and the body parts and pipes are closed solids with outward faces', () => {
    for (const [name, node] of Object.entries(carParts())) {
      const names = typeof node === 'string' ? [node] : []
      for (const n of names) expect(byName.has(n), `${name} -> ${n}`).toBe(true)
    }
    for (const name of ['Body', 'Trim', 'Glass', 'Roof']) {
      const g = (byName.get(name) as Mesh).geometry
      expect(volume(g), name).toBeGreaterThan(0)
      expect(closed(g), name).toBe(true)
    }
    for (const name of ['Pipe_1', 'Pipe_4', 'Pipe_7', 'Motor', 'Inverter', 'Radiator', 'HeatPump', 'PackTray', 'Modules', 'Tyre', 'Rim']) expect(volume((byName.get(name) as Mesh).geometry), name).toBeGreaterThan(0)
  })
  it('stays under 300 000 triangles, with the cells instanced', () => {
    let tris = 0
    car.traverse((o) => { const m = o as Mesh; if (m.geometry) { const g = m.geometry; tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3 * ((m as InstancedMesh).count ?? 1) } })
    expect(tris).toBeLessThan(300_000)
    expect((byName.get('Cells') as InstancedMesh).count).toBeGreaterThan(2000)
  })
  it('the body is solid at the middle and empty above and beside it; the wheel arches are open and the floor between the wheels is not', () => {
    expect(body(0, 0.6, 0)).toBeLessThan(0)
    expect(body(0, 1.2, 0)).toBeGreaterThan(0)
    expect(body(0, 0.6, 1.1)).toBeGreaterThan(0)
    expect(body(AXLE_X, WHEEL_R, 0.8)).toBeGreaterThan(0) // inside the arch, where the tyre is
    expect(body(AXLE_X, WHEEL_R, 0.3)).toBeLessThan(0) // between the wheels: the underbody stays
    expect(greenhouse(-0.5, 1.2, 0)).toBeLessThan(0)
    expect(greenhouse(-0.5, 1.2, 0.95)).toBeGreaterThan(0)
  })
  it('the pack is in the floor, the motor on the rear axle, the radiator in front, none of them outside the body outline', () => {
    const pack = box(byName.get('Pack')!), motor = box(byName.get('Motor')!), rad = box(byName.get('Radiator')!)
    expect(pack.min.y).toBeGreaterThan(0.1)
    expect(pack.max.y).toBeLessThan(0.35)
    expect(Math.abs((motor.min.x + motor.max.x) / 2 + AXLE_X)).toBeLessThan(0.05)
    expect(rad.min.x).toBeGreaterThan(AXLE_X)
    for (const b of [pack, motor, rad]) { expect(b.max.x).toBeLessThan(CAR.length / 2); expect(b.min.x).toBeGreaterThan(-CAR.length / 2) }
  })
  it('the coolant loop starts at the radiator and ends at the radiator, and its stages cover all the pipes', () => {
    expect(COOLANT_PATH[0]![0]).toBeGreaterThan(1.9)
    expect(COOLANT_PATH[COOLANT_PATH.length - 1]![0]).toBeGreaterThan(1.9)
    expect(COOLANT_STAGES.at(-1)!.to).toBe(COOLANT_PATH.length - 1)
    for (const s of COOLANT_STAGES) expect(byName.has(s.name)).toBe(true)
  })
  it('the rig has the five states, and lift raises only what is bolted to the body', () => {
    const rig = carRig()
    expect(Object.keys(rig.states ?? {})).toEqual(expect.arrayContaining(['whole', 'xray', 'cooling', 'pack', 'lift']))
    const lift = (rig.states as Record<string, { move?: Record<string, number[]> }>).lift!.move!
    expect(Object.keys(lift)).toEqual(expect.arrayContaining(['body', 'glass', 'roof', 'cabin']))
    expect(lift.wheels).toBeUndefined()
    expect(lift.pack).toBeUndefined()
  })
  it('buildCar({ body: false }) is the skateboard: pack, motor, radiator, wheels and pipes, no body', () => {
    const board = buildCar({ body: false })
    const names = new Set<string>()
    board.traverse((o) => { if (o.name) names.add(o.name) })
    for (const n of ['Pack', 'DriveUnit', 'FrontEnd', 'Pipes', 'Wheel_1', 'Chassis']) expect(names.has(n), n).toBe(true)
    for (const n of ['Body', 'Glass', 'Roof', 'Trim', 'Lamps']) expect(names.has(n), n).toBe(false)
    const rig = carRig({ skateboard: true }) as unknown as { parts?: Record<string, string | string[] | { each: string }> }
    for (const [part, node] of Object.entries(rig.parts ?? {})) if (typeof node === 'string') expect(names.has(node), `${part} -> ${node}`).toBe(true)
  })
  it('the profile curve passes through its points and stays flat beyond the ends', () => {
    const f = curve([[0, 1], [1, 2], [2, 0]])
    expect(f(0)).toBeCloseTo(1, 9); expect(f(1)).toBeCloseTo(2, 9); expect(f(2)).toBeCloseTo(0, 9)
    expect(f(-5)).toBe(1); expect(f(9)).toBe(0)
  })
})
