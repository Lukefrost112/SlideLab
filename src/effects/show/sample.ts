// The maths behind showpiece particles, with no DOM and no WebGL, so that it can be unit tested.
// Every function is a pure function of its inputs and a seed: the same call gives the same dots.

import { random } from '../../core/random.ts'

/** A set of dots a shape is made of. Positions are in layout pixels of the surface (z towards the viewer), centred on the surface. */
export interface Cloud {
  /** x y z per dot. */
  pos: Float32Array
  /** Unit surface normal per dot (x y z), for light. Flat shapes face the viewer. */
  nrm: Float32Array
  /** r g b size per dot, 0..255. `size` scales the dot (128 is normal). */
  col: Uint8Array
  /** How the whole cloud turns about the vertical axis, by time. */
  spin: Spin
  /** A light that runs along the dots (a model's parts), by time. */
  pulse?: PulseData
}

/** A band of light that sweeps along an axis (or outwards from the middle) of a model. Times come from the lab clock. */
export interface PulseData {
  /** Unit axis in model space; ignored when `radial`. */
  axis: [number, number, number]
  radial: boolean
  /** Range of the position along the axis (or of the distance from `centre`) that the sweep covers. */
  lo: number
  hi: number
  centre: [number, number, number]
  /** Sweeps per second. */
  speed: number
  /** Width of the bright front as a share of the range. */
  width: number
  strength: number
  rgb: [number, number, number]
}

/** Where the front of a pulse is, as a share of the range, at a time: it enters before the model and leaves after it. */
export function pulseFront(speed: number, time: number): number {
  const f = time * speed
  return -0.35 + 1.7 * (f - Math.floor(f))
}

/** How bright a pulse makes a dot at a share `u` of the range when the front is at `c`: a long tail behind it, a short edge in front. */
export function pulseLevel(u: number, c: number, width: number): number {
  const d = u - c
  const k = d / (width * (d < 0 ? 3.2 : 0.55))
  return Math.exp(-k * k)
}

export interface Spin {
  /** Start angle in radians. */
  yaw: number
  /** Gentle sway: amplitude (rad) and angular speed (rad/s). */
  sway: number
  swayRate: number
  /** Continuous turn in rad/s, added to the sway. */
  turn: number
}

export const NO_SPIN: Spin = { yaw: 0, sway: 0, swayRate: 0, turn: 0 }

/** Angle of a cloud at `t` seconds on the lab clock. */
export function yawAt(s: Spin, t: number): number {
  return s.yaw + s.sway * Math.sin(t * s.swayRate) + s.turn * t
}

export const GOLDEN = 0.6180339887498949
const R2A = 0.7548776662466927
const R2B = 0.5698402909980532

/** The i-th point of a 2D low-discrepancy sequence, shifted by a seed: any run of consecutive points is spread evenly. */
export function r2(i: number, s1: number, s2: number): [number, number] {
  return [(s1 + i * R2A) % 1, (s2 + i * R2B) % 1]
}

export interface Triangles {
  /** Three vertices per triangle, x y z each (already in world space). */
  pos: Float32Array
  /** r g b per triangle, 0..1. */
  colors?: Float32Array
}

export interface SampledModel {
  /** x y z per point. */
  points: Float32Array
  /** Unit normals, x y z per point. */
  normals: Float32Array
  /** r g b per point, 0..1: the colour of the surface each point came from. */
  colors: Float32Array
}

/**
 * `count` points spread evenly over the surface of a triangle soup, in proportion to area, and the same for the same seed.
 * Low-discrepancy sequences choose the triangle and the place inside it, so no clumps and no holes, and the first N points
 * of a longer run are themselves an even sample (fewer dots on a weak machine still look like the object).
 */
