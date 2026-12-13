import { Box3, Vector3 } from 'three'
import type { BufferGeometry, InstancedMesh, Mesh, Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import {
  bladeGeometry, bladeWork, buildTurbine, defaultTriangle, passage, rotorAngles, sectionOutline, stageTemperatures, stageTriangle, statorAngles, turbineLayout, turbineParts, turbineRig, turbineStreamlines,
} from '../../src/three/index.ts'

function signedVolume(g: BufferGeometry): number {
  const pos = g.getAttribute('position'), idx = g.index
  const n = idx ? idx.count : pos.count
  const v = (i: number) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i) : i)
  let sum = 0
  for (let i = 0; i < n; i += 3) sum += v(i).dot(v(i + 1).cross(v(i + 2))) / 6
  return sum
}
const L = turbineLayout(3)
const turbine = buildTurbine()
turbine.updateMatrixWorld(true)
const byName = new Map<string, Object3D>()
turbine.traverse((o) => { if (o.name) byName.set(o.name, o) })
const box = (o: Object3D) => new Box3().setFromObject(o)

describe('blade angles (the direction the rotor turns is +phi)', () => {
  const tri = stageTriangle(L.stages[0]!)
  const radii = [L.stages[0]!.hub, tri.rm, L.stages[0]!.tip]
  it('a stator turns the gas toward the direction of rotation, a rotor sends it out against it', () => {
    for (const r of radii) {
      const s = statorAngles(tri, r, true), q = rotorAngles(tri, r)
      expect(s.outlet).toBeGreaterThan(s.inlet + 40)
      expect(q.outlet).toBeLessThan(0)
      expect(q.outlet).toBeLessThan(q.inlet - 50)
    }
  })
  it('the first stator takes the gas in along the axis; the later ones take what the rotor before them sends out', () => {
    expect(statorAngles(tri, tri.rm, true).inlet).toBe(0)
    expect(statorAngles(tri, tri.rm, false).inlet).toBeLessThan(0)
  })
  it('the blade twists from hub to tip as the velocity triangles ask (more turning at the hub)', () => {
    const hub = rotorAngles(tri, radii[0]!), tip = rotorAngles(tri, radii[2]!)
    expect(hub.inlet - hub.outlet).toBeGreaterThan(tip.inlet - tip.outlet + 20)
    expect(hub.inlet).toBeGreaterThan(tip.inlet)
  })
  it('extracts the same positive work at every radius (free vortex), so the gas pushes the rotor along its turning direction', () => {
    const w = radii.map((r) => bladeWork(tri, r))
    for (const x of w) expect(x).toBeGreaterThan(1)
    expect(Math.max(...w) - Math.min(...w)).toBeLessThan(1e-9)
    expect(w[0]).toBeCloseTo(defaultTriangle.speed * (Math.tan((defaultTriangle.alpha * Math.PI) / 180) - defaultTriangle.exitSwirl), 9)
  })
})

describe('blade sections', () => {
  const spec = (inlet: number, outlet: number) => ({ inlet, outlet, chord: 0.055, thickness: 0.13 })
  it('a rotor section leans against the direction of rotation downstream, a stator section toward it', () => {
    const rot = sectionOutline(spec(30, -55)), sta = sectionOutline(spec(-15, 60))
    expect(rot.t[rot.trailing]! - rot.t[0]!).toBeLessThan(0)
    expect(sta.t[sta.trailing]! - sta.t[0]!).toBeGreaterThan(0)
    expect(rot.x[rot.trailing]! - rot.x[0]!).toBeCloseTo(0.055, 6) // the axial chord is what was asked
  })
  it('its two sides never cross: the outline is a simple polygon', () => {
    const o = sectionOutline(spec(30, -55))
    const seg = (i: number) => [[o.x[i]!, o.t[i]!], [o.x[(i + 1) % o.x.length]!, o.t[(i + 1) % o.x.length]!]] as const
    const cross = (a: readonly (readonly number[])[], b: readonly (readonly number[])[]) => {
      const d = (p: readonly number[], q: readonly number[], r: readonly number[]) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!)
      return d(a[0]!, a[1]!, b[0]!) * d(a[0]!, a[1]!, b[1]!) < 0 && d(b[0]!, b[1]!, a[0]!) * d(b[0]!, b[1]!, a[1]!) < 0
    }
    for (let i = 0; i < o.x.length; i++) for (let j = i + 2; j < o.x.length; j++) {
      if (i === 0 && j === o.x.length - 1) continue
      expect(cross(seg(i), seg(j)), `${i} ${j}`).toBe(false)
    }
  })
  it('neighbouring blades of every row of the machine do not touch, at hub, middle and tip', () => {
    const cross = (a: number[][], b: number[][]) => {
      const d = (p: number[], q: number[], r: number[]) => (q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!)
      return d(a[0]!, a[1]!, b[0]!) * d(a[0]!, a[1]!, b[1]!) < 0 && d(b[0]!, b[1]!, a[0]!) * d(b[0]!, b[1]!, a[1]!) < 0
    }
    for (const s of L.stages) for (const row of ['rotor', 'stator'] as const) {
      const tri = stageTriangle(s)
      for (const r of [s.hub + 0.01, tri.rm, s.tip - 0.001]) {
        const ang = row === 'rotor' ? rotorAngles(tri, r) : statorAngles(tri, r, s.index === 0)
        const o = sectionOutline({ ...ang, chord: row === 'rotor' ? s.rotorChord : s.statorChord, thickness: 0.13 })
        const pitch = ((2 * Math.PI) / (row === 'rotor' ? s.blades : s.vanes)) * r
        const pts = o.x.map((x, i) => [x, o.t[i]!])
        const next = pts.map(([x, t]) => [x!, t! + pitch])
        for (let i = 0; i < pts.length; i++) for (let j = 0; j < next.length; j++) {
          expect(cross([pts[i]!, pts[(i + 1) % pts.length]!], [next[j]!, next[(j + 1) % next.length]!]), `${row} stage ${s.index} r ${r}`).toBe(false)
        }
        // and the gap between them is open: the axial distance between the leading edges' lines leaves a passage
        expect(Math.max(...o.t) - Math.min(...o.t)).toBeGreaterThan(pitch * 0.2)
      }
    }
  })
  it('a lofted blade is a closed solid with outward faces', () => {
    const tri = stageTriangle(L.stages[1]!)
    const g = bladeGeometry({ rRoot: 0.15, rTip: 0.24, angles: (r) => rotorAngles(tri, r), chord: 0.06, thickness: 0.13 })
    expect(signedVolume(g)).toBeGreaterThan(1e-8)
    const g2 = bladeGeometry({ rRoot: 0.16, rTip: 0.24, angles: (r) => statorAngles(tri, r, false), chord: 0.05, thickness: 0.12 })
    expect(signedVolume(g2)).toBeGreaterThan(1e-8)
  })
})

