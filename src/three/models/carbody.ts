// The shape of a generic modern electric car, as signed distance functions (negative inside). Front is +x, up is +y, the ground is y = 0, the middle of the car is z = 0.
// The body is a section (a rounded rectangle) swept along the length, with the side profile and the width changing along it, the wheel arches cut in, and a greenhouse on top.
// Sizes are those of a mid-size sedan or liftback: length 4.6 m, wheelbase 2.9 m, width 1.85 m, height 1.45 m, wheels 0.68 m across.

export const CAR = {
  length: 4.6,
  wheelbase: 2.9,
  width: 1.85,
  height: 1.45,
  wheelDiameter: 0.68,
  tyreWidth: 0.225,
  track: 1.58, // distance between the middles of the two tyres on an axle
} as const
export const AXLE_X = CAR.wheelbase / 2
export const WHEEL_R = CAR.wheelDiameter / 2
const HALF = CAR.length / 2

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const smooth = (t: number) => { const s = clamp(t, 0, 1); return s * s * (3 - 2 * s) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** A smooth function through points [x, y] (cubic Hermite with Catmull-Rom slopes, flat beyond the ends). */
export function curve(pts: [number, number][]): (x: number) => number {
  const n = pts.length
  const slope = (i: number) => {
    const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(n - 1, i + 1)]!
    return b[0] === a[0] ? 0 : (b[1] - a[1]) / (b[0] - a[0])
  }
  return (x: number) => {
    if (x <= pts[0]![0]) return pts[0]![1]
    if (x >= pts[n - 1]![0]) return pts[n - 1]![1]
    let i = 0
    while (pts[i + 1]![0] < x) i++
    const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!
    const h = x1 - x0, t = (x - x0) / h
    const t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * h * slope(i + 1)
  }
}

/** Height of the top of the body (hood, beltline, boot lid) and of its bottom, along the car. */
export const bodyTop = curve([[-2.3, 0.78], [-2.15, 0.89], [-1.85, 0.945], [-1.2, 0.955], [-0.2, 0.95], [0.7, 0.93], [1.3, 0.875], [1.9, 0.795], [2.3, 0.72]])
export const bodyBottom = curve([[-2.3, 0.36], [-2.05, 0.27], [-1.7, 0.21], [1.7, 0.21], [2.05, 0.26], [2.3, 0.31]])
/** Height of the roofline over the greenhouse: windscreen, roof, rear window. */
export const roofLine = curve([[-2.2, 0.86], [-2.1, 0.9], [-1.9, 1.12], [-1.5, 1.33], [-1.0, 1.43], [-0.45, 1.45], [0.0, 1.4], [0.45, 1.2], [0.8, 0.96], [0.98, 0.86]])
export const GLASS_BASE = 0.86

function endRound(x: number, length: number, power: number): number {
  const t = clamp((Math.abs(x) - (HALF - length)) / length, 0, 1)
  return Math.pow(Math.max(0, 1 - Math.pow(t, power)), 1 / power)
}

/** Distance to a rounded rectangle in the (z, y) plane: half sizes (w, hh) about the height yc, corner radius rt on top and rb at the bottom. */
function roundSection(z: number, y: number, w: number, hh: number, yc: number, rt: number, rb: number): number {
  const dy = y - yc
  const r = Math.min(dy > 0 ? rt : rb, w, hh)
  const qx = Math.abs(z) - (w - r), qy = Math.abs(dy) - (hh - r)
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r
}

const smax = (a: number, b: number, k: number) => { const h = clamp(0.5 - (0.5 * (b - a)) / k, 0, 1); return mix(b, a, h) + k * h * (1 - h) }

