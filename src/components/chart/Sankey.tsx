import { useId } from 'react'
import { useReached } from '../util.ts'
import { FitBox } from './FitBox.tsx'
import { paint } from './Plot.tsx'
import { nodeValueStep, sankeyLayout } from './sankey.ts'
import type { SankeyLink } from './sankey.ts'
import { spreadLabels, clamp01, formatNumber } from './scales.ts'

export interface SankeyNodeDef {
  id: string
  label?: string
  /** Force a column (0 is the left). Default: follows the links. */
  column?: number
  /** A theme role name or CSS colour. Default: series colours in order; use "muted" for losses. */
  color?: string
}
export interface SankeyLinkDef { from: string; to: string; value: number; at?: string }
export interface SankeyProps {
  nodes: SankeyNodeDef[]
  links: SankeyLinkDef[]
  /** Unit written after the value in labels, e.g. "MJ". */
  unit?: string
  /** Whose colour a ribbon takes. Default "target": a ribbon looks like what it becomes. */
  colorBy?: 'source' | 'target'
  width?: number
  height?: number
  title?: string
  /** Where labels go. "right" (default): beside each node, over the ribbons. "outer": first column to the left, last column to the right, middle columns above their node, so no text sits on a ribbon. */
  labels?: 'right' | 'outer'
}

/** Flows between stages, as ribbons whose thickness is the amount: where energy, money or material goes. Links can appear by step. */
export function Sankey(props: SankeyProps) {
  return <FitBox width={props.width} height={props.height}>{(w, h) => <SankeySvg {...props} width={w} height={h} />}</FitBox>
}

function SankeySvg(props: SankeyProps & { width: number; height: number }) {
  const uid = 'sk' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const outer = props.labels === 'outer'
  const pad = { l: outer ? 330 : 8, r: 330, t: outer ? 84 : 12, b: 12 }
  const layout = sankeyLayout(props.nodes, props.links, { width: props.width - pad.l - pad.r, height: props.height - pad.t - pad.b, nodeWidth: 30, gap: 34 })
  const colorOf = (id: string) => {
    const i = props.nodes.findIndex((n) => n.id === id)
    return paint(props.nodes[i]!.color, i)
  }
  const lastCol = Math.max(...layout.nodes.map((n) => n.column))
  // labels sit right of their node (left of it in the last column); spread so neighbours do not touch
  const labelY = new Map<string, number>()
  for (let c = 0; c <= lastCol; c++) {
    const col = layout.nodes.filter((n) => n.column === c).sort((a, b) => a.y - b.y)
    const ys = spreadLabels(col.map((n) => n.y + n.h / 2), 74, 30, layout.nodes.reduce((m, n) => Math.max(m, n.y + n.h), 0) - 10)
    col.forEach((n, i) => labelY.set(n.id, ys[i]!))
  }
  return (
    <svg className="sl-plot" width={props.width} height={props.height} viewBox={`0 0 ${props.width} ${props.height}`} role="img" aria-label={props.title ?? 'Flow diagram'}>
      <g transform={`translate(${pad.l} ${pad.t})`}>
        {layout.links.map((l) => (
          <Ribbon key={l.index} link={l} colour={colorOf(props.colorBy === 'source' ? l.from : l.to)} at={props.links[l.index]!.at} uid={uid} />
        ))}
        {layout.nodes.map((n) => {
          const left = outer && n.column === 0
          const above = outer && n.column > 0 && n.column < lastCol
          const x = left ? n.x - 18 : above ? n.x : n.x + n.w + 18
          const y = above ? n.y - 52 : labelY.get(n.id)!
          const anchor = left ? 'end' : 'start'
          return (
            <g key={n.id}>
              <rect className="sl-sk-node" x={n.x} y={n.y} width={n.w} height={Math.max(2, n.h)} fill={colorOf(n.id)} />
              <text className={outer ? 'sl-direct' : 'sl-direct sl-halo'} textAnchor={anchor} x={x} y={y - 16} dominantBaseline="central">{n.label}</text>
              <text className={outer ? 'sl-sk-value sl-num' : 'sl-sk-value sl-num sl-halo'} textAnchor={anchor} x={x} y={y + 18} dominantBaseline="central">
                {formatNumber(n.value, nodeValueStep(n.value))}
                {props.unit ? ` ${props.unit}` : ''}
              </text>
            </g>
          )
        })}
      </g>
    </svg>
  )
}

function Ribbon(props: { link: SankeyLink; colour: string; at?: string; uid: string }) {
  const p = useReached(props.at, 0, 1, { duration: 1, ease: 'power2.inOut' })
  const { link } = props
  const id = `${props.uid}-${link.index}`
  return (
    <g>
      <clipPath id={id}>
        <rect x={link.x0 - 1} y={0} width={(link.x1 - link.x0 + 2) * p} height={4000} />
      </clipPath>
      <path d={link.d} fill={props.colour} fillOpacity={0.38} clipPath={`url(#${id})`} opacity={clamp01(p * 6)} />
    </g>
  )
}
