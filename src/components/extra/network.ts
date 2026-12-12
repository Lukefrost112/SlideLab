// Network maths: a tree of series and parallel groups of resistances (electrical or thermal), solved exactly and laid out
// from the same tree. Pure, no React. Anything that is not such a tree is refused with a message that says where.

export interface NetLeaf { name?: string; value: number; at?: string }
export interface NetSeries { series: NetNode[]; name?: string; /** step at which the equivalent of this group is drawn */ equiv?: string }
export interface NetParallel { parallel: NetNode[]; name?: string; equiv?: string }
export type NetNode = NetLeaf | NetSeries | NetParallel

export const isSeries = (n: NetNode): n is NetSeries => 'series' in n
export const isParallel = (n: NetNode): n is NetParallel => 'parallel' in n
export const isLeaf = (n: NetNode): n is NetLeaf => !isSeries(n) && !isParallel(n)

/** Throws unless `n` is a proper series/parallel tree of positive, finite resistances. `path` says where in the tree the problem is. */
export function validateNetwork(n: NetNode, path = 'network'): void {
  if (typeof n !== 'object' || n === null) throw new Error(`<Network> ${path} is not an element or a group`)
  if (isSeries(n) && isParallel(n)) throw new Error(`<Network> ${path} has both series and parallel; a group is one or the other`)
  const kids = isSeries(n) ? n.series : isParallel(n) ? n.parallel : undefined
  if (kids !== undefined) {
    const kind = isSeries(n) ? 'series' : 'parallel'
    if (!Array.isArray(kids)) throw new Error(`<Network> ${path}.${kind} must be a list`)
    if (kids.length < 2) throw new Error(`<Network> ${path}.${kind} has ${kids.length} member${kids.length === 1 ? '' : 's'}; a group needs at least 2 (a single element is just the element)`)
    kids.forEach((k, i) => validateNetwork(k, `${path}.${kind}[${i}]`))
    return
  }
  const v = (n as NetLeaf).value
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`<Network> ${path}${(n as NetLeaf).name ? ` ("${(n as NetLeaf).name}")` : ''} has value ${String(v)}; a resistance is a finite number`)
  if (v <= 0) {
    throw new Error(`<Network> ${path}${(n as NetLeaf).name ? ` ("${(n as NetLeaf).name}")` : ''} has resistance ${v}; it must be above 0. ${v === 0 ? 'A 0 is a plain wire: leave the element out (it would short out a parallel group, which has no total to show).' : 'Negative resistance does not exist in a passive network.'}`)
  }
}

/** Total resistance: series add, parallel add as 1/R. */
export function resistance(n: NetNode): number {
  if (isSeries(n)) return n.series.reduce((a, k) => a + resistance(k), 0)
  if (isParallel(n)) return 1 / n.parallel.reduce((a, k) => a + 1 / resistance(k), 0)
  return n.value
}

export interface Solved { node: NetNode; resistance: number; /** flow through it (A, W) */ through: number; /** difference across it (V, K) */ across: number; path: string }

/**
 * Given the flow through the whole network (`through`) or the difference across it (`across`), the flow and the difference at
 * every element and group. Series share the flow and split the difference in proportion to R; parallel branches share the
 * difference and split the flow in proportion to 1/R. Returned in tree order (a group, then its members).
 */
export function solveNetwork(root: NetNode, drive: { through?: number; across?: number }): Solved[] {
  validateNetwork(root)
  const { through, across } = drive
  if ((through === undefined) === (across === undefined)) throw new Error('<Network> drive needs exactly one of `through` (the flow) and `across` (the difference); with both, the network would be over-determined')
  const given = (through ?? across)!
  if (!Number.isFinite(given) || given < 0) throw new Error(`<Network> drive value is ${given}; it must be a finite number, 0 or more`)
  const R = resistance(root)
  const I = through ?? across! / R
  const out: Solved[] = []
  const walk = (n: NetNode, i: number, path: string) => {
    const r = resistance(n)
    out.push({ node: n, resistance: r, through: i, across: i * r, path })
    if (isSeries(n)) n.series.forEach((k, j) => walk(k, i, `${path}.series[${j}]`))
    else if (isParallel(n)) {
      const v = i * r
      n.parallel.forEach((k, j) => walk(k, v / resistance(k), `${path}.parallel[${j}]`))
    }
  }
  walk(root, I, 'network')
  return out
}

// ---- layout ------------------------------------------------------------------------------------------------------------

export interface Cell { w: number; h: number; /** height of the symbol's line, from the top of the cell */ mid: number }
export interface Placed { node: NetNode; path: string; x: number; y: number; w: number; h: number; mid: number }
export interface NetLayout { w: number; h: number; mid: number; leaves: Placed[]; groups: Placed[]; /** every element and group, outermost first */ nodes: Placed[]; wires: [number, number, number, number, string][]; dots: [number, number, string][] }
export interface NetSizes { cw: number; ch: number; /** space left and right of a parallel group for its rails */ rail: number; /** padding round a group with an equivalent, and the height of its caption */ pad: number; cap: number }

const boxed = (n: NetNode) => !isLeaf(n) && !!n.equiv

