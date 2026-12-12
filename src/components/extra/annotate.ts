// Annotate layout: where each callout label goes and where its leader line runs. Pure.
import { segmentsCross, stackLabels } from './place.ts'
import type { P } from './place.ts'

export interface CalloutPlan {
  /** Index of the callout in the input. */
  index: number
  side: 'left' | 'right'
  /** Top of the label box, in the same coordinates as the points. */
  top: number
  height: number
  /** Where the leader leaves the label (middle of the label's edge facing the picture). */
  anchor: P
  point: P
}

export interface CalloutInput { point: P; side: 'left' | 'right'; height: number }

/**
 * Labels sit in a column on each side of the picture, never touching (`gap` apart), inside [lo, hi].
 * `edge` gives the x of the column edge that faces the picture, per side. Within a side the label order starts as the order of the
 * points from top to bottom; while two straight leaders cross, the two labels swap places.
 */
export function placeCallouts(items: CalloutInput[], edge: { left: number; right: number }, gap: number, lo: number, hi: number): CalloutPlan[] {
  const out: CalloutPlan[] = new Array(items.length)
  for (const side of ['left', 'right'] as const) {
    const mine = items.map((it, index) => ({ it, index })).filter((e) => e.it.side === side)
    if (!mine.length) continue
    // order[k] = which of `mine` takes the k-th slot from the top
    let order = mine.map((_, i) => i).sort((a, b) => mine[a]!.it.point[1] - mine[b]!.it.point[1] || mine[a]!.it.point[0] - mine[b]!.it.point[0])
    const layout = (ord: number[]) => {
      const heights = ord.map((i) => mine[i]!.it.height)
      // wishes: each label would like its own point's height
      const centers = ord.map((i) => mine[i]!.it.point[1])
      const sortedCenters = [...centers].sort((a, b) => a - b)
      const tops = stackLabels(sortedCenters, heights, gap, lo, hi)
      return ord.map((i, k) => ({ i, top: tops[k]!, height: heights[k]!, anchor: [edge[side], tops[k]! + heights[k]! / 2] as P }))
    }
    let placed = layout(order)
    for (let pass = 0; pass < mine.length * mine.length + 1; pass++) {
      let swapped = false
      for (let a = 0; a < placed.length && !swapped; a++) {
        for (let b = a + 1; b < placed.length && !swapped; b++) {
          if (segmentsCross(mine[placed[a]!.i]!.it.point, placed[a]!.anchor, mine[placed[b]!.i]!.it.point, placed[b]!.anchor)) {
            order = [...order]
            const t = order[a]!
            order[a] = order[b]!
            order[b] = t
            placed = layout(order)
            swapped = true
          }
        }
      }
      if (!swapped) break
    }
    for (const p of placed) out[mine[p.i]!.index] = { index: mine[p.i]!.index, side, top: p.top, height: p.height, anchor: p.anchor, point: mine[p.i]!.it.point }
  }
  return out
}
