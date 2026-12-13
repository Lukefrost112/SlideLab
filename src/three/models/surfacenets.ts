import { BufferGeometry, Float32BufferAttribute } from 'three'

/**
 * A closed surface from a signed distance function (negative inside), by surface nets: one vertex in every cell the surface passes through, one quad for every grid edge it crosses.
 * Vertices are moved onto the surface with a Newton step and get the normal of the function's gradient, so the shading is smooth even on a coarse grid.
 * `f` should be positive on the whole border of the box (the box is padded by two cells). The faces point outward (toward positive values).
 */
export function surfaceNets(f: (x: number, y: number, z: number) => number, min: [number, number, number], max: [number, number, number], h: number): BufferGeometry {
  const lo = min.map((v) => v - 2 * h) as [number, number, number]
  const n = [0, 1, 2].map((a) => Math.ceil((max[a]! - min[a]!) / h) + 5) as [number, number, number]
  const [nx, ny, nz] = n
  const vals = new Float32Array(nx * ny * nz)
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k)
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[at(i, j, k)] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h)
  const cx = nx - 1, cy = ny - 1, cz = nz - 1
  const cell = new Int32Array(cx * cy * cz).fill(-1)
  const cellAt = (i: number, j: number, k: number) => i + cx * (j + cy * k)
  const pos: number[] = []
  const corners: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]]
  const edges: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]
  const v8 = new Float32Array(8)
  for (let k = 0; k < cz; k++) for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let mask = 0
    for (let c = 0; c < 8; c++) {
      const [a, b, d] = corners[c]!
      v8[c] = vals[at(i + a, j + b, k + d)]!
      if (v8[c]! < 0) mask |= 1 << c
    }
    if (mask === 0 || mask === 255) continue
    let sx = 0, sy = 0, sz = 0, m = 0
    for (const [p, q] of edges) {
      const fp = v8[p]!, fq = v8[q]!
      if ((fp < 0) === (fq < 0)) continue
      const t = fp / (fp - fq)
      const [pa, pb, pc] = corners[p]!, [qa, qb, qc] = corners[q]!
      sx += pa + (qa - pa) * t; sy += pb + (qb - pb) * t; sz += pc + (qc - pc) * t
      m++
    }
    cell[cellAt(i, j, k)] = pos.length / 3
    pos.push(lo[0] + (i + sx / m) * h, lo[1] + (j + sy / m) * h, lo[2] + (k + sz / m) * h)
  }
  const idx: number[] = []
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return
    if (flip) idx.push(a, c, b, a, d, c)
    else idx.push(a, b, c, a, c, d)
  }
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const f0 = vals[at(i, j, k)]!
    if (i < nx - 1 && j >= 1 && k >= 1 && j < cy && k < cz) {
      const f1 = vals[at(i + 1, j, k)]!
      if ((f0 < 0) !== (f1 < 0)) quad(cell[cellAt(i, j - 1, k - 1)]!, cell[cellAt(i, j, k - 1)]!, cell[cellAt(i, j, k)]!, cell[cellAt(i, j - 1, k)]!, f0 >= 0)
    }
    if (j < ny - 1 && k >= 1 && i >= 1 && k < cz && i < cx) {
      const f1 = vals[at(i, j + 1, k)]!
      if ((f0 < 0) !== (f1 < 0)) quad(cell[cellAt(i - 1, j, k - 1)]!, cell[cellAt(i - 1, j, k)]!, cell[cellAt(i, j, k)]!, cell[cellAt(i, j, k - 1)]!, f0 >= 0)
    }
    if (k < nz - 1 && i >= 1 && j >= 1 && i < cx && j < cy) {
      const f1 = vals[at(i, j, k + 1)]!
      if ((f0 < 0) !== (f1 < 0)) quad(cell[cellAt(i - 1, j - 1, k)]!, cell[cellAt(i, j - 1, k)]!, cell[cellAt(i, j, k)]!, cell[cellAt(i - 1, j, k)]!, f0 >= 0)
    }
  }
  // put every vertex on the surface and give it the gradient as its normal
  const nrm = new Float32Array(pos.length)
  const e = h * 0.5
  for (let v = 0; v < pos.length; v += 3) {
    let x = pos[v]!, y = pos[v + 1]!, z = pos[v + 2]!
    const grad = (): [number, number, number] => [
      f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e),
    ]
    let g = grad()
    let gg = g[0] * g[0] + g[1] * g[1] + g[2] * g[2]
    if (gg > 0.0625 * (2 * e) * (2 * e)) {
      const s = f(x, y, z) * 2 * e / gg // the gradient above is 2e times the true one
      let dx = -g[0] * s, dy = -g[1] * s, dz = -g[2] * s
      const dl = Math.hypot(dx, dy, dz)
      if (dl > 0.4 * h) { const c = (0.4 * h) / dl; dx *= c; dy *= c; dz *= c }
      x += dx; y += dy; z += dz
      pos[v] = x; pos[v + 1] = y; pos[v + 2] = z
      g = grad(); gg = g[0] * g[0] + g[1] * g[1] + g[2] * g[2]
    }
    const l = Math.sqrt(gg) || 1
    nrm[v] = g[0] / l; nrm[v + 1] = g[1] / l; nrm[v + 2] = g[2] / l
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new Float32BufferAttribute(nrm, 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2))
  g.setIndex(idx)
  return g
}
