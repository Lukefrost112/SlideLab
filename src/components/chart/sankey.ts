// Sankey layout: pure. Nodes in columns, links as ribbons whose thickness is the value.

export interface SankeyNodeIn { id: string; label?: string; column?: number }
export interface SankeyLinkIn { from: string; to: string; value: number }
export interface SankeyNode { id: string; label: string; column: number; value: number; x: number; y: number; w: number; h: number; order: number }
export interface SankeyLink { from: string; to: string; value: number; index: number; thickness: number; sy: number; ty: number; x0: number; x1: number; d: string }
export interface SankeyLayout { nodes: SankeyNode[]; links: SankeyLink[]; scale: number }

export interface SankeyOptions { width: number; height: number; nodeWidth?: number; gap?: number }

/** Column of each node: the longest path from a source, unless the node says its own. */
export function assignColumns(nodes: SankeyNodeIn[], links: SankeyLinkIn[]): Map<string, number> {
  const col = new Map<string, number>()
  const ids = new Set(nodes.map((n) => n.id))
  for (const l of links) {
    if (!ids.has(l.from)) throw new Error(`Sankey: link from "${l.from}", which is not a node. Nodes: ${[...ids].join(', ')}`)
    if (!ids.has(l.to)) throw new Error(`Sankey: link to "${l.to}", which is not a node. Nodes: ${[...ids].join(', ')}`)
  }
  for (const n of nodes) if (n.column !== undefined) col.set(n.id, n.column)
  for (let pass = 0; pass <= nodes.length; pass++) {
    let changed = false
    for (const l of links) {
      const want = (col.get(l.from) ?? 0) + 1
      if (nodes.find((n) => n.id === l.to)!.column === undefined && (col.get(l.to) ?? 0) < want) {
        col.set(l.to, want)
        changed = true
      }
    }
    if (!changed) break
    if (pass === nodes.length) throw new Error('Sankey: the links contain a cycle')
  }
  for (const n of nodes) if (!col.has(n.id)) col.set(n.id, 0)
  return col
}

export function sankeyLayout(nodesIn: SankeyNodeIn[], linksIn: SankeyLinkIn[], opt: SankeyOptions): SankeyLayout {
  const nodeW = opt.nodeWidth ?? 26
  const gap = opt.gap ?? 28
  const col = assignColumns(nodesIn, linksIn)
  const ncols = Math.max(...col.values()) + 1
  const value = new Map<string, number>()
  for (const n of nodesIn) {
    const inV = linksIn.filter((l) => l.to === n.id).reduce((s, l) => s + l.value, 0)
    const outV = linksIn.filter((l) => l.from === n.id).reduce((s, l) => s + l.value, 0)
    value.set(n.id, Math.max(inV, outV))
  }
  const columns: string[][] = Array.from({ length: ncols }, () => [])
  for (const n of nodesIn) columns[col.get(n.id)!]!.push(n.id)

  // order inside columns: start as given, then a few barycentre passes against neighbours to reduce crossings
  const rank = new Map<string, number>()
  columns.forEach((c) => c.forEach((id, i) => rank.set(id, i)))
  for (let pass = 0; pass < 6; pass++) {
    for (let c = 1; c < ncols; c++) {
      const bary = (id: string) => {
        const ls = linksIn.filter((l) => l.to === id && col.get(l.from) === c - 1)
        return ls.length ? ls.reduce((s, l) => s + rank.get(l.from)! * l.value, 0) / ls.reduce((s, l) => s + l.value, 0) : rank.get(id)!
      }
      columns[c]!.sort((a, b) => bary(a) - bary(b) || rank.get(a)! - rank.get(b)!)
      columns[c]!.forEach((id, i) => rank.set(id, i))
    }
  }

  const k = Math.min(...columns.filter((c) => c.length).map((c) => (opt.height - (c.length - 1) * gap) / c.reduce((s, id) => s + value.get(id)!, 0)))
  const colX = (c: number) => (ncols === 1 ? 0 : (c * (opt.width - nodeW)) / (ncols - 1))
  const nodes: SankeyNode[] = []
  columns.forEach((ids, c) => {
    const total = ids.reduce((s, id) => s + value.get(id)! * k, 0) + (ids.length - 1) * gap
    let y = (opt.height - total) / 2
    ids.forEach((id, i) => {
      const n = nodesIn.find((m) => m.id === id)!
      const h = value.get(id)! * k
      nodes.push({ id, label: n.label ?? id, column: c, value: value.get(id)!, x: colX(c), y, w: nodeW, h, order: i })
      y += h + gap
    })
  })
  const byId = new Map(nodes.map((n) => [n.id, n]))

  // ribbons: inside a node, stack the links in the order of the node on their other end
  const links: SankeyLink[] = linksIn.map((l, index) => ({ ...l, index, thickness: l.value * k, sy: 0, ty: 0, x0: 0, x1: 0, d: '' }))
  for (const n of nodes) {
    let off = 0
    for (const l of links.filter((l) => l.from === n.id).sort((a, b) => byId.get(a.to)!.y - byId.get(b.to)!.y || a.index - b.index)) { l.sy = n.y + off; off += l.thickness }
    off = 0
    for (const l of links.filter((l) => l.to === n.id).sort((a, b) => byId.get(a.from)!.y - byId.get(b.from)!.y || a.index - b.index)) { l.ty = n.y + off; off += l.thickness }
  }
  for (const l of links) {
    const a = byId.get(l.from)!, b = byId.get(l.to)!
    l.x0 = a.x + a.w
    l.x1 = b.x
    const mx = (l.x0 + l.x1) / 2
    const f = (v: number) => v.toFixed(2)
    l.d = `M${f(l.x0)} ${f(l.sy)}C${f(mx)} ${f(l.sy)} ${f(mx)} ${f(l.ty)} ${f(l.x1)} ${f(l.ty)}L${f(l.x1)} ${f(l.ty + l.thickness)}C${f(mx)} ${f(l.ty + l.thickness)} ${f(mx)} ${f(l.sy + l.thickness)} ${f(l.x0)} ${f(l.sy + l.thickness)}Z`
  }
  return { nodes, links, scale: k }
}

/** The number under a node's name: whole values stay whole ("8"), others get one significant decimal step. */
export function nodeValueStep(value: number): number {
  return Number.isInteger(value) ? 1 : 0.1 * Math.pow(10, Math.floor(Math.log10(Math.max(value, 1))))
}
