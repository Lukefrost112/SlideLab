import * as THREE from 'three'
import { sampleObject3D } from 'slidelab'
import type { SampledModel } from 'slidelab'

// Neutral models for the demos, built from plain three.js shapes. The helpers return sampled points (evenly spaced, seeded).

const BONE = 0xefe9dd, HEAT = 0xff7a2f, ICE = 0x8fd3e6
const mat = (c: number) => new THREE.MeshBasicMaterial({ color: c })

/** A cylindrical battery cell: can, crimp groove, shoulder, terminal button, label sleeve. y is up; 1 unit = about 2 cm. */
export function cellObject(): THREE.Group {
  const g = new THREE.Group()
  const add = (geo: THREE.BufferGeometry, y: number, c = BONE) => {
    const m = new THREE.Mesh(geo, mat(c))
    m.position.y = y
    g.add(m)
    return m
  }
  add(new THREE.CylinderGeometry(1, 1, 3.2, 96, 1, false), 0, BONE)
  add(new THREE.CylinderGeometry(1.03, 1.03, 2.5, 96, 1, true), -0.15, HEAT) // sleeve, slightly proud
  add(new THREE.TorusGeometry(0.97, 0.05, 12, 96).rotateX(Math.PI / 2), 1.25, BONE) // groove
  add(new THREE.CylinderGeometry(0.62, 0.9, 0.18, 64), 1.69, BONE) // shoulder
  add(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 48), 1.88, ICE) // terminal
  add(new THREE.TorusGeometry(0.55, 0.03, 8, 64).rotateX(Math.PI / 2), 1.62, BONE)
  add(new THREE.CylinderGeometry(0.92, 1, 0.1, 64), -1.62, BONE)
  return g
}

/** A pack: a grid of cells, standing, with a thin holder plate under and over them. */
export function packObject(cols = 4, rows = 3): THREE.Group {
  const g = new THREE.Group()
  const gap = 2.4
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const c = cellObject()
      c.position.set((i - (cols - 1) / 2) * gap, 0, (j - (rows - 1) / 2) * gap)
      g.add(c)
    }
  }
  const w = cols * gap + 0.6, d = rows * gap + 0.6
  for (const y of [-1.85]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mat(ICE))
    p.position.y = y
    g.add(p)
  }
  return g
}

/** A car body in side profile, extruded, with four wheels. Length along x (about 4.5), up is y. */
export function carObject(): THREE.Group {
  const g = new THREE.Group()
  const s = new THREE.Shape()
  s.moveTo(0, 0.42)
  s.lineTo(0.02, 0.8)
  s.quadraticCurveTo(0.08, 0.95, 0.75, 1.0)
  s.bezierCurveTo(1.15, 1.04, 1.4, 1.5, 1.95, 1.55)
  s.lineTo(2.7, 1.55)
  s.bezierCurveTo(3.25, 1.52, 3.45, 1.12, 3.9, 1.02)
  s.lineTo(4.3, 0.9)
  s.quadraticCurveTo(4.6, 0.82, 4.58, 0.52)
  s.lineTo(4.5, 0.4)
  s.lineTo(3.95, 0.4)
  s.absarc(3.5, 0.4, 0.45, 0, Math.PI, false)
  s.lineTo(1.45, 0.4)
  s.absarc(1.0, 0.4, 0.45, 0, Math.PI, false)
  s.lineTo(0, 0.42)
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 6, curveSegments: 24 }), mat(BONE))
  body.position.z = -0.75
  g.add(body)
  for (const x of [1.0, 3.5]) {
    for (const z of [-0.86, 0.86]) {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.13, 14, 40), mat(HEAT))
      wheel.position.set(x, 0.4, z)
      g.add(wheel)
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.12, 24).rotateX(Math.PI / 2), mat(ICE))
      hub.position.set(x, 0.4, z)
      g.add(hub)
    }
  }
  return g
}

const cache = new Map<string, SampledModel>()
/** Sampled once per page. */
export function model(name: 'cell' | 'pack' | 'car', count = 100000): SampledModel {
  const key = `${name}:${count}`
  let m = cache.get(key)
  if (!m) {
    const obj = name === 'cell' ? cellObject() : name === 'pack' ? packObject() : carObject()
    m = sampleObject3D(obj, count, { seed: 7 })
    cache.set(key, m)
  }
  return m
}
