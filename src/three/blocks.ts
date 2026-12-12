import { BufferGeometry, ExtrudeGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, Object3D, Path, Quaternion, Shape, Vector3 } from 'three'
import type { Material, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Building blocks for models made in code. Every one is a closed solid with a small bevel, so edges catch light and a section cut can be capped.
// Units are whatever the model uses (the battery pack uses metres). Y is up; flat things are made in the XZ plane.

export type Vec3 = [number, number, number]

/** Same attributes everywhere, so geometries can be merged. */
function clean(g: BufferGeometry): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') out.deleteAttribute(k)
  if (!out.attributes.uv) out.setAttribute('uv', new Float32BufferAttribute(new Float32Array((out.attributes.position!.count) * 2), 2))
  return out
}

function volume(g: BufferGeometry): number {
  const p = g.attributes.position!
  const idx = g.index
  const n = idx ? idx.count : p.count
  let v = 0
  const a = new Vector3(), b = new Vector3(), c = new Vector3()
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2]
    a.fromBufferAttribute(p, i0)
    b.fromBufferAttribute(p, i1)
    c.fromBufferAttribute(p, i2)
    v += a.dot(b.cross(c)) / 6
  }
  return v
}

/** Make the faces point outwards (a revolved or swept profile can come out inside-out). */
function outward(g: BufferGeometry): BufferGeometry {
  if (volume(g) >= 0) return g
  const flipped = g.index ? g.toNonIndexed() : g
  const p = flipped.attributes.position!
  const nrm = flipped.attributes.normal
  const uv = flipped.attributes.uv
  for (let i = 0; i < p.count; i += 3) {
    for (const att of [p, nrm, uv]) {
      if (!att) continue
      const s = att.itemSize
      for (let k = 0; k < s; k++) {
        const t = att.getComponent(i + 1, k)
        att.setComponent(i + 1, k, att.getComponent(i + 2, k))
        att.setComponent(i + 2, k, t)
      }
    }
  }
  if (nrm) for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i))
  return flipped
}

export function merge(...parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts.map(clean), false)
  if (!g) throw new Error('merge: geometries could not be merged')
  return g
}

export function place(g: BufferGeometry, x = 0, y = 0, z = 0): BufferGeometry {
  return g.translate(x, y, z)
}

const SEG = 4

/** A box with rounded edges, centred on the origin. */
export function roundedBox(w: number, h: number, d: number, radius = Math.min(0.0025, Math.min(w, h, d) * 0.3)): BufferGeometry {
  return clean(new RoundedBoxGeometry(w, h, d, SEG, Math.min(radius, Math.min(w, h, d) / 2 - 1e-6)))
}

/** A rounded rectangle outline, centred, in the XY plane of a Shape. */
export function rectShape(w: number, d: number, r = 0): Shape {
  const s = new Shape()
  roundRect(s, w, d, r)
  return s
}
function roundRect(p: Path, w: number, d: number, r: number): void {
  const x = -w / 2, y = -d / 2
  r = Math.min(r, w / 2, d / 2)
  if (r <= 0) {
    p.moveTo(x, y); p.lineTo(x + w, y); p.lineTo(x + w, y + d); p.lineTo(x, y + d); p.closePath()
    return
  }
  p.moveTo(x + r, y)
  p.lineTo(x + w - r, y); p.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false)
  p.lineTo(x + w, y + d - r); p.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false)
  p.lineTo(x + r, y + d); p.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false)
  p.lineTo(x, y + r); p.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false)
}

/** A rectangular ring (a frame): outer w x d, wall thickness t. */
export function frameShape(w: number, d: number, t: number, rOuter = 0): Shape {
  const s = rectShape(w, d, rOuter)
  const hole = new Path()
  roundRect(hole, w - 2 * t, d - 2 * t, Math.max(0, rOuter - t))
  s.holes.push(hole)
  return s
}

/** Round holes in a shape; `centres` are [x, z] in the plate's own XZ plane. */
export function withHoles(s: Shape, centres: [number, number][], radius: number, segments = 18): Shape {
  for (const [x, z] of centres) {
    const h = new Path()
    h.absarc(x, z, radius, 0, Math.PI * 2, true)
    h.getPoints(segments) // fixes the curve division used by the triangulator
    s.holes.push(h)
  }
  return s
}

/** A shape pushed up along Y from y = 0 to y = height. Shape x is world x, shape y is world z. Bevel is taken off the edges, not added to the size. */
export function extrude(shape: Shape, height: number, bevel = Math.min(0.0008, height * 0.2), segments = 16): BufferGeometry {
  const b = Math.min(bevel, height / 2 - 1e-6)
  const g = new ExtrudeGeometry(shape, {
    depth: height - 2 * b,
    bevelEnabled: b > 0,
    bevelThickness: b,
    bevelSize: b,
    bevelOffset: -b,
    bevelSegments: b > 0 ? 2 : 0,
    curveSegments: segments,
  })
  g.translate(0, 0, b)
  g.rotateX(Math.PI / 2) // extrusion now runs to -y, shape y to +z
  g.translate(0, height, 0)
  return outward(clean(g))
}