/** The lower body: sills, doors, shoulders, bonnet and boot lid, before the wheel arches are cut. */
export function lowerBody(x0: number, y: number, z: number): number {
  // the front face leans back with height, the tail too
  const x = x0 + (x0 > 0 ? 0.16 * smooth((x0 - 1.5) / 0.5) : -0.1 * smooth((-x0 - 1.5) / 0.5)) * (y - 0.5)
  const yt = bodyTop(x), yb = bodyBottom(x)
  const he = 1, we = endRound(x, 0.4, 3)
  const hh = Math.max(1e-3, ((yt - yb) / 2) * he), w = Math.max(1e-3, (CAR.width / 2) * we)
  const dy = (y - (yt + yb) / 2) / hh
  const wy = w * (1 - 0.05 * Math.min(1, dy * dy))
  const d = roundSection(z, y, wy, hh, (yt + yb) / 2, 0.11, 0.06)
  return smax(d, Math.abs(x0) - HALF + 0.03, 0.12)
}

export const archCentres: [number, number][] = [[AXLE_X, WHEEL_R], [-AXLE_X, WHEEL_R]]
export const ARCH_R = WHEEL_R + 0.04
export const ARCH_INNER = 0.6 // the arch is open from here outward; the floor between the wheels stays

function archCutter(x: number, y: number, z: number): number {
  let d = 1
  for (const [cx, cy] of archCentres) d = Math.min(d, Math.max(Math.hypot(x - cx, y - cy) - ARCH_R, ARCH_INNER - Math.abs(z)))
  return d
}

/** The painted body: the lower body with the wheel arches cut out. */
export function body(x: number, y: number, z: number): number {
  return smax(lowerBody(x, y, z), -archCutter(x, y, z), 0.1)
}

/** The glass house: windscreen, side windows and rear window as one solid that sits on the body, narrower than it. */
export function greenhouse(x: number, y: number, z: number): number {
  const yt = roofLine(x), yb = GLASS_BASE
  const hh = Math.max(1e-3, (yt - yb) / 2)
  const plan = mix(0.7, 1, smooth((x + 2.0) / 0.9)) * mix(0.62, 1, smooth((0.98 - x) / 0.95))
  const w = 0.77 * plan
  const d = roundSection(z, y, w, hh, (yt + yb) / 2, 0.34, 0.02)
  return Math.max(d, x - 0.98, -2.2 - x)
}

/** The painted roof: the top of the greenhouse between the windscreen and the rear window. */
export function roof(x: number, y: number, z: number): number {
  const edge = Math.max(x - 0.2, -1.62 - x, 1.285 - y)
  return Math.max(greenhouse(x, y, z) - 0.004, edge)
}

/** Dark trim: the sills and bumper skirts below y = 0.29, and the moulding round the wheel arches. */
export function trim(x: number, y: number, z: number): number {
  return Math.max(body(x, y, z) - 0.003, y - 0.29)
}

/** The point where a ray along -x or +x from far away at height y and sideways position z first hits the body. */
export function frontSurface(y: number, z: number, sign: 1 | -1, f: (x: number, y: number, z: number) => number = body): number | null {
  let x = sign * 3
  const step = 0.01 * -sign
  for (let i = 0; i < 700; i++) {
    const nx = x + step
    if (f(nx, y, z) < 0) {
      let a = x, b = nx
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (f(m, y, z) < 0) b = m; else a = m }
      return (a + b) / 2
    }
    x = nx
  }
  return null
}

/** The first point where a ray from `o` along `d` (unit) meets the inside of `f`, marching in steps of 1 cm and refining by bisection; null if it never does. */
export function rayHit(f: (x: number, y: number, z: number) => number, o: [number, number, number], d: [number, number, number], far = 4): [number, number, number] | null {
  let t = 0
  for (; t < far; t += 0.01) {
    if (f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t) < 0) {
      let a = Math.max(0, t - 0.01), b = t
      for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (f(o[0] + d[0] * m, o[1] + d[1] * m, o[2] + d[2] * m) < 0) b = m; else a = m }
      const h = (a + b) / 2
      return [o[0] + d[0] * h, o[1] + d[1] * h, o[2] + d[2] * h]
    }
  }
  return null
}
/** The side of the body at (x, y): z > 0 for sign 1, z < 0 for sign -1. */
export function sideSurface(x: number, y: number, sign: 1 | -1, f: (x: number, y: number, z: number) => number = body): number | null {
  const h = rayHit(f, [x, y, sign * 1.3], [0, 0, -sign])
  return h ? h[2] : null
}
