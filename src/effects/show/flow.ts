// Closed-form flows for FlowField. Coordinates are in "flow units": the box is 2 units high (y from -1 to 1) and 2 * aspect wide,
// x to the right, y up. Every field is steady and incompressible (it comes from a stream function), so streamlines are real streamlines.
// Pure functions, so they can be tested without a browser.

export type FlowName = 'cylinder' | 'channel' | 'jet' | 'plume' | 'vortices'
export type FlowFn = (x: number, y: number) => [number, number]

const CYL_R = 0.3
const CHANNEL_H = 0.62

/** Half height of the channel at x: it narrows towards the middle. */
export function channelHalf(x: number): number {
  return CHANNEL_H * (1 - 0.42 * Math.exp(-(x * x) / 0.35))
}

// stream function of the channel: flux Q, parabolic profile, so the speed goes up where the channel narrows
const channelPsi = (x: number, y: number) => {
  const h = channelHalf(x)
  const e = Math.max(-1, Math.min(1, y / h))
  return 0.5 * 1.1 * (3 * e - e * e * e) * CHANNEL_H * 0.5
}

const jetPsi = (x: number, y: number) => {
  const xs = x + 2.1
  if (xs <= 0.05) return 0
  const e = y / (0.34 * Math.pow(xs, 0.66))
  return 0.9 * Math.pow(xs, 0.34) * Math.tanh(e)
}

const plumePsi = (x: number, y: number) => {
  // the plume rises (y up) from the bottom; psi is the jet's with the axes turned
  const ys = y + 1.7
  if (ys <= 0.05) return 0
  const e = x / (0.3 * Math.pow(ys, 0.8) + 0.04)
  return -1.0 * Math.pow(ys, 0.2) * Math.tanh(e)
}

/** Velocity from a stream function by central differences: u = dpsi/dy, v = -dpsi/dx. */
function fromPsi(psi: (x: number, y: number) => number): FlowFn {
  const e = 1e-3
  return (x, y) => [(psi(x, y + e) - psi(x, y - e)) / (2 * e), -(psi(x + e, y) - psi(x - e, y)) / (2 * e)]
}

const vortex = (x: number, y: number, cx: number, cy: number, g: number): [number, number] => {
  const dx = x - cx, dy = y - cy
  const r2 = dx * dx + dy * dy + 1e-6
  const core = 1 - Math.exp(-r2 / 0.045)
  const k = (g * core) / (2 * Math.PI * r2)
  return [-dy * k, dx * k]
}

export function flowFn(name: FlowName): FlowFn {
  switch (name) {
    case 'cylinder':
      // potential flow past a circle of radius R with a small circulation, so the picture is not mirror perfect
      return (x, y) => {
        const r2 = x * x + y * y
        if (r2 < CYL_R * CYL_R) return [0, 0]
        const a2 = CYL_R * CYL_R
        const r4 = r2 * r2
        const g = vortex(x, y, 0, 0, 0.35)
        return [0.9 * (1 - (a2 * (x * x - y * y)) / r4) + g[0], 0.9 * ((-2 * a2 * x * y) / r4) + g[1]]
      }
    case 'channel':
      return fromPsi(channelPsi)
    case 'jet':
      return fromPsi(jetPsi)
    case 'plume':
      return fromPsi(plumePsi)
    case 'vortices':
      return (x, y) => {
        const a = vortex(x, y, -0.45, 0.05, 1.5)
        const b = vortex(x, y, 0.45, 0.05, -1.5)
        return [a[0] + b[0] + 0.06, a[1] + b[1]]
      }
  }
}

/** Is the point inside something solid (so a streamline must stop)? */
export function blocked(name: FlowName, x: number, y: number): boolean {
  if (name === 'cylinder') return x * x + y * y < CYL_R * CYL_R * 1.02
  if (name === 'channel') return Math.abs(y) > channelHalf(x) * 0.995
  return false
}

export interface Streamline {
  /** x, y, speed per point, flat. */
  pts: Float32Array
  /** Time from the start of the line to each point, in flow time units. */
  time: Float32Array
  n: number
  total: number
}

/**
 * Follow the flow from (x0, y0) forwards and backwards until it leaves the box, hits something solid, or is long enough.
 * Steps are in time (second order Runge-Kutta), the line records the time it takes.
 */
export function trace(name: FlowName, f: FlowFn, x0: number, y0: number, w: number, maxTime = 7): Streamline | null {
  const out: number[] = []
  const times: number[] = []
  const step = (sx: number, sy: number, dir: number, limit: number): void => {
    let x = sx, y = sy, t = 0
    const buf: number[] = []
    const tb: number[] = []
    for (let i = 0; i < 700 && t < limit; i++) {
      const [u, v] = f(x, y)
      const sp = Math.hypot(u, v)
      if (sp < 0.03) break
      const dt = Math.min(0.06, 0.018 / sp) * dir
      const [u2, v2] = f(x + (u * dt) / 2, y + (v * dt) / 2)
      x += u2 * dt
      y += v2 * dt
      t += Math.abs(dt)
      if (Math.abs(x) > w + 0.1 || Math.abs(y) > 1.1 || blocked(name, x, y)) break
      buf.push(x, y, Math.hypot(u2, v2))
      tb.push(dir > 0 ? t : -t)
    }
    if (dir < 0) {
      for (let i = buf.length / 3 - 1; i >= 0; i--) {
        out.push(buf[i * 3]!, buf[i * 3 + 1]!, buf[i * 3 + 2]!)
        times.push(tb[i]!)
      }
    } else {
      for (let i = 0; i < buf.length / 3; i++) {
        out.push(buf[i * 3]!, buf[i * 3 + 1]!, buf[i * 3 + 2]!)
        times.push(tb[i]!)
      }
    }
  }
  step(x0, y0, -1, maxTime / 2)
  const s = f(x0, y0)
  out.push(x0, y0, Math.hypot(s[0], s[1]))
  times.push(0)
  step(x0, y0, 1, maxTime / 2)
  const n = out.length / 3
  if (n < 6) return null
  const t0 = times[0]!
  const tt = new Float32Array(n)
  for (let i = 0; i < n; i++) tt[i] = times[i]! - t0
  return { pts: new Float32Array(out), time: tt, n, total: tt[n - 1]! }
}

/** Index of the last point at or before time `t` on a line (binary search); the line is not empty. */
export function indexAt(line: Streamline, t: number): number {
  let lo = 0, hi = line.n - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (line.time[mid]! <= t) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Brightness of a particle over its trip along a line: it fades in and out so that the jump back to the start is never seen. */
export function lifeEnvelope(u: number): number {
  const k = Math.min(1, Math.max(0, u))
  return Math.sin(Math.PI * k) ** 0.8
}
