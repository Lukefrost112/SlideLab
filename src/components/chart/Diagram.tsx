import type { ReactNode } from 'react'
import { Icon } from '../text.tsx'
import type { LucideLike } from '../text.tsx'
import { clamp01 } from './scales.ts'
import { FitBox } from './FitBox.tsx'
import { routeEdges } from './route.ts'
import type { Box, Pt, Routed } from './route.ts'
import { useReached } from '../util.ts'

export interface DiagramNode {
  id: string
  label: string
  /** A second, smaller line. */
  sub?: string
  /** Grid position, counted from 0. */
  col: number
  row: number
  colSpan?: number
  rowSpan?: number
  icon?: LucideLike
  /** plain (default), accent (filled), or muted (dashed, for things outside the system). */
  tone?: 'plain' | 'accent' | 'muted'
  /** Step at which the box appears. */
  at?: string
}
export interface DiagramEdge {
  from: string
  to: string
  label?: string
  dashed?: boolean
  /** Step at which the arrow is drawn. Default: with the later of its two boxes. */
  at?: string
}
export interface DiagramProps {
  nodes: DiagramNode[]
  edges: DiagramEdge[]
  /** Grid size. Default: just enough for the nodes. */
  cols?: number
  rows?: number
  /** Space between boxes, where arrows run. */
  gapX?: number
  gapY?: number
  width?: number
  height?: number
  title?: string
}

/** Boxes on a grid joined by arrows that attach to the boxes and go round the others. Boxes and arrows appear by step. */
export function Diagram(props: DiagramProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <DiagramBody {...props} width={w} height={h} />}</FitBox>
}

function DiagramBody(props: DiagramProps & { width: number; height: number }) {
  const cols = props.cols ?? Math.max(...props.nodes.map((n) => n.col + (n.colSpan ?? 1)))
  const rows = props.rows ?? Math.max(...props.nodes.map((n) => n.row + (n.rowSpan ?? 1)))
  const gx = props.gapX ?? 120
  const gy = props.gapY ?? 84
  const cw = (props.width - (cols - 1) * gx) / cols
  const ch = (props.height - (rows - 1) * gy) / rows
  const boxes: Box[] = props.nodes.map((n) => ({
    id: n.id,
    x: n.col * (cw + gx),
    y: n.row * (ch + gy),
    w: cw * (n.colSpan ?? 1) + gx * ((n.colSpan ?? 1) - 1),
    h: ch * (n.rowSpan ?? 1) + gy * ((n.rowSpan ?? 1) - 1),
  }))
  const routes = routeEdges(boxes, props.edges, { w: props.width, h: props.height })
  const nodeAt = new Map(props.nodes.map((n) => [n.id, n.at]))
  return (
    <div className="sl-diagram" style={{ width: props.width, height: props.height }} role="group" aria-label={props.title ?? 'Diagram'}>
      <svg className="sl-diagram-edges" width={props.width} height={props.height} viewBox={`0 0 ${props.width} ${props.height}`} aria-hidden>
        {routes.map((r, i) => (
          <Edge key={i} route={r} def={props.edges[i]!} at={props.edges[i]!.at ?? laterOf(nodeAt.get(r.from), nodeAt.get(r.to))} />
        ))}
      </svg>
      {props.nodes.map((n, i) => (
        <NodeBox key={n.id} node={n} box={boxes[i]!} />
      ))}
      {routes.map((r, i) => (props.edges[i]!.label ? <EdgeLabel key={i} route={r} text={props.edges[i]!.label!} at={props.edges[i]!.at ?? laterOf(nodeAt.get(r.from), nodeAt.get(r.to))} /> : null))}
    </div>
  )
}

// Without step ids in hand, "the later of two steps" is decided by the arrow reaching it: it shows once both ends are on screen.
function laterOf(a?: string, b?: string): string | undefined {
  return b ?? a
}

function NodeBox(props: { node: DiagramNode; box: Box }) {
  const p = useReached(props.node.at, 0, 1, { duration: 0.5 })
  const n = props.node
  return (
    <div
      className={`sl-dnode sl-dnode-${n.tone ?? 'plain'}`}
      style={{ left: props.box.x, top: props.box.y, width: props.box.w, height: props.box.h, opacity: p, transform: `translateY(${(1 - p) * 14}px)`, visibility: p === 0 ? 'hidden' : undefined }}
    >
      {n.icon && <Icon icon={n.icon} size={48} color="currentColor" />}
      <div className="sl-dnode-label">{n.label}</div>
      {n.sub && <div className="sl-dnode-sub">{n.sub}</div>}
    </div>
  )
}

function longest(points: Pt[]): { a: Pt; b: Pt } {
  let best = { a: points[0]!, b: points[1]! }
  let bestLen = -1
  for (let i = 1; i < points.length; i++) {
    const len = Math.abs(points[i]![0] - points[i - 1]![0]) + Math.abs(points[i]![1] - points[i - 1]![1])
    if (len > bestLen) { bestLen = len; best = { a: points[i - 1]!, b: points[i]! } }
  }
  return best
}

function Edge(props: { route: Routed; def: DiagramEdge; at?: string }) {
  const p = useReached(props.at, 0, 1, { duration: 0.7 })
  const pts = props.route.points
  const end = pts.at(-1)!, prev = pts.at(-2)!
  const dir: Pt = [Math.sign(end[0] - prev[0]), Math.sign(end[1] - prev[1])]
  const L = 24, W = 11
  const tip = end
  const base: Pt = [tip[0] - dir[0] * L, tip[1] - dir[1] * L]
  const head = `${tip[0]},${tip[1]} ${base[0] - dir[1] * W},${base[1] + dir[0] * W} ${base[0] + dir[1] * W},${base[1] - dir[0] * W}`
  const line = [...pts.slice(0, -1), base].map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join('')
  return (
    <g opacity={clamp01(p * 8)}>
      {props.def.dashed ? (
        <path d={line} className="sl-edge" strokeDasharray="12 10" />
      ) : (
        <path d={line} className="sl-edge" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
      )}
      <polygon points={head} className="sl-edge-head" opacity={clamp01((p - 0.85) * 8)} />
    </g>
  )
}

function EdgeLabel(props: { route: Routed; text: ReactNode; at?: string }) {
  const p = useReached(props.at, 0, 1, { duration: 0.7 })
  const { a, b } = longest(props.route.points)
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2
  const horizontal = a[1] === b[1]
  return (
    <div className="sl-edge-label" style={{ left: mx, top: my, opacity: clamp01((p - 0.5) * 2), transform: `translate(-50%, ${horizontal ? '-120%' : '-50%'}) ${horizontal ? '' : 'translateX(0)'}`, ...(horizontal ? {} : { marginLeft: 18, transform: 'translate(0, -50%)' }) }}>
      {props.text}
    </div>
  )
}