export function sampleTriangles(t: Triangles, count: number, seed = 1): SampledModel {
  const nt = Math.floor(t.pos.length / 9)
  if (nt === 0) throw new Error('sampleTriangles: there are no triangles to sample')
  const cum = new Float64Array(nt)
  const nx = new Float32Array(nt * 3)
  let total = 0
  const p = t.pos
  for (let i = 0; i < nt; i++) {
    const o = i * 9
    const ax = p[o + 3]! - p[o]!, ay = p[o + 4]! - p[o + 1]!, az = p[o + 5]! - p[o + 2]!
    const bx = p[o + 6]! - p[o]!, by = p[o + 7]! - p[o + 1]!, bz = p[o + 8]! - p[o + 2]!
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx
    const len = Math.hypot(cx, cy, cz)
    total += len / 2
    cum[i] = total
    if (len > 0) { nx[i * 3] = cx / len; nx[i * 3 + 1] = cy / len; nx[i * 3 + 2] = cz / len }
    else nx[i * 3 + 2] = 1
  }
  if (!(total > 0)) throw new Error('sampleTriangles: every triangle has no area')
  const rng = random(`sample:${seed}`)
  const s0 = rng(), s1 = rng(), s2 = rng()
  const points = new Float32Array(count * 3)
  const normals = new Float32Array(count * 3)
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const pick = ((s0 + (i + 1) * GOLDEN) % 1) * total
    let lo = 0, hi = nt - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cum[mid]! < pick) lo = mid + 1
      else hi = mid
    }
    let [u, v] = r2(i, s1, s2)
    if (u + v > 1) { u = 1 - u; v = 1 - v }
    const o = lo * 9
    for (let k = 0; k < 3; k++) {
      points[i * 3 + k] = p[o + k]! + u * (p[o + 3 + k]! - p[o + k]!) + v * (p[o + 6 + k]! - p[o + k]!)
      normals[i * 3 + k] = nx[lo * 3 + k]!
      colors[i * 3 + k] = t.colors ? t.colors[lo * 3 + k]! : 1
    }
  }
  return { points, normals, colors }
}

/** The minimum of what sampleObject3D reads of a three.js object, so that this file needs no import of three. */
interface Obj3 {
  updateMatrixWorld?(force?: boolean): void
  traverse(fn: (o: Obj3) => void): void
  isMesh?: boolean
  visible?: boolean
  matrixWorld?: { elements: ArrayLike<number> }
  geometry?: {
    attributes: { position?: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } }
    index?: { count: number; getX(i: number): number } | null
  }
  material?: { color?: { r: number; g: number; b: number } } | { color?: { r: number; g: number; b: number } }[]
}

/**
 * Evenly spaced points on the surface of any three.js object (meshes of any depth in the tree, with their transforms),
 * with normals and the colour of each mesh's material. Same seed, same points.
 *
 *     const model = sampleObject3D(group, 60000)
 *     <Particles shapes={{ cell: { ...model, height: 620 } }} />
 */
export function sampleObject3D(root: object, count: number, opts: { seed?: number } = {}): SampledModel {
  const obj = root as Obj3
  if (typeof obj.traverse !== 'function') throw new Error('sampleObject3D: pass a three.js Object3D (a Group, a Mesh, ...)')
  obj.updateMatrixWorld?.(true)
  const pos: number[] = []
  const col: number[] = []
  obj.traverse((o) => {
    if (!o.isMesh || o.visible === false || !o.geometry?.attributes.position) return
    const g = o.geometry
    const a = g.attributes.position!
    const m = o.matrixWorld?.elements ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    const at = (i: number): [number, number, number] => {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i)
      return [m[0]! * x + m[4]! * y + m[8]! * z + m[12]!, m[1]! * x + m[5]! * y + m[9]! * z + m[13]!, m[2]! * x + m[6]! * y + m[10]! * z + m[14]!]
    }
    const mat = Array.isArray(o.material) ? o.material[0] : o.material
    const c = mat?.color ?? { r: 1, g: 1, b: 1 }
    const n = g.index ? g.index.count : a.count
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) pos.push(...at(g.index ? g.index.getX(i + k) : i + k))
      col.push(c.r, c.g, c.b)
    }
  })
  return sampleTriangles({ pos: new Float32Array(pos), colors: new Float32Array(col) }, count, opts.seed ?? 1)
}

