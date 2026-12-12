// Where part labels go. A pure function of the anchors, the label sizes and the model's outline on screen: the same input always gives
// the same places (no solver with memory), and labels sit in a gutter beside the model, so they never cover it or each other.

export interface LabelIn { id: string; ax: number; ay: number; w: number; h: number; side?: 'left' | 'right' }
export interface LabelOut { id: string; x: number; y: number; side: 'left' | 'right' }
export interface LayoutOptions { margin: number; gap: number; pad: number }

export function layoutLabels(items: LabelIn[], model: { x0: number; x1: number }, area: { w: number; h: number; x0?: number; x1?: number }, o: LayoutOptions = { margin: 40, gap: 56, pad: 14 }): LabelOut[] {
  const lo = area.x0 ?? 0, hi = area.x1 ?? area.w
  const mid = (model.x0 + model.x1) / 2
  const out: LabelOut[] = []
  for (const side of ['left', 'right'] as const) {
    const group = items
      .filter((i) => (i.side ?? (i.ax < mid ? 'left' : 'right')) === side)
      .sort((a, b) => a.ay - b.ay || a.ax - b.ax || (a.id < b.id ? -1 : 1))
    const placed = group.map((i) => ({
      id: i.id,
      h: i.h,
      y: i.ay - i.h / 2,
      x: side === 'left' ? Math.max(lo + o.margin, model.x0 - o.gap - i.w) : Math.min(hi - o.margin - i.w, model.x1 + o.gap),
    }))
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
    for (const p of placed) out.push({ id: p.id, x: p.x, y: p.y, side })
  }
  return out
}
