// Pure placement maths shared by LayerStack, Annotate and the charts: labels that must not touch, lines that must not cross.

/**
 * Tops for labels of the given heights whose ideal centres are `centers`. Keeps the order of the centres, leaves at least `gap`
 * between neighbours, and stays inside [lo, hi] when everything fits. Labels that do not need to move stay where they want to be;
 * a crowd moves as little as possible (clusters are centred on their wish). If the labels cannot fit at all, they stack from `lo`.
 */
export function stackLabels(centers: number[], heights: number[], gap: number, lo: number, hi: number): number[] {
  const n = centers.length
  if (heights.length !== n) throw new Error(`stackLabels: ${n} centres but ${heights.length} heights`)
  const order = centers.map((_, i) => i).sort((a, b) => centers[a]! - centers[b]! || a - b)
  interface Cluster { first: number; last: number; top: number; total: number }
  const clusters: Cluster[] = []
  const wish = (k: number, upTo: number) => {
    // ideal top of the cluster that starts at order index `k` and holds up to index `upTo`
    let off = 0, sum = 0
    for (let j = k; j <= upTo; j++) {
      const i = order[j]!
      sum += centers[i]! - heights[i]! / 2 - off
      off += heights[i]! + gap
    }
    return sum / (upTo - k + 1)
  }
  const total = (k: number, upTo: number) => {
    let t = 0
    for (let j = k; j <= upTo; j++) t += heights[order[j]!]! + (j > k ? gap : 0)
    return t
  }
  for (let j = 0; j < n; j++) {
    let c: Cluster = { first: j, last: j, top: 0, total: total(j, j) }
    c.top = Math.min(Math.max(wish(j, j), lo), Math.max(lo, hi - c.total))
    while (clusters.length) {
      const prev = clusters[clusters.length - 1]!
      if (prev.top + prev.total + gap <= c.top + 1e-9) break
      clusters.pop()
      c = { first: prev.first, last: c.last, top: 0, total: total(prev.first, c.last) }
      c.top = Math.min(Math.max(wish(c.first, c.last), lo), Math.max(lo, hi - c.total))
    }
    clusters.push(c)
  }
  const tops = new Array<number>(n)
  for (const c of clusters) {
    let y = c.top
    for (let j = c.first; j <= c.last; j++) {
      const i = order[j]!
      tops[i] = y
      y += heights[i]! + gap
    }
  }
  return tops
}

export type P = [number, number]
const orient = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
/** True when segments a-b and c-d cross at a point inside both (touching ends do not count). */
export function segmentsCross(a: P, b: P, c: P, d: P): boolean {
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b)
  return o1 * o2 < -1e-9 && o3 * o4 < -1e-9
}
