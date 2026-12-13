// Units maths: a quantity as countable things in a grid. Pure.

export type UnitShape = 'square' | 'dot' | 'cell'
/** Width over height of one thing. */
export const SHAPE_ASPECT: Record<UnitShape, number> = { square: 1, dot: 1, cell: 0.58 }

export interface UnitGrid { cols: number; rows: number; w: number; h: number; gapX: number; gapY: number; x0: number; y0: number }

/** Throws unless `total` is a whole number from 1 to 400. */
export function validateTotal(total: number): void {
  if (!Number.isInteger(total) || total < 1 || total > 400) throw new Error(`<Units> total is ${total}; it is the number of things drawn, a whole number from 1 to 400`)
}

/** Throws unless every count is a finite number from 0 to total (fractions allowed: 36.5 fills the 37th thing half). */
export function validateCounts(counts: Readonly<Record<string, number>>, total: number): void {
  const ids = Object.keys(counts)
  if (ids.length === 0) throw new Error('<Units> needs at least one count: `filled={{ stepName: 36 }}`')
  for (const k of ids) {
    const v = counts[k]!
    if (!Number.isFinite(v) || v < 0 || v > total) throw new Error(`<Units> the count ${v} at step "${k}" is outside 0 to ${total}`)
  }
}

/**
 * The grid that makes the things as big as the room allows. Rows are filled left to right, top to bottom. A grid with no empty place
 * is preferred (10 x 10 for 100): a grid with a part-empty last row counts 20 percent smaller.
 */
export function unitGrid(total: number, W: number, H: number, shape: UnitShape, gapRatio = 0.22): UnitGrid {
  validateTotal(total)
  const a = SHAPE_ASPECT[shape]
  let best: UnitGrid | undefined
  let bestScore = -1
  for (let cols = 1; cols <= total; cols++) {
    const rows = Math.ceil(total / cols)
    // one thing is h tall and a*h wide; gaps are gapRatio of the thing's width / height
    const hFromW = W / (cols * a + (cols - 1) * a * gapRatio)
    const hFromH = H / (rows + (rows - 1) * gapRatio)
    const h = Math.min(hFromW, hFromH)
    const score = h * (cols * rows === total ? 1 : 0.8)
    if (score > bestScore + 1e-9) {
      bestScore = score
      const w = a * h
      const gapX = w * gapRatio, gapY = h * gapRatio
      const gw = cols * w + (cols - 1) * gapX, gh = rows * h + (rows - 1) * gapY
      best = { cols, rows, w, h, gapX, gapY, x0: (W - gw) / 2, y0: (H - gh) / 2 }
    }
  }
  return best!
}

/** Position of thing i (0-based, reading order): top-left corner. */
export function unitPos(g: UnitGrid, i: number): { x: number; y: number } {
  return { x: g.x0 + (i % g.cols) * (g.w + g.gapX), y: g.y0 + Math.floor(i / g.cols) * (g.h + g.gapY) }
}

/** How much of thing i is filled for a count: 0 to 1. A count of 36.5 fills 36 things and half of the 37th. */
export function fillOf(i: number, count: number): number {
  return Math.min(1, Math.max(0, count - i))
}

/** Percent of the whole, rounded to a whole number unless that would hide a part (0.4 of 100 shows as 0.4). */
export function percentText(count: number, total: number): string {
  const p = (count / total) * 100
  return `${Number.isInteger(p) || p >= 10 ? Math.round(p) : Number(p.toFixed(1))} %`
}
