import { BufferGeometry, Float32BufferAttribute } from 'three'

type V = { p: [number, number, number]; n: [number, number, number] }
const lerp = (a: V, b: V, t: number): V => ({
  p: [a.p[0] + (b.p[0] - a.p[0]) * t, a.p[1] + (b.p[1] - a.p[1]) * t, a.p[2] + (b.p[2] - a.p[2]) * t],
  n: [a.n[0] + (b.n[0] - a.n[0]) * t, a.n[1] + (b.n[1] - a.n[1]) * t, a.n[2] + (b.n[2] - a.n[2]) * t],
})

/** The part of an indexed mesh with `inside(p) >= 0` for every plane given as a signed distance (a linear function of position), cut exactly along the planes. */
export function clipMesh(g: BufferGeometry, planes: ((p: [number, number, number]) => number)[]): { tris: V[][] } {
  const pos = g.getAttribute('position'), nrm = g.getAttribute('normal'), idx = g.index!
  const vert = (i: number): V => ({ p: [pos.getX(i), pos.getY(i), pos.getZ(i)], n: [nrm.getX(i), nrm.getY(i), nrm.getZ(i)] })
  const out: V[][] = []
  for (let t = 0; t < idx.count; t += 3) {
    let poly = [vert(idx.getX(t)), vert(idx.getX(t + 1)), vert(idx.getX(t + 2))]
    for (const f of planes) {
      if (poly.length < 3) break
      const next: V[] = []
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i]!, b = poly[(i + 1) % poly.length]!
        const fa = f(a.p), fb = f(b.p)
        if (fa >= 0) next.push(a)
        if ((fa >= 0) !== (fb >= 0)) next.push(lerp(a, b, fa / (fa - fb)))
      }
      poly = next
    }
    for (let i = 1; i + 1 < poly.length; i++) out.push([poly[0]!, poly[i]!, poly[i + 1]!])
  }
  return { tris: out }
}

/**
 * A closed solid from a patch of surface: the patch moved `lift` along its normals (outward), a copy `thickness` below that, and a wall round the edge.
 * Vertices are joined by position, so the result is watertight whenever the patch is a manifold with a boundary.
 */
export function thickenPatch(tris: V[][], lift: number, thickness: number): BufferGeometry {
  const key = (p: [number, number, number]) => `${Math.round(p[0] * 1e5)}_${Math.round(p[1] * 1e5)}_${Math.round(p[2] * 1e5)}`
  const ids = new Map<string, number>()
  const P: number[] = [], N: number[] = []
  const id = (v: V): number => {
    const k = key(v.p)
    let i = ids.get(k)
    if (i === undefined) { i = P.length / 3; ids.set(k, i); P.push(...v.p); N.push(...v.n) }
    return i
  }
  const T: number[] = []
  for (const t of tris) { const a = id(t[0]!), b = id(t[1]!), c = id(t[2]!); if (a !== b && b !== c && a !== c) T.push(a, b, c) }
  const n = P.length / 3
  const pos: number[] = [], nor: number[] = [], idx: number[] = []
  for (let i = 0; i < n; i++) pos.push(P[3 * i]! + N[3 * i]! * lift, P[3 * i + 1]! + N[3 * i + 1]! * lift, P[3 * i + 2]! + N[3 * i + 2]! * lift), nor.push(N[3 * i]!, N[3 * i + 1]!, N[3 * i + 2]!)
  for (let i = 0; i < n; i++) pos.push(P[3 * i]! + N[3 * i]! * (lift - thickness), P[3 * i + 1]! + N[3 * i + 1]! * (lift - thickness), P[3 * i + 2]! + N[3 * i + 2]! * (lift - thickness)), nor.push(-N[3 * i]!, -N[3 * i + 1]!, -N[3 * i + 2]!)
  for (let i = 0; i < T.length; i += 3) { idx.push(T[i]!, T[i + 1]!, T[i + 2]!); idx.push(n + T[i]!, n + T[i + 2]!, n + T[i + 1]!) }
  // boundary: directed edges whose opposite is missing
  const dir = new Set<string>()
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) dir.add(`${T[i + k]}_${T[i + ((k + 1) % 3)]}`)
  const wallPos: number[] = [], wallNor: number[] = []
  let w = 2 * n
  for (let i = 0; i < T.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = T[i + k]!, b = T[i + ((k + 1) % 3)]!
    if (dir.has(`${b}_${a}`)) continue
    const A = [pos[3 * a]!, pos[3 * a + 1]!, pos[3 * a + 2]!], B = [pos[3 * b]!, pos[3 * b + 1]!, pos[3 * b + 2]!]
    const A2 = [pos[3 * (n + a)]!, pos[3 * (n + a) + 1]!, pos[3 * (n + a) + 2]!], B2 = [pos[3 * (n + b)]!, pos[3 * (n + b) + 1]!, pos[3 * (n + b) + 2]!]
    // outward of the wall: right of the edge as seen from outside the patch: d x normal
    const d = [B[0]! - A[0]!, B[1]! - A[1]!, B[2]! - A[2]!], nn = [N[3 * a]!, N[3 * a + 1]!, N[3 * a + 2]!]
    const o = [d[1]! * nn[2]! - d[2]! * nn[1]!, d[2]! * nn[0]! - d[0]! * nn[2]!, d[0]! * nn[1]! - d[1]! * nn[0]!]
    const l = Math.hypot(o[0]!, o[1]!, o[2]!) || 1
    for (const q of [A, B, B2, A2]) { wallPos.push(...q); wallNor.push(o[0]! / l, o[1]! / l, o[2]! / l) }
    idx.push(w, w + 2, w + 1, w, w + 3, w + 2)
    w += 4
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute([...pos, ...wallPos], 3))
  g.setAttribute('normal', new Float32BufferAttribute([...nor, ...wallNor], 3))
  g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((pos.length + wallPos.length) / 3 * 2), 2))
  g.setIndex(idx)
  return g
}
