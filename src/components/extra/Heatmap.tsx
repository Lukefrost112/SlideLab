import { useLayoutEffect, useRef, useState } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { formatNumber, clamp01 } from '../chart/scales.ts'
import { oneOf, pickByStep, useReached, useStepIds } from '../util.ts'
import { bestInk, binEdges, binOf, contrastRatio, heatDomain, parseRgb } from './heat.ts'
import type { Rgb } from './heat.ts'

export interface HeatmapProps {
  rows: string[]
  cols: string[]
  /** `values[row][col]`; `null` for "no data". */
  values: (number | null)[][]
  /** `sequential` (default): low to high, one hue. `diverging`: two hues round a middle value. */
  scale?: 'sequential' | 'diverging'
  /** Value range the colours cover. Default: the data's. Diverging: made symmetric about `mid`. */
  domain?: [number, number]
  /** The value of the middle colour of a diverging scale. Default 0. */
  mid?: number
  /** Written after the legend's numbers. */
  unit?: string
  decimals?: number
  /** Write the value in every cell. Default: when the cells are big enough. */
  numbers?: boolean
  /** Small heading above the row names / the column names. */
  rowTitle?: string
  colTitle?: string
  /** Step at which each row appears (one entry per row, `undefined` for "from the start"). */
  rowAt?: (string | undefined)[]
  /** Per step, the cells `[row, col]` to ring; a step without an entry keeps the last ring. */
  highlight?: Record<string, [number, number][]>
  width?: number
  height?: number
  title?: string
}

const BINS = 7
const INKS: { css: string; rgb: Rgb }[] = [
  { css: 'var(--color-fg)', rgb: [0, 0, 0] }, { css: 'var(--color-bg)', rgb: [255, 255, 255] }, { css: '#ffffff', rgb: [255, 255, 255] }, { css: '#000000', rgb: [0, 0, 0] },
]

