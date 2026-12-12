// Arrow routing for Diagram: pure. Arrows leave and enter boxes at the middle of a side, run along horizontal and vertical
// lines only, and go round every other box. Boxes sit on a grid, so the gutters between them are free lanes.

export interface Box { id: string; x: number; y: number; w: number; h: number }
export type Pt = [number, number]
export interface EdgeIn { from: string; to: string }
export interface Routed { from: string; to: string; points: Pt[]; kind: string }

const CLEAR = 8 // an arrow stays this far from boxes it does not belong to

const right = (b: Box) => b.x + b.w
const bottom = (b: Box) => b.y + b.h
const cx = (b: Box) => b.x + b.w / 2
const cy = (b: Box) => b.y + b.h / 2

/** Does a horizontal or vertical segment cross the box (grown by `pad`)? */
export function segmentHits(p: Pt, q: Pt, b: Box, pad = CLEAR): boolean {
  const x0 = Math.min(p[0], q[0]), x1 = Math.max(p[0], q[0])
  const y0 = Math.min(p[1], q[1]), y1 = Math.max(p[1], q[1])
  return x1 > b.x - pad && x0 < right(b) + pad && y1 > b.y - pad && y0 < bottom(b) + pad
}
const pathHits = (pts: Pt[], boxes: Box[]) => boxes.some((b) => pts.slice(1).some((q, i) => segmentHits(pts[i]!, q, b)))
const length = (pts: Pt[]) => pts.slice(1).reduce((s, q, i) => s + Math.abs(q[0] - pts[i]![0]) + Math.abs(q[1] - pts[i]![1]), 0)

function candidates(a: Box, b: Box, lane: { top: number; bottom: number; left: number; right: number }): { kind: string; pts: Pt[] }[] {
  const out: { kind: string; pts: Pt[] }[] = []
  const dx = cx(b) - cx(a), dy = cy(b) - cy(a)
  const sx = dx >= 0 ? 1 : -1, sy = dy >= 0 ? 1 : -1
  const aSideX = sx > 0 ? right(a) : a.x, bSideX = sx > 0 ? b.x : right(b)
  const aSideY = sy > 0 ? bottom(a) : a.y, bSideY = sy > 0 ? b.y : bottom(b)
  const overlapY = Math.min(bottom(a), bottom(b)) - Math.max(a.y, b.y)
  const overlapX = Math.min(right(a), right(b)) - Math.max(a.x, b.x)
  // straight
  if (overlapY > 24 && sx * (bSideX - aSideX) > 0) {
    const y = Math.max(a.y, b.y) + overlapY / 2
    out.push({ kind: 'H', pts: [[aSideX, y], [bSideX, y]] })
  }
  if (overlapX > 24 && sy * (bSideY - aSideY) > 0) {
    const x = Math.max(a.x, b.x) + overlapX / 2
    out.push({ kind: 'V', pts: [[x, aSideY], [x, bSideY]] })
  }
  // one corner
  if (sx * (cx(b) - aSideX) > 0 && sy * (bSideY - cy(a)) > 0) out.push({ kind: 'HV', pts: [[aSideX, cy(a)], [cx(b), cy(a)], [cx(b), bSideY]] })
  if (sy * (cy(b) - aSideY) > 0 && sx * (bSideX - cx(a)) > 0) out.push({ kind: 'VH', pts: [[cx(a), aSideY], [cx(a), cy(b)], [bSideX, cy(b)]] })
  // two corners, through the gutter between them
  if (sx * (bSideX - aSideX) > 0) {
    const mx = (aSideX + bSideX) / 2
    out.push({ kind: 'HVH', pts: [[aSideX, cy(a)], [mx, cy(a)], [mx, cy(b)], [bSideX, cy(b)]] })
  }
  if (sy * (bSideY - aSideY) > 0) {
    const my = (aSideY + bSideY) / 2
    out.push({ kind: 'VHV', pts: [[cx(a), aSideY], [cx(a), my], [cx(b), my], [cx(b), bSideY]] })
  }
  // round the outside
  out.push({ kind: 'Utop', pts: [[cx(a), a.y], [cx(a), lane.top], [cx(b), lane.top], [cx(b), b.y]] })
  out.push({ kind: 'Ubottom', pts: [[cx(a), bottom(a)], [cx(a), lane.bottom], [cx(b), lane.bottom], [cx(b), bottom(b)]] })
  out.push({ kind: 'Uleft', pts: [[a.x, cy(a)], [lane.left, cy(a)], [lane.left, cy(b)], [b.x, cy(b)]] })
  out.push({ kind: 'Uright', pts: [[right(a), cy(a)], [lane.right, cy(a)], [lane.right, cy(b)], [right(b), cy(b)]] })
  return out
}