/**
 * Move, tilt and scale points so that the box around them is centred on the origin and fits `height` x `width`.
 * y is up in models and down on screen: flipped here. `pitch` tips the top towards the viewer (radians).
 */
export function fitModel(m: { points: Float32Array; normals?: Float32Array }, height: number, width = Infinity, pitch = 0): { points: Float32Array; normals: Float32Array; scale: number } {
  const p = m.points
  const c = Math.cos(pitch), s = Math.sin(pitch)
  const tilt = (x: number, y: number, z: number): [number, number, number] => [x, y * c - z * s, y * s + z * c]
  const q = new Float32Array(p.length)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < p.length; i += 3) {
    const [x, y, z] = tilt(p[i]!, p[i + 1]!, p[i + 2]!)
    q[i] = x; q[i + 1] = y; q[i + 2] = z
    x0 = Math.min(x0, x); x1 = Math.max(x1, x)
    y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    z0 = Math.min(z0, z); z1 = Math.max(z1, z)
  }
  const h = y1 - y0
  if (!(h > 0)) throw new Error('<Particles> model: the points have no height (all on one level)')
  const k = Math.min(height / h, width / Math.max(x1 - x0, z1 - z0, 1e-9))
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2
  const out = new Float32Array(p.length)
  const nrm = new Float32Array(p.length)
  for (let i = 0; i < p.length; i += 3) {
    out[i] = (q[i]! - cx) * k
    out[i + 1] = -(q[i + 1]! - cy) * k
    out[i + 2] = (q[i + 2]! - cz) * k
    if (m.normals) {
      const [nx, ny, nz] = tilt(m.normals[i]!, m.normals[i + 1]!, m.normals[i + 2]!)
      nrm[i] = nx; nrm[i + 1] = -ny; nrm[i + 2] = nz
    } else nrm[i + 2] = 1
  }
  return { points: out, normals: nrm, scale: k }
}

/** Indices (x, y pairs) of the pixels that carry ink, alpha above 128. */
export function inkPixels(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number): Int32Array {
  let n = 0
  for (let i = 3; i < w * h * 4; i += 4) if (rgba[i]! > 128) n++
  const out = new Int32Array(n * 2)
  let k = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (rgba[(y * w + x) * 4 + 3]! > 128) { out[k++] = x; out[k++] = y }
  return out
}

/** `n` random positions inside the ink, each in pixel units and jittered inside its pixel. A prefix is as good a sample as the whole. */
export function sampleInk(ink: Int32Array, n: number, rng: () => number): Float32Array {
  const m = ink.length / 2
  if (m === 0) throw new Error('the shape drew nothing (is the text empty, or the path outside its viewBox?)')
  const out = new Float32Array(n * 2)
  for (let i = 0; i < n; i++) {
    const k = Math.floor(rng() * m)
    out[i * 2] = ink[k * 2]! + rng()
    out[i * 2 + 1] = ink[k * 2 + 1]! + rng()
  }
  return out
}

/** A picture's pixels as a probability: bright and opaque pixels get more dots. Returns positions (pixel units), the colours they sit on and their brightness. */
export function samplePicture(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, n: number, rng: () => number, opts: { floor?: number; gamma?: number; invert?: boolean } = {}): { xy: Float32Array; rgb: Uint8Array; lum: Float32Array } {
  const floor = opts.floor ?? 0.04
  const gamma = opts.gamma ?? 1.4
  const cum = new Float64Array(w * h)
  let total = 0
  for (let i = 0; i < w * h; i++) {
    const r = rgba[i * 4]! / 255, g = rgba[i * 4 + 1]! / 255, b = rgba[i * 4 + 2]! / 255, a = rgba[i * 4 + 3]! / 255
    let l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    if (opts.invert) l = 1 - l
    total += a * (floor + Math.pow(l, gamma))
    cum[i] = total
  }
  if (!(total > 0)) throw new Error('<Particles> picture: it is empty or fully transparent')
  const xy = new Float32Array(n * 2)
  const rgb = new Uint8Array(n * 3)
  const lum = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const pick = rng() * total
    let lo = 0, hi = w * h - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (cum[mid]! < pick) lo = mid + 1
      else hi = mid
    }
    xy[i * 2] = (lo % w) + rng()
    xy[i * 2 + 1] = Math.floor(lo / w) + rng()
    for (let k = 0; k < 3; k++) rgb[i * 3 + k] = rgba[lo * 4 + k]!
    lum[i] = (0.2126 * rgba[lo * 4]! + 0.7152 * rgba[lo * 4 + 1]! + 0.0722 * rgba[lo * 4 + 2]!) / 255
  }
  return { xy, rgb, lum }
}

