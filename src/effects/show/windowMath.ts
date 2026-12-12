/**
 * The middle of the thickest part of a shape: the point to fly into, and the radius of the biggest disc that fits around it.
 * `ink` is a grid of 0 (empty) and 1 (inside the letters), row by row. A two-pass chamfer distance gives each ink cell its distance to the edge.
 */
export function windowFocus(ink: ArrayLike<number>, w: number, h: number): { x: number; y: number; r: number } {
  const d = new Float32Array(w * h)
  const BIG = 1e6
  for (let i = 0; i < d.length; i++) d[i] = ink[i] ? BIG : 0
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (d[i] === 0) continue
      d[i] = Math.min(d[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414)
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      if (d[i] === 0) continue
      d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414)
    }
  }
  let best = 0, bx = w / 2, by = h / 2
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[y * w + x]! > best) { best = d[y * w + x]!; bx = x; by = y }
  return { x: bx, y: by, r: best }
}