/** Revolve a profile of [radius, y] points about the Y axis. A solid profile starts and ends on the axis (radius 0). */
export function lathe(profile: [number, number][], segments = 32): BufferGeometry {
  const pts: Vector3[] = profile.map(([r, y]) => new Vector3(r, y, 0))
  const rings = pts.length
  const pos: number[] = []
  const nrm: number[] = []
  const uv: number[] = []
  const at = (i: number, s: number): Vec3 => {
    const a = (s / segments) * Math.PI * 2
    return [pts[i]!.x * Math.cos(a), pts[i]!.y, -pts[i]!.x * Math.sin(a)]
  }
  // Smooth shading, but never across a real corner: a vertex is shared between two profile segments only if they bend gently.
  const dir = (i: number): [number, number] => {
    const a = pts[i]!, b = pts[i + 1]!
    const dr = b.x - a.x, dy = b.y - a.y
    const l = Math.hypot(dr, dy) || 1
    return [dy / l, -dr / l] // outward normal in the (r, y) plane for a profile that runs bottom to top on the outside
  }
  for (let i = 0; i < rings - 1; i++) {
    const [nr, ny] = dir(i)
    const corner = (j: number) => {
      // average with the neighbouring segment when the turn is gentle (under 40 degrees), else keep the face normal
      const nb = j === i ? i - 1 : i + 1
      if (nb < 0 || nb >= rings - 1) return [nr, ny] as [number, number]
      const [mr, my] = dir(nb)
      if (nr * mr + ny * my < Math.cos((40 * Math.PI) / 180)) return [nr, ny] as [number, number]
      const sr = nr + mr, sy = ny + my
      const l = Math.hypot(sr, sy) || 1
      return [sr / l, sy / l] as [number, number]
    }
    const n0 = corner(i), n1 = corner(i + 1)
    for (let s = 0; s < segments; s++) {
      const quad = [[i, s, n0], [i + 1, s, n1], [i + 1, s + 1, n1], [i, s + 1, n0]] as const
      const v = quad.map(([ri, si, n]) => {
        const a = (si / segments) * Math.PI * 2
        return { p: at(ri, si), n: [n[0] * Math.cos(a), n[1], -n[0] * Math.sin(a)] as Vec3, uv: [si / segments, ri / (rings - 1)] as [number, number] }
      })
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...v[k]!.p); nrm.push(...v[k]!.n); uv.push(...v[k]!.uv)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return outward(g)
}

/** A solid cylinder on the Y axis from y = 0 to y = h, with rounded edges. */
export function cylinder(r: number, h: number, bevel = Math.min(0.0006, r * 0.25, h * 0.25), segments = 32): BufferGeometry {
  return lathe(solidProfile(r, h, bevel), segments)
}

/** Profile of a cylinder with quarter-round edges, going up the outside. */
export function solidProfile(r: number, h: number, b: number): [number, number][] {
  const out: [number, number][] = [[0, 0]]
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    for (let k = 0; k <= 3; k++) {
      const a = a0 + ((a1 - a0) * k) / 3
      out.push([cx + b * Math.cos(a), cy + b * Math.sin(a)])
    }
  }
  if (b <= 0) return [[0, 0], [r, 0], [r, h], [0, h]]
  arc(r - b, b, -Math.PI / 2, 0)
  arc(r - b, h - b, 0, Math.PI / 2)
  out.push([0, h])
  return out
}

/** A hollow cylinder (a sleeve): outer radius ro, inner ri, from y = 0 to h. */
export function sleeve(ro: number, ri: number, h: number, segments = 32): BufferGeometry {
  return lathe([[ri, 0], [ro, 0], [ro, h], [ri, h], [ri, 0]], segments)
}

/**
 * A pipe along a path of corner points, with rounded bends and flat end caps. Built ring by ring so the caps share the pipe's vertices (watertight).
 * `bend` is the bend radius (default 3 x the pipe radius).
 */