// ---- where a dot is while it flies: the same formula as the vertex shader, so an interrupted flight continues without a jump ----

export const FLIGHT_SPREAD = 0.7
/** Radians the whole flight turns about the centre at its widest, so that dots spiral instead of crawling in straight lines. */
export const SWIRL = 1.1

/** Leaves promptly and lands softly: half smoothstep, half ease-out cubic. */
export function smootherstep(t: number): number {
  return 0.5 * (t * t * (3 - 2 * t)) + 0.5 * (1 - (1 - t) ** 3)
}

/** Progress of one dot: `order` (0..1) says how late it starts. Every dot has arrived at mix = 1 and none has left at mix = 0. */
export function dotProgress(mix: number, order: number): number {
  return smootherstep(Math.min(1, Math.max(0, mix * (1 + FLIGHT_SPREAD) - order * FLIGHT_SPREAD)))
}

/** Start order of a dot: mostly where it is going (left to right, or right to left going back), a little at random. */
export function dotOrder(targetX: number, layoutW: number, rand: number, dir: 1 | -1): number {
  const o = 0.7 * Math.min(1, Math.max(0, targetX / layoutW)) + 0.3 * rand
  return dir > 0 ? o : 1 - o
}

export function rotateYaw(x: number, z: number, a: number): [number, number] {
  const c = Math.cos(a), s = Math.sin(a)
  return [x * c + z * s, -x * s + z * c]
}

/**
 * Where every dot of a flight from `a` to `b` is at `mix` (without ambient drift, pointer or perspective), as a new cloud that rests there.
 * `time` is the seconds on the lab clock the two spins are read at.
 */
export function bakeFlight(a: Cloud, b: Cloud, mix: number, rand: Float32Array, o: { w: number; h: number; time: number; dir: 1 | -1; spread: number }): Cloud {
  const n = a.pos.length / 3
  const pos = new Float32Array(n * 3)
  const nrm = new Float32Array(n * 3)
  const col = new Uint8Array(n * 4)
  const ya = yawAt(a.spin, o.time)
  const yb = yawAt(b.spin, o.time)
  for (let i = 0; i < n; i++) {
    const r0 = rand[i * 4]!, r1 = rand[i * 4 + 1]!, r2_ = rand[i * 4 + 2]!
    const [ax, az] = rotateYaw(a.pos[i * 3]!, a.pos[i * 3 + 2]!, ya)
    const [bx, bz] = rotateYaw(b.pos[i * 3]!, b.pos[i * 3 + 2]!, yb)
    const ay = a.pos[i * 3 + 1]!, by = b.pos[i * 3 + 1]!
    const e = dotProgress(mix, dotOrder(b.pos[i * 3]! + o.w / 2, o.w, r0, o.dir))
    const dx = bx - ax, dy = by - ay
    const len = Math.hypot(dx, dy)
    const bow = Math.sin(Math.PI * e) * (r1 - 0.5) * Math.min(len, 700) * 0.6 * o.spread
    const qx = ax + dx * e + (-dy / (len + 1e-4)) * bow
    const qy = ay + dy * e + (dx / (len + 1e-4)) * bow
    const ang = SWIRL * Math.sin(Math.PI * e) * (0.6 + 0.4 * r1) * o.spread * o.dir
    const cs = Math.cos(ang), sn = Math.sin(ang)
    pos[i * 3] = qx * cs - qy * sn
    pos[i * 3 + 1] = qx * sn + qy * cs
    pos[i * 3 + 2] = az + (bz - az) * e + (r2_ - 0.3) * 300 * Math.sin(Math.PI * e)
    // Normals turn with their cloud, then blend.
    const [nax, naz] = rotateYaw(a.nrm[i * 3]!, a.nrm[i * 3 + 2]!, ya)
    const [nbx, nbz] = rotateYaw(b.nrm[i * 3]!, b.nrm[i * 3 + 2]!, yb)
    const nx = nax + (nbx - nax) * e, ny = a.nrm[i * 3 + 1]! + (b.nrm[i * 3 + 1]! - a.nrm[i * 3 + 1]!) * e, nz = naz + (nbz - naz) * e
    const nl = Math.hypot(nx, ny, nz) || 1
    nrm[i * 3] = nx / nl; nrm[i * 3 + 1] = ny / nl; nrm[i * 3 + 2] = nz / nl
    for (let k = 0; k < 4; k++) col[i * 4 + k] = Math.round(a.col[i * 4 + k]! + (b.col[i * 4 + k]! - a.col[i * 4 + k]!) * e)
  }
  return { pos, nrm, col, spin: NO_SPIN }
}