function measure(n: NetNode, s: NetSizes): Cell {
  let c: Cell
  if (isLeaf(n)) c = { w: s.cw, h: s.ch, mid: s.ch * 0.4 }
  else if (isSeries(n)) {
    const k = n.series.map((m) => measure(m, s))
    const mid = Math.max(...k.map((m) => m.mid))
    c = { w: k.reduce((a, m) => a + m.w, 0), mid, h: mid + Math.max(...k.map((m) => m.h - m.mid)) }
  } else {
    const k = n.parallel.map((m) => measure(m, s))
    const h = k.reduce((a, m) => a + m.h, 0)
    const firstMid = k[0]!.mid
    const lastMid = h - k[k.length - 1]!.h + k[k.length - 1]!.mid
    c = { w: Math.max(...k.map((m) => m.w)) + 2 * s.rail, h, mid: (firstMid + lastMid) / 2 }
  }
  return boxed(n) ? { w: c.w + 2 * s.pad, h: c.h + 2 * s.pad + s.cap, mid: c.mid + s.pad } : c
}

/** Place every element: x, y is the top left of the cell; wires are in the same units. Series members sit on one line; parallel branches are stacked, joined by two rails. */
export function layoutNetwork(root: NetNode, s: NetSizes): NetLayout {
  validateNetwork(root)
  const leaves: Placed[] = [], groups: Placed[] = [], nodes: Placed[] = []
  const wires: NetLayout['wires'] = []
  const dots: [number, number, string][] = []
  const wire = (x1: number, y1: number, x2: number, y2: number, owner: string) => { if (x1 !== x2 || y1 !== y2) wires.push([x1, y1, x2, y2, owner]) }

  // `place` puts node `n` with its top left at (x, y), stretched to width `w` (extra width becomes plain wire).
  const place = (n: NetNode, x: number, y: number, w: number, path: string): void => {
    const c = measure(n, s)
    const pad = boxed(n) ? s.pad : 0
    nodes.push({ node: n, path, x, y, w, h: c.h, mid: c.mid })
    if (boxed(n)) groups.push({ node: n, path, x, y, w, h: c.h, mid: c.mid })
    const ix = x + pad, iy = y + pad, iw = w - 2 * pad
    const midY = iy + (c.mid - pad)
    if (pad) { wire(x, midY, ix, midY, path); wire(ix + iw, midY, x + w, midY, path) } // the lead into and out of a boxed group
    if (isLeaf(n)) { leaves.push({ node: n, path, x: ix, y: iy, w: iw, h: s.ch, mid: c.mid - pad }); return }
    if (isSeries(n)) {
      const k = n.series.map((m) => measure(m, s))
      const natural = k.reduce((a, m) => a + m.w, 0)
      const extra = (iw - natural) / n.series.length // spread stretch over members
      let cx = ix
      n.series.forEach((m, j) => {
        const mw = k[j]!.w + extra
        place(m, cx, midY - k[j]!.mid, mw, `${path}.series[${j}]`)
        cx += mw
      })
      return
    }
    // parallel
    const k = n.parallel.map((m) => measure(m, s))
    let cy = iy
    const mids: number[] = []
    n.parallel.forEach((m, j) => {
      const my = cy + k[j]!.mid
      mids.push(my)
      place(m, ix + s.rail, cy, iw - 2 * s.rail, `${path}.parallel[${j}]`)
      wire(ix, my, ix + s.rail, my, path)
      wire(ix + iw - s.rail, my, ix + iw, my, path)
      cy += k[j]!.h
    })
    wire(ix, mids[0]!, ix, mids[mids.length - 1]!, path)
    wire(ix + iw, mids[0]!, ix + iw, mids[mids.length - 1]!, path)
    const entry = (mids[0]! + mids[mids.length - 1]!) / 2
    // a dot wherever three wires meet: the entry on each rail and every middle branch
    const at = (px: number, py: number) => { if (!dots.some((d) => d[0] === px && Math.abs(d[1] - py) < 0.01)) dots.push([px, py, path]) }
    for (const px of [ix, ix + iw]) { at(px, entry); mids.slice(1, -1).forEach((m) => at(px, m)) }
  }
  const c = measure(root, s)
  place(root, 0, 0, c.w, 'network')
  return { w: c.w, h: c.h, mid: c.mid, leaves, groups, nodes, wires, dots }
}

/** Natural size of a network in cells, to pick a cell size that fits. */
export function networkCells(root: NetNode): { cols: number; rows: number } {
  validateNetwork(root)
  const walk = (n: NetNode): { cols: number; rows: number } => {
    if (isLeaf(n)) return { cols: 1, rows: 1 }
    if (isSeries(n)) { const k = n.series.map(walk); return { cols: k.reduce((a, m) => a + m.cols, 0), rows: Math.max(...k.map((m) => m.rows)) } }
    const k = n.parallel.map(walk)
    return { cols: Math.max(...k.map((m) => m.cols)), rows: k.reduce((a, m) => a + m.rows, 0) }
  }
  return walk(root)
}

export interface Stair { path: string; name?: string; across: number; /** level before (higher) and after (lower), measured from the bottom */ from: number; to: number }

/**
 * The drop across each member of the main line, as a staircase: a series root gives one step per member, anything else one step.
 * Levels are measured from the sink (0) upward, so the first step starts at the total drop. The steps are in proportion by construction:
 * each is the solved difference across that member, and they add up to the total.
 */
export function staircase(root: NetNode, drive: { through?: number; across?: number }): { steps: Stair[]; total: number } {
  const solved = solveNetwork(root, drive)
  const total = solved[0]!.across
  const members = isSeries(root) ? root.series.map((_, i) => `network.series[${i}]`) : ['network']
  let level = total
  const steps = members.map((path) => {
    const s = solved.find((x) => x.path === path)!
    const from = level
    level -= s.across
    return { path, name: (s.node as { name?: string }).name, across: s.across, from, to: Math.max(0, level) }
  })
  return { steps, total }
}
