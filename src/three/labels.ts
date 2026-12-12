// Where part labels go. A pure function of the anchors, the label sizes and the model's outline on screen: the same input always gives
// the same places (no solver with memory), and labels sit in a gutter beside the model, so they never cover it or each other.

export interface LabelIn { id: string; ax: number; ay: number; w: number; h: number; side?: 'left' | 'right' }
export interface LabelOut { id: string; x: number; y: number; side: 'left' | 'right' }
export interface LayoutOptions { margin: number; gap: number; pad: number }
/** Where the model is on screen between two heights (stage pixels): its left and right edge, or null where there is nothing. */
export type Outline = (y0: number, y1: number) => { x0: number; x1: number } | null

export function layoutLabels(items: LabelIn[], model: { x0: number; x1: number }, area: { w: number; h: number; x0?: number; x1?: number }, o: LayoutOptions = { margin: 68, gap: 40, pad: 14 }, outline?: Outline): LabelOut[] {
  const lo = area.x0 ?? 0, hi = area.x1 ?? area.w
  const mid = (model.x0 + model.x1) / 2
  const out: LabelOut[] = []
  // Labels that did not ask for a side go to the side of the model their anchor is on; the ones near the middle balance the two sides.
  const sideOf = new Map<string, 'left' | 'right'>()
  const count = { left: 0, right: 0 }
  for (const i of items) if (i.side) { sideOf.set(i.id, i.side); count[i.side]++ }
  const free = items.filter((i) => !i.side).sort((a, b) => Math.abs(b.ax - mid) - Math.abs(a.ax - mid) || (a.id < b.id ? -1 : 1))
  const middle = (model.x1 - model.x0) * 0.12
  for (const i of free) {
    const side = Math.abs(i.ax - mid) > middle ? (i.ax < mid ? 'left' : 'right') : count.left < count.right ? 'left' : 'right'
    sideOf.set(i.id, side)
    count[side]++
  }
  for (const side of ['left', 'right'] as const) {
    const group = items
      .filter((i) => sideOf.get(i.id) === side)
      .sort((a, b) => a.ay - b.ay || a.ax - b.ax || (a.id < b.id ? -1 : 1))
    const placed = group.map((i) => ({ id: i.id, h: i.h, w: i.w, y: i.ay - i.h / 2, x: 0 }))
    for (let k = 0; k < placed.length; k++) {
      const p = placed[k]!
      p.y = Math.max(p.y, o.margin)
      if (k > 0) p.y = Math.max(p.y, placed[k - 1]!.y + placed[k - 1]!.h + o.pad)
    }
    // Pushed past the bottom: shift the stack back up from the end.
    for (let k = placed.length - 1; k >= 0; k--) {
      const p = placed[k]!
      const limit = k === placed.length - 1 ? area.h - o.margin - p.h : placed[k + 1]!.y - o.pad - p.h
      if (p.y > limit) p.y = limit
    }
    // Sideways last: one column per side, beyond the model's edge at the rows the labels ended up in (not beyond its widest point), so the
    // labels line up and their leader lines run the same way.
    const edges = placed.map((p) => outline?.(p.y, p.y + p.h))
    const widest = placed.reduce((m, p) => Math.max(m, p.w), 0)
    let column: number
    if (side === 'left') {
      const right = Math.min(...placed.map((_p, k) => (edges[k]?.x0 ?? model.x0) - o.gap))
      column = Math.max(lo + o.margin + widest, right) // where the labels' right edges are
    } else {
      const left = Math.max(...placed.map((_p, k) => (edges[k]?.x1 ?? model.x1) + o.gap))
      column = Math.min(hi - o.margin - widest, left) // where the labels' left edges are
    }
    for (const p of placed) {
      p.x = side === 'left' ? column - p.w : column
      out.push({ id: p.id, x: p.x, y: p.y, side })
    }
  }
  return out
}