export function tube(points: Vec3[], radius: number, opts: { bend?: number; radial?: number } = {}): BufferGeometry {
  const bend = opts.bend ?? radius * 3
  const radial = opts.radial ?? 20
  const path = roundedPath(points.map((p) => new Vector3(...p)), bend)
  const rings: Vector3[][] = []
  let normal = new Vector3()
  for (let i = 0; i < path.length; i++) {
    const prev = path[Math.max(0, i - 1)]!, next = path[Math.min(path.length - 1, i + 1)]!
    const t = next.clone().sub(prev).normalize()
    if (i === 0) {
      normal = Math.abs(t.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)
      normal.sub(t.clone().multiplyScalar(normal.dot(t))).normalize()
    } else normal.sub(t.clone().multiplyScalar(normal.dot(t))).normalize() // parallel transport
    const binormal = t.clone().cross(normal)
    const ring: Vector3[] = []
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2
      ring.push(path[i]!.clone().addScaledVector(normal, Math.cos(a) * radius).addScaledVector(binormal, Math.sin(a) * radius))
    }
    rings.push(ring)
  }
  const pos: number[] = []
  const tri = (a: Vector3, b: Vector3, c: Vector3) => pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z)
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial
      const a = rings[i]![k]!, b = rings[i]![k2]!, c = rings[i + 1]![k2]!, d = rings[i + 1]![k]!
      tri(a, b, c); tri(a, c, d)
    }
  }
  for (const [ring, centre, flip] of [[rings[0]!, path[0]!, true], [rings[rings.length - 1]!, path[path.length - 1]!, false]] as const) {
    for (let k = 0; k < radial; k++) {
      const a = ring[k]!, b = ring[(k + 1) % radial]!
      if (flip) tri(centre, b, a)
      else tri(centre, a, b)
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.computeVertexNormals() // non-indexed: flat faces, so smooth the sides by hand below
  smoothSides(g, radial)
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  return outward(g)
}

/** Corner points to a dense polyline with circular bends of the given radius. */
export function roundedPath(pts: Vector3[], bend: number): Vector3[] {
  const out: Vector3[] = [pts[0]!.clone()]
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1]!, b = pts[i]!, c = pts[i + 1]!
    const u = a.clone().sub(b), v = c.clone().sub(b)
    const lu = u.length(), lv = v.length()
    u.normalize(); v.normalize()
    const angle = Math.acos(Math.min(1, Math.max(-1, u.dot(v))))
    if (angle > Math.PI - 1e-3 || angle < 1e-3) { out.push(b.clone()); continue }
    const cut = Math.min(bend / Math.tan(angle / 2), lu / 2, lv / 2)
    const p0 = b.clone().addScaledVector(u, cut), p1 = b.clone().addScaledVector(v, cut)
    const steps = 8
    for (let s = 0; s <= steps; s++) {
      const t = s / steps
      // quadratic Bezier through the corner: a good circle stand-in for pipe bends
      out.push(p0.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(b, 2 * (1 - t) * t).addScaledVector(p1, t * t))
    }
  }
  out.push(pts[pts.length - 1]!.clone())
  return out
}

/** Smooth the normals around the pipe but keep the end caps flat. Triangles are laid out ring by ring: the side triangles come first. */
function smoothSides(g: BufferGeometry, radial: number): void {
  const p = g.attributes.position!
  const n = g.attributes.normal!
  const sideTris = (p.count / 3) - 2 * radial
  const sum = new Map<string, Vector3>()
  const key = (i: number) => `${p.getX(i).toFixed(6)},${p.getY(i).toFixed(6)},${p.getZ(i).toFixed(6)}`
  for (let i = 0; i < sideTris * 3; i++) {
    const k = key(i)
    const v = sum.get(k) ?? new Vector3()
    v.add(new Vector3(n.getX(i), n.getY(i), n.getZ(i)))
    sum.set(k, v)
  }
  for (let i = 0; i < sideTris * 3; i++) {
    const v = sum.get(key(i))!.clone().normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
}

/** Points on a circle, for bolts, ports and vents: [x, z, angle]. */
export function boltCircle(count: number, radius: number, start = 0): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const a = start + (i / count) * Math.PI * 2
    return [Math.cos(a) * radius, Math.sin(a) * radius, a]
  })
}

/** Evenly spaced points along the outline of a rectangle (w x d, centred), at most `pitch` apart, corners included. [x, z]. */
export function boltRect(w: number, d: number, pitch: number): [number, number][] {
  const out: [number, number][] = []
  const side = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / pitch))
    for (let i = 0; i < n; i++) out.push([x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n])
  }
  side(-w / 2, -d / 2, w / 2, -d / 2)
  side(w / 2, -d / 2, w / 2, d / 2)
  side(w / 2, d / 2, -w / 2, d / 2)
  side(-w / 2, d / 2, -w / 2, -d / 2)
  return out
}

/** A hex-head bolt with a washer, head up, standing on y = 0. */
export function bolt(headWidth = 0.01, headHeight = 0.0045, washer = 0.0016): BufferGeometry {
  const r = headWidth / Math.sqrt(3) // corner radius of the hexagon
  const hex = new Shape()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    if (i === 0) hex.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else hex.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  hex.closePath()
  const head = extrude(hex, headHeight, headHeight * 0.14).translate(0, washer, 0)
  return merge(cylinder(headWidth * 0.82, washer, washer * 0.3, 24), head)
}

/** Put one geometry at many places: matrices from [x, y, z, rotationY] rows. */
export function instances(geometry: BufferGeometry, material: Material, placements: [number, number, number, number?][]): InstancedMesh {
  const m = new InstancedMesh(geometry, material, placements.length)
  const q = new Quaternion()
  const up = new Vector3(0, 1, 0)
  placements.forEach(([x, y, z, ry = 0], i) => {
    m.setMatrixAt(i, new Matrix4().compose(new Vector3(x, y, z), q.setFromAxisAngle(up, ry), new Vector3(1, 1, 1)))
  })
  m.instanceMatrix.needsUpdate = true
  return m
}

/** A node with a name and (optionally) a position. */
export function node(name: string, ...children: Object3D[]): Object3D {
  const o = new Object3D()
  o.name = name
  for (const c of children) o.add(c)
  return o
}
export type { Vector2 }