describe('buildTurbine', () => {
  it('has every part its rig map names', () => {
    for (const spec of Object.values(turbineParts())) {
      const names = typeof spec === 'string' ? [spec] : Array.isArray(spec) ? spec : [spec.each.replace('*', '1'), spec.each.replace('*', '3')]
      for (const n of names) expect(byName.has(n), n).toBe(true)
    }
  })
  it('makes every solid part closed with outward faces', () => {
    turbine.traverse((o) => {
      const m = o as Mesh
      if (m.isMesh) expect(signedVolume(m.geometry), m.name).toBeGreaterThan(1e-9)
    })
  })
  it('draws the blades with one instanced mesh a row, and keeps the triangle count low', () => {
    let tris = 0
    turbine.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      const n = ((m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3) * ((m as InstancedMesh).isInstancedMesh ? (m as InstancedMesh).count : 1)
      tris += n
    })
    expect(tris).toBeLessThan(300000)
    expect((byName.get('Blades_1') as InstancedMesh).count).toBe(L.stages[0]!.blades)
    expect((byName.get('Vanes_3') as InstancedMesh).count).toBe(L.stages[2]!.vanes)
  })
  it('lies along x, the casing grows toward the outlet, and the blades are inside the casing', () => {
    expect(box(byName.get('Casing_1')!).max.y).toBeLessThan(box(byName.get('Casing_3')!).max.y)
    expect(box(byName.get('CasingOut')!).max.y).toBeGreaterThan(box(byName.get('Casing_3')!).max.y)
    for (const s of L.stages) {
      const blades = box(byName.get(`Blades_${s.index + 1}`)!), casing = box(byName.get(`Casing_${s.index + 1}`)!)
      expect(blades.max.y).toBeLessThanOrEqual(s.tip + 1e-6)
      expect(s.tip).toBeLessThan(s.casing)
      expect(blades.min.x).toBeGreaterThan(casing.min.x)
      expect(blades.max.x).toBeLessThan(casing.max.x)
      // rotors and stators do not share any axial space
      const st = box(byName.get(`Stator_${s.index + 1}`)!)
      expect(st.max.x).toBeLessThan(box(byName.get(`Rotor_${s.index + 1}`)!).min.x)
    }
  })
  it('rotor blades spread round the whole circle', () => {
    const b = box(byName.get('Blades_2')!)
    expect(b.min.y).toBeLessThan(-0.15)
    expect(b.max.z).toBeGreaterThan(0.15)
  })
})

describe('the gas', () => {
  it('cools in every stage', () => {
    const t = stageTemperatures({ t0: 900, p0: 1e6 })
    expect(t).toHaveLength(4)
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeLessThan(t[i - 1]!)
    // one stage: T0 (1 - eta (1 - pr^-(g-1)/g))
    expect(t[1]).toBeCloseTo(900 - 0.9 * 900 * (1 - 1.6 ** (-0.4 / 1.4)), 6)
  })
  it('streamlines stay inside the passage and swirl toward the direction of rotation after a stator', () => {
    const { paths, temperature, layout } = turbineStreamlines({ t0: 900, p0: 1e6 })
    for (const p of paths) for (const [x, y, z] of p) {
      const r = Math.hypot(y, z), g = passage(x, layout)
      expect(r).toBeGreaterThanOrEqual(g.hub - 1e-9)
      expect(r).toBeLessThanOrEqual(g.tip + 1e-9)
    }
    // temperature falls along the machine
    expect(temperature(-0.1)).toBeCloseTo(900, 6)
    expect(temperature(layout.length + 0.1)).toBeCloseTo(stageTemperatures({ t0: 900, p0: 1e6 }).at(-1)!, 6)
    // after the first stator the line has moved toward +phi: phi grows
    const p = paths[0]!
    const phi = (i: number) => Math.atan2(p[i]![2], p[i]![1])
    const iStator = p.findIndex((q) => q[0] > layout.stages[0]!.statorX + 0.02)
    const iRotor = p.findIndex((q) => q[0] > layout.stages[0]!.rotorX + 0.04)
    const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
    expect(wrap(phi(iRotor) - phi(iStator))).toBeGreaterThan(0.3)
  })
})

describe('turbineRig', () => {
  it('turns the rotors a whole number of turns, so they come to rest where they started', () => {
    const rig = turbineRig()
    expect(rig.states.running.turn!.rotors![0]! % 360).toBe(0)
    expect(rig.states.running.turn!.shaft![0]).toBe(rig.states.running.turn!.rotors![0])
    expect(rig.states.whole.turn).toBeUndefined()
  })
})
