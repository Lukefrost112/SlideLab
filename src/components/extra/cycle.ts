// Cycle layout: stages on an ellipse, arcs between them that stop at the stages, and the marker's travel. Pure.

export interface Rect { x: number; y: number; w: number; h: number }
export interface CycleStage { index: number; theta: number; cx: number; cy: number; rect: Rect }
export interface CycleArc {
  from: number
  to: number
  /** Angles where the visible arc starts and ends (it stops short of both stages). */
  t0: number
  t1: number
  /** Angle where the arrow shaft ends and the head begins. */
  tBase: number
  /** SVG path of the shaft. */
  d: string
  /** Arrow head corners. */
  head: [number, number][]
  /** Middle of the arc and the unit vector pointing away from the loop's centre. */
  mid: { x: number; y: number; nx: number; ny: number }
}
export interface CycleLayout {
  cx: number; cy: number; rx: number; ry: number
  stages: CycleStage[]
  arcs: CycleArc[]
  point(theta: number): [number, number]
}

const inside = (p: [number, number], r: Rect, pad: number) => p[0] > r.x - pad && p[0] < r.x + r.w + pad && p[1] > r.y - pad && p[1] < r.y + r.h + pad
const overlap = (a: Rect, b: Rect, gap: number) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

/**
 * `n` stages evenly round an ellipse in a `w` x `h` box, the first at the top, going clockwise. Stages are boxes of `node`
 * size. Throws when there are fewer than 2 or more than 8 stages, or when the boxes would touch one another or leave the box.
 */
export function cycleLayout(n: number, box: { w: number; h: number }, node: { w: number; h: number }, opts: { pad?: number; arrow?: number; margin?: number } = {}): CycleLayout {
  if (!Number.isInteger(n) || n < 2 || n > 8) throw new Error(`<Cycle> takes 2 to 8 stages, got ${n}`)
  const pad = opts.pad ?? 12
  const arrow = opts.arrow ?? 26
  const margin = opts.margin ?? 0
  const cx = box.w / 2, cy = box.h / 2
  const rx = (box.w - node.w) / 2 - margin
  const ry = (box.h - node.h) / 2 - margin
  if (rx <= 0 || ry <= 0) throw new Error(`<Cycle> has no room: the box is ${box.w} x ${box.h} and a stage is ${node.w} x ${node.h}`)
  const point = (t: number): [number, number] => [cx + rx * Math.cos(t), cy + ry * Math.sin(t)]
  const stages: CycleStage[] = Array.from({ length: n }, (_, i) => {
    const theta = -Math.PI / 2 + (i * 2 * Math.PI) / n
    const [x, y] = point(theta)
    return { index: i, theta, cx: x, cy: y, rect: { x: x - node.w / 2, y: y - node.h / 2, w: node.w, h: node.h } }
  })
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (overlap(stages[i]!.rect, stages[j]!.rect, 2 * pad + arrow)) {
        throw new Error(`<Cycle> stages ${i} and ${j} are too close: with ${n} stages of ${node.w} x ${node.h} the loop needs more room. Use fewer stages, a smaller nodeWidth, or give it more space.`)
      }
    }
  }
  const arcs: CycleArc[] = stages.map((a, i) => {
    const b = stages[(i + 1) % n]!
    const th0 = a.theta, th1 = a.theta + (2 * Math.PI) / n
    const N = 400
    const at = (k: number) => th0 + ((th1 - th0) * k) / N
    let ks = 0
    while (ks < N && inside(point(at(ks)), a.rect, pad)) ks++
    let ke = N
    while (ke > 0 && inside(point(at(ke)), b.rect, pad)) ke--
    if (ks >= ke) throw new Error(`<Cycle> has no visible arc between stages ${i} and ${(i + 1) % n}: the stage boxes fill the gap.`)
    // refine the two ends by halving the last step that crossed the box edge
    const edge = (rect: Rect, outT: number, inT: number) => {
      for (let it = 0; it < 30; it++) {
        const m = (outT + inT) / 2
        if (inside(point(m), rect, pad)) inT = m
        else outT = m
      }
      return outT
    }
    const t0 = ks > 0 ? edge(a.rect, at(ks), at(ks - 1)) : at(ks)
    const t1 = ke < N ? edge(b.rect, at(ke), at(ke + 1)) : at(ke)
    const v = (t: number) => Math.hypot(rx * Math.sin(t), ry * Math.cos(t))
    const tBase = t1 - arrow / v(t1)
    const [x0, y0] = point(t0), [x1, y1] = point(tBase)
    const d = `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rx.toFixed(2)} ${ry.toFixed(2)} 0 ${tBase - t0 > Math.PI ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
    // arrow head: tip on the arc at t1, base across the tangent
    const tip = point(t1)
    const tx = -rx * Math.sin(t1), ty = ry * Math.cos(t1)
    const tl = Math.hypot(tx, ty)
    const ux = tx / tl, uy = ty / tl
    const bx = tip[0] - ux * arrow, by = tip[1] - uy * arrow
    const hw = arrow * 0.42
    const head: [number, number][] = [tip, [bx - uy * hw, by + ux * hw], [bx + uy * hw, by - ux * hw]]
    const tm = (t0 + t1) / 2
    const [mx, my] = point(tm)
    let nx = Math.cos(tm) / rx, ny = Math.sin(tm) / ry
    const nl = Math.hypot(nx, ny)
    nx /= nl; ny /= nl
    return { from: i, to: (i + 1) % n, t0, t1, tBase, d, head, mid: { x: mx, y: my, nx, ny } }
  })
  return { cx, cy, rx, ry, stages, arcs, point }
}

/**
 * The marker's stage index at each step, turned into a position that only ever grows: going from stage 3 of 4 to stage 0
 * means going on round to 4, never back across the loop. `order` is the slide's steps in order; steps without an entry
 * keep the previous value. Returns the position per step id (stage units; fractions are between stages).
 */
export function unwrapMarker(n: number, order: string[], marker: Record<string, number>): Record<string, number> {
  for (const [k, v] of Object.entries(marker)) {
    if (!Number.isInteger(v) || v < 0 || v >= n) throw new Error(`<Cycle> marker for step "${k}" is ${v}; it must be a whole stage number from 0 to ${n - 1}`)
    if (!order.includes(k)) throw new Error(`<Cycle> marker names step "${k}". This slide has: ${order.join(', ')}`)
  }
  const out: Record<string, number> = {}
  let pos: number | undefined
  for (const id of order) {
    if (id in marker) {
      const v = marker[id]!
      if (pos === undefined) pos = v
      else pos += (((v - pos) % n) + n) % n
    }
    if (pos !== undefined) out[id] = pos
  }
  return out
}

/**
 * Angle of the marker at `pos` (stage units, growing). Whole numbers put it where the arc leaving that stage begins, just outside
 * the stage box; the way to the next stage runs along the visible part of the arc, so the marker is on screen all the time it travels.
 */
export function markerAngle(layout: CycleLayout, pos: number): number {
  const n = layout.arcs.length
  const whole = Math.floor(pos)
  const f = pos - whole
  const arc = layout.arcs[((whole % n) + n) % n]!
  return arc.t0 + f * (arc.t1 - arc.t0) // laps do not change the picture: the loop closes on itself
}
