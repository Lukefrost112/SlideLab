// Hierarchy maths: things made of many of the thing before (cell, module, pack), laid out as nested boxes. Pure.

export interface LevelSpec { name: string; plural?: string; /** how many of the level below make one of this level; not for the first (smallest) level */ count?: number }
export interface Rect { x: number; y: number; w: number; h: number }

export const MAX_LEAVES = 640

export function validateLevels(levels: readonly LevelSpec[]): void {
  if (levels.length < 2 || levels.length > 5) throw new Error(`<Hierarchy> takes 2 to 5 levels, got ${levels.length}`)
  if (levels[0]!.count !== undefined) throw new Error(`<Hierarchy> the first level "${levels[0]!.name}" is the smallest thing and has no count; give each level above it the number of the level below that it is made of`)
  levels.forEach((l, i) => {
    if (i === 0) return
    if (!Number.isInteger(l.count) || (l.count ?? 0) < 2) throw new Error(`<Hierarchy> level "${l.name}" needs a count of 2 or more whole ${levels[i - 1]!.name.toLowerCase()}s, got ${String(l.count)}`)
  })
  const n = leavesIn(levels, levels.length - 1)
  if (n > MAX_LEAVES) throw new Error(`<Hierarchy> would draw ${n} ${levels[0]!.name.toLowerCase()}s; the limit is ${MAX_LEAVES}. Use fewer, or make the smallest level a bigger thing.`)
  if (new Set(levels.map((l) => l.name)).size !== levels.length) throw new Error('<Hierarchy> level names must be different from each other')
}

/** How many of the smallest thing one box of level k holds: the product of the counts up to k. */
export function leavesIn(levels: readonly LevelSpec[], k: number): number {
  let n = 1
  for (let i = 1; i <= k; i++) n *= levels[i]!.count!
  return n
}

/** Shape of the smallest thing (width over height): a tall cell. */
export const LEAF_ASPECT = 0.6
/** Shape the levels in the middle aim for, so that the top level can come out like the frame. */
const MID_ASPECT = 1.5

const padOf = (cw: number, ch: number) => 0.18 * Math.min(cw, ch)
const gapOf = (cw: number, ch: number) => 0.14 * Math.min(cw, ch)

/** Columns and rows for n children of size cw x ch, so the parent comes out near `target` (width over height) and few places stay empty. */
export function gridFor(n: number, cw: number, ch: number, target: number): { cols: number; rows: number; w: number; h: number } {
  const pad = padOf(cw, ch), gap = gapOf(cw, ch)
  let best = { cols: 1, rows: n, w: 0, h: 0 }, bestScore = Infinity
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols)
    const w = cols * cw + (cols - 1) * gap + 2 * pad, h = rows * ch + (rows - 1) * gap + 2 * pad
    const score = Math.abs(Math.log(w / h / target)) + 0.6 * ((cols * rows - n) / n)
    if (score < bestScore - 1e-12) { bestScore = score; best = { cols, rows, w, h } }
  }
  return best
}

export interface HierarchyLayout {
  /** boxes[k] are all boxes of level k, in reading order within each parent */
  boxes: Rect[][]
  /** the first box of each level: where the camera looks when that level is in focus */
  focus: Rect[]
}

/**
 * Nested boxes in a frame of w x h. The smallest thing is a tall cell; each level above holds `count` of the level below in a grid;
 * the top level is scaled to fit the frame and centred in it.
 */
export function layoutHierarchy(levels: readonly LevelSpec[], w: number, h: number): HierarchyLayout {
  validateLevels(levels)
  const top = levels.length - 1
  // natural sizes, bottom up
  const size: { w: number; h: number; cols: number; rows: number }[] = [{ w: LEAF_ASPECT, h: 1, cols: 1, rows: 1 }]
  for (let k = 1; k <= top; k++) {
    const c = size[k - 1]!
    const g = gridFor(levels[k]!.count!, c.w, c.h, k === top ? w / h : MID_ASPECT)
    size.push({ w: g.w, h: g.h, cols: g.cols, rows: g.rows })
  }
  const boxes: Rect[][] = levels.map(() => [])
  boxes[top] = [{ x: 0, y: 0, w: size[top]!.w, h: size[top]!.h }]
  for (let k = top; k >= 1; k--) {
    const c = size[k - 1]!
    const pad = padOf(c.w, c.h), gap = gapOf(c.w, c.h)
    for (const p of boxes[k]!) {
      for (let i = 0; i < levels[k]!.count!; i++) {
        const col = i % size[k]!.cols, row = Math.floor(i / size[k]!.cols)
        boxes[k - 1]!.push({ x: p.x + pad + col * (c.w + gap), y: p.y + pad + row * (c.h + gap), w: c.w, h: c.h })
      }
    }
  }
  // scale the whole thing to fit the frame, centred
  const sc = Math.min(w / size[top]!.w, h / size[top]!.h)
  const ox = (w - size[top]!.w * sc) / 2, oy = (h - size[top]!.h * sc) / 2
  const out = boxes.map((l) => l.map((r) => ({ x: ox + r.x * sc, y: oy + r.y * sc, w: r.w * sc, h: r.h * sc })))
  return { boxes: out, focus: out.map((b) => b[0]!) }
}

/** How many boxes of level k lie inside the first box of level m (k up to m); 0 above it. */
export function insideFirst(levels: readonly LevelSpec[], k: number, m: number): number {
  if (k > m) return 0
  let n = 1
  for (let i = k + 1; i <= m; i++) n *= levels[i]!.count!
  return n
}