export function Heatmap(props: HeatmapProps) {
  const { rows, cols, values } = props
  oneOf('Heatmap', 'scale', props.scale, ['sequential', 'diverging'] as const, 'sequential')
  if (rows.length === 0 || cols.length === 0) throw new Error('<Heatmap> needs at least one row and one column')
  if (values.length !== rows.length) throw new Error(`<Heatmap> has ${rows.length} rows but values has ${values.length} lines`)
  values.forEach((r, i) => { if (r.length !== cols.length) throw new Error(`<Heatmap> row "${rows[i]}" has ${r.length} values but there are ${cols.length} columns`) })
  if (props.rowAt && props.rowAt.length !== rows.length) throw new Error(`<Heatmap> rowAt has ${props.rowAt.length} entries for ${rows.length} rows`)
  heatDomain(values, { domain: props.domain, diverging: props.scale === 'diverging', mid: props.mid })
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

/** The ink that reads on each colour step, found by looking at the colours the theme really gives. */
function useInk(): { probe: React.RefObject<HTMLDivElement | null>; ink: string[] } {
  const probe = useRef<HTMLDivElement>(null)
  const [ink, setInk] = useState<string[]>(() => Array.from({ length: BINS }, () => 'var(--color-fg)'))
  useLayoutEffect(() => {
    const el = probe.current
    if (!el) return
    const read = (i: number) => parseRgb(getComputedStyle(el.children[i] as HTMLElement).backgroundColor)
    const fg = read(BINS), bg = read(BINS + 1)
    const inks = INKS.map((k, i) => ({ css: k.css, rgb: i === 0 ? (fg ?? k.rgb) : i === 1 ? (bg ?? k.rgb) : k.rgb }))
    const next = Array.from({ length: BINS }, (_, b) => {
      const fill = read(b)
      if (!fill) return 'var(--color-fg)'
      const theme = inks.slice(0, 2).find((k) => contrastRatio(fill, k.rgb) >= 4.6)
      return (theme ?? inks[bestInk(fill, inks.map((k) => k.rgb))]!).css
    })
    setInk((old) => (old.join() === next.join() ? old : next))
  })
  return { probe, ink }
}

function Body(props: HeatmapProps & { width: number; height: number }) {
  const { rows, cols, values } = props
  const diverging = props.scale === 'diverging'
  const dom = heatDomain(values, { domain: props.domain, diverging, mid: props.mid })
  const ramp = diverging ? 'div' : 'seq'
  const { probe, ink } = useInk()
  const step = useStep()
  const ids = useStepIds()
  const W = props.width, H = props.height
  const rowLabelW = Math.min(340, Math.max(120, Math.max(...rows.map((r) => r.length)) * 17 + 28))
  const topH = props.colTitle ? 96 : 56
  const legendH = 96
  const cellW = (W - rowLabelW) / cols.length
  const cellH = Math.min(132, (H - topH - legendH) / rows.length)
  const widest = Math.max(...cols.map((c) => c.length))
  if (widest * 16 + 12 > cellW) throw new Error(`<Heatmap> a column name is ${widest} characters, wider than a cell (${Math.round(cellW)} px). Shorten the names or use fewer columns.`)
  if (cellH < 40) throw new Error(`<Heatmap> ${rows.length} rows do not fit in ${H} px: cells would be ${Math.round(cellH)} px tall. Use fewer rows or more height.`)
  const showNumbers = props.numbers ?? (cellW >= 96 && cellH >= 50)
  const allInt = values.flat().every((v) => v === null || Number.isInteger(v))
  const dec = props.decimals ?? (allInt ? 0 : 1)
  const text = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '−')
  const ring = props.highlight ? pickByStep(props.highlight, ids, step.index) : []
  const hit = (r: number, c: number) => ring.some(([a, b]) => a === r && b === c)
  const gridH = cellH * rows.length
  const edges = binEdges(dom.lo, dom.hi, BINS)
  const legendText = (v: number) => formatNumber(v, Math.max(10 ** -dec, 1e-9)).replace(/^-/, '−')

  return (
    <div className="sl-hm" style={{ width: W, height: H }} role="img" aria-label={props.title ?? `Heat map of ${rows.length} rows by ${cols.length} columns`}>
      <div className="sl-hm-probe" ref={probe} aria-hidden>
        {Array.from({ length: BINS }, (_, b) => <i key={b} style={{ background: `var(--${ramp}-${b + 1})` }} />)}
        <i style={{ background: 'var(--color-fg)' }} />
        <i style={{ background: 'var(--color-bg)' }} />
      </div>
      {props.rowTitle && <div className="sl-hm-title" style={{ left: 0, top: topH - 40, width: rowLabelW - 16 }}>{props.rowTitle}</div>}
      {props.colTitle && <div className="sl-hm-title" style={{ left: rowLabelW, top: 0 }}>{props.colTitle}</div>}
      {cols.map((c, j) => <div key={c} className="sl-hm-col" style={{ left: rowLabelW + j * cellW, top: topH - 44, width: cellW }}>{c}</div>)}
      {rows.map((r, i) => <RowLabel key={r} text={r} at={props.rowAt?.[i]} top={topH + i * cellH} h={cellH} w={rowLabelW - 20} />)}
      {rows.map((_, i) => cols.map((_, j) => {
        const v = values[i]![j]!
        return (
          <Cell
            key={`${i}-${j}`} at={props.rowAt?.[i]} delay={j / cols.length}
            x={rowLabelW + j * cellW} y={topH + i * cellH} w={cellW} h={cellH}
            bin={v === null ? null : binOf(v, dom.lo, dom.hi, BINS)} ramp={ramp}
            ink={v === null ? 'var(--color-muted)' : ink[binOf(v, dom.lo, dom.hi, BINS)]!}
            text={v === null ? '–' : showNumbers ? text(v) : ''} lit={hit(i, j)}
          />
        )
      }))}
      <div className="sl-hm-legend" style={{ left: rowLabelW, top: topH + gridH + 28 }}>
        <span className="sl-num">{legendText(edges[0]!)}</span>
        <span className="sl-hm-ramp">{Array.from({ length: BINS }, (_, b) => <i key={b} style={{ background: `var(--${ramp}-${b + 1})` }} />)}</span>
        <span className="sl-num">{legendText(edges[BINS]!)}</span>
        {props.unit && <span className="sl-hm-unit">{props.unit}</span>}
        {values.flat().some((v) => v === null) && <span className="sl-hm-nodata"><i />No data</span>}
      </div>
    </div>
  )
}

function RowLabel(props: { text: string; at?: string; top: number; h: number; w: number }) {
  const p = useReached(props.at, 0, 1, { duration: 0.5 })
  return <div className="sl-hm-row" style={{ top: props.top, height: props.h, width: props.w, opacity: p }}>{props.text}</div>
}

function Cell(props: { at?: string; delay: number; x: number; y: number; w: number; h: number; bin: number | null; ramp: string; ink: string; text: string; lit: boolean }) {
  const p = useReached(props.at, 0, 1, { duration: 0.7 })
  const k = clamp01(p * 1.6 - props.delay * 0.6)
  return (
    <div
      className={'sl-hm-cell' + (props.lit ? ' sl-hm-lit' : '') + (props.bin === null ? ' sl-hm-empty' : '')}
      style={{
        left: props.x + 1, top: props.y + 1, width: props.w - 2, height: props.h - 2, opacity: k,
        background: props.bin === null ? undefined : `var(--${props.ramp}-${props.bin + 1})`, color: props.ink,
      }}
    >
      {props.text}
    </div>
  )
}