// ---- simple formula shapes ----

export function formulaPoints(kind: 'scatter' | 'grid' | 'ring' | 'wave' | 'sphere', n: number, w: number, h: number, rng: () => number): Float32Array {
  const out = new Float32Array(n * 3)
  const cols = Math.ceil(Math.sqrt((n * w) / h))
  const rows = Math.ceil(n / cols)
  for (let i = 0; i < n; i++) {
    const u = rng(), v = rng(), q = rng()
    let x = 0, y = 0, z = 0
    if (kind === 'scatter') {
      // a soft cloud of dust: dense in the middle, thinning out, deep in z
      const a = u * Math.PI * 2, r = Math.sqrt(-2 * Math.log(1 - v * 0.9999)) * 0.33
      x = Math.cos(a) * r * w * 0.5 * 0.9; y = Math.sin(a) * r * h * 0.5 * 0.9; z = (q - 0.5) * 900
    }
    else if (kind === 'grid') { x = (((i % cols) + 0.5) / cols - 0.5) * w; y = ((Math.floor(i / cols) + 0.5) / rows - 0.5) * h }
    else if (kind === 'ring') {
      const a = u * Math.PI * 2
      const r = Math.min(w, h) * (0.36 + (v - 0.5) * 0.03)
      x = Math.cos(a) * r; y = Math.sin(a) * r; z = (q - 0.5) * 40
    } else if (kind === 'wave') {
      x = (u - 0.5) * w
      y = Math.sin(u * Math.PI * 4) * h * 0.18 + (v - 0.5) * h * 0.22 * Math.sin(u * Math.PI)
      z = Math.cos(u * Math.PI * 4) * 120 + (q - 0.5) * 60
    } else {
      // sphere shell, uniform on the surface
      const a = u * Math.PI * 2, c = 2 * v - 1, s = Math.sqrt(1 - c * c)
      const r = Math.min(w, h) * 0.34
      x = Math.cos(a) * s * r; y = c * r; z = Math.sin(a) * s * r
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z
  }
  return out
}

/** Pointer push on a dot: the same formula as the shader. Returns the shift in x, y and z for a dot at (x, y). */
export function pushAt(x: number, y: number, samples: ArrayLike<number>, count: number, radius = 190, reach = 110): [number, number, number] {
  let sx = 0, sy = 0, sz = 0
  for (let i = 0; i < count; i++) {
    const px = samples[i * 4]!, py = samples[i * 4 + 1]!, age = samples[i * 4 + 2]!, power = samples[i * 4 + 3]!
    const dx = x - px, dy = y - py
    const d = Math.hypot(dx, dy)
    if (d >= radius) continue
    const f = (1 - d / radius) ** 2
    const amp = power * Math.exp(-age * 2.4) * (1 - Math.exp(-age * 30))
    sx += (dx / (d + 1e-3)) * f * amp * reach
    sy += (dy / (d + 1e-3)) * f * amp * reach
    sz += f * amp * reach * 1.6
  }
  return [sx, sy, sz]
}
