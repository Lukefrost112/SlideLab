// The maths of the kinetic type pieces, kept apart so that it can be tested without a browser.

const fract = (x: number) => x - Math.floor(x)
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Vertical offset (in em) of letter `i` of a wave at time `t`: a travelling sine, `amount` 0..1 scales it. */
export function waveOffset(i: number, t: number, amplitude: number, speed: number, amount: number, phase = 0.5): number {
  return Math.sin((t * speed + i * phase) * Math.PI * 2 / 3) * amplitude * amount
}

/**
 * How far each digit's reel is scrolled (0..10, in digits) for the value `v`, units first: the units reel turns smoothly, every other reel
 * waits on its digit and only turns as the reel below it rolls over (like an odometer), so each reel shows whole digits when `v` is whole.
 */
export function reelOffsets(v: number, digits: number): number[] {
  const out: number[] = []
  for (let k = 0; k < digits; k++) {
    const p = v / 10 ** k
    if (k === 0) out.push(((v % 10) + 10) % 10)
    else {
      const lower = (((v / 10 ** (k - 1)) % 10) + 10) % 10 // where the reel below is, 0..10
      const carry = smooth(0.9, 1, lower / 10)
      out.push((((Math.floor(p) % 10) + 10) % 10) + carry)
    }
  }
  return out
}

/** Scroll position (px) of a ticker band `t` seconds in: one full lap is `lap` px, speed in laps per second. */
export function tickerOffset(t: number, speed: number, lap: number): number {
  return fract(t * speed) * lap
}

/** Font size that makes a line of natural width `natural` (at size `size`) exactly `width` wide. */
export function fitSize(size: number, natural: number, width: number): number {
  return natural > 0 ? (size * width) / natural : size
}

/** Seeded scatter for the pieces of an Assemble: where piece `i` of `n` starts (px, px, px) and how it is turned (deg). Pure of its seed. */
export function scatterPose(i: number, seed: number, spread: number): { x: number; y: number; z: number; rx: number; ry: number; rz: number } {
  const h = (k: number) => fract(Math.sin((i + 1) * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453)
  const a = h(0) * Math.PI * 2
  const r = 0.55 + 0.6 * h(1)
  return {
    x: Math.cos(a) * r * spread,
    y: Math.sin(a) * r * spread * 0.62,
    z: (h(2) - 0.4) * spread * 1.1,
    rx: (h(3) - 0.5) * 140,
    ry: (h(4) - 0.5) * 160,
    rz: (h(5) - 0.5) * 90,
  }
}

/** Progress of piece `i` of `n` in an assembly at overall progress `p`: pieces arrive one after another over `spreadOut` of the time. */
export function pieceProgress(p: number, i: number, n: number, spreadOut = 0.6): number {
  const start = n <= 1 ? 0 : (i / (n - 1)) * spreadOut
  return Math.min(1, Math.max(0, (p - start) / (1 - spreadOut)))
}