/** The first candidate (fewest corners first) that touches no other box; otherwise the shortest of all. */
export function routeEdges(boxes: Box[], edges: EdgeIn[], bounds: { w: number; h: number }): Routed[] {
  const byId = new Map(boxes.map((b) => [b.id, b]))
  const lane = {
    top: Math.min(...boxes.map((b) => b.y)) - 28,
    bottom: Math.max(...boxes.map(bottom)) + 28,
    left: Math.min(...boxes.map((b) => b.x)) - 28,
    right: Math.max(...boxes.map(right)) + 28,
  }
  void bounds
  const routed = edges.map((e) => {
    const a = byId.get(e.from), b = byId.get(e.to)
    if (!a) throw new Error(`Diagram: edge from "${e.from}", which is not a node. Nodes: ${boxes.map((x) => x.id).join(', ')}`)
    if (!b) throw new Error(`Diagram: edge to "${e.to}", which is not a node. Nodes: ${boxes.map((x) => x.id).join(', ')}`)
    const others = boxes.filter((x) => x.id !== a.id && x.id !== b.id)
    const cands = candidates(a, b, lane)
    const free = cands.find((c) => !pathHits(c.pts, others))
    const pick = free ?? cands.reduce((best, c) => (length(c.pts) < length(best.pts) ? c : best))
    return { from: e.from, to: e.to, points: pick.pts.map((p) => [...p] as Pt), kind: pick.kind }
  })
  spreadEnds(routed, byId)
  return routed
}

type Side = 'T' | 'B' | 'L' | 'R'
function sideOf(b: Box, p: Pt): Side {
  const eps = 0.5
  if (Math.abs(p[1] - b.y) < eps) return 'T'
  if (Math.abs(p[1] - bottom(b)) < eps) return 'B'
  if (Math.abs(p[0] - b.x) < eps) return 'L'
  return 'R'
}

/** Several arrows on one side of a box share it instead of piling up on the middle. */
function spreadEnds(routed: Routed[], boxes: Map<string, Box>): void {
  type End = { r: Routed; start: boolean; side: Side; box: Box }
  const groups = new Map<string, End[]>()
  for (const r of routed) {
    for (const start of [true, false]) {
      const box = boxes.get(start ? r.from : r.to)!
      const p = start ? r.points[0]! : r.points.at(-1)!
      const side = sideOf(box, p)
      const key = `${box.id}:${side}`
      groups.set(key, [...(groups.get(key) ?? []), { r, start, side, box }])
    }
  }
  for (const ends of groups.values()) {
    if (ends.length < 2) continue
    const fixed = ends.filter((e) => e.r.points.length < 3) // a straight arrow keeps its place; the others make room
    const movable = ends.filter((e) => e.r.points.length >= 3)
    if (movable.length === 0) continue
    const horizontalSide = ends[0]!.side === 'L' || ends[0]!.side === 'R' // the side runs vertically, ends move along y
    const far = (e: End) => (e.start ? e.r.points[1]! : e.r.points.at(-2)!)
    movable.sort((p, q) => (horizontalSide ? far(p)[1] - far(q)[1] : far(p)[0] - far(q)[0]))
    const b = ends[0]!.box
    const lo = (horizontalSide ? b.y : b.x), span = horizontalSide ? b.h : b.w
    const slots = fixed.length ? movable.map((_, i) => (movable.length === 1 ? (i === 0 ? 0.2 : 0.8) : 0.15 + (0.7 * i) / (movable.length - 1))) : movable.map((_, i) => (i + 1) / (movable.length + 1))
    movable.forEach((e, i) => {
      const t = fixed.length && movable.length === 1 ? (far(e)[horizontalSide ? 1 : 0] < lo + span / 2 ? 0.2 : 0.8) : slots[i]!
      const pos = lo + span * (fixed.length ? t : 0.15 + 0.7 * t)
      const pts = e.r.points
      const [i0, i1] = e.start ? [0, 1] : [pts.length - 1, pts.length - 2]
      if (horizontalSide) { pts[i0]![1] = pos; pts[i1]![1] = pos } else { pts[i0]![0] = pos; pts[i1]![0] = pos }
    })
  }
}
