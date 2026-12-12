import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { tally, validateMatrix, winners } from './matrix.ts'
import type { MatrixCell, MatrixRow } from './matrix.ts'
import { useInks } from './useInk.tsx'

export type { MatrixCell } from './matrix.ts'

export interface MatrixCriterion extends MatrixRow {
  /** Step at which the row appears. */
  at?: string
  /** Step at which the winner of the row stands out. Default: the same step as the row. */
  winAt?: string
}
export interface MatrixProps {
  /** The columns: 2 to 5 options. */
  options: string[]
  /** The rows: 1 to 8 criteria. Each has one `{ text, score }` per option; the score decides who wins, the text is what is written. */
  criteria: MatrixCriterion[]
  /** Step at which a last row appears: how many criteria each option wins, and the option with the most stands out. */
  tallyAt?: string
  /** Name of that row. Default `Wins`. */
  tallyLabel?: string
  width?: number
  height?: number
  title?: string
}

const HEAD = 84

export function Matrix(props: MatrixProps) {
  validateMatrix(props.options, props.criteria)
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: MatrixProps & { width: number; height: number }) {
  const { width: W, height: H, options, criteria } = props
  const labelW = Math.min(420, Math.max(200, Math.max(...criteria.map((c) => c.label.length)) * 18 + 32))
  const colW = (W - labelW) / options.length
  const rowsN = criteria.length + (props.tallyAt ? 1 : 0)
  const rowH = Math.min(124, (H - HEAD) / rowsN)
  if (rowH < 60) throw new Error(`<Matrix> ${rowsN} rows do not fit in ${Math.round(H)} px: rows would be ${Math.round(rowH)} px tall (needs 60). Use fewer criteria or more height.`)
  const widest = Math.max(...criteria.flatMap((c) => c.values.map((v) => v.text.length)), ...options.map((o) => o.length))
  if (widest * 15 + 24 > colW) throw new Error(`<Matrix> the longest text is ${widest} characters, wider than a column (${Math.round(colW)} px). Shorten it or use fewer options.`)
  const { probe, ink } = useInks(['var(--color-accent)'])
  const t = tally(options, criteria)
  const top = HEAD
  return (
    <div className="sl-mx" style={{ width: W, height: H }} role="table" aria-label={props.title ?? `${options.join(', ')} compared on ${criteria.map((c) => c.label).join(', ')}`}>
      {probe}
      {options.map((o, j) => <div key={o} className="sl-mx-head" style={{ left: labelW + j * colW, width: colW, top: 0, height: HEAD }}>{o}</div>)}
      {criteria.map((c, i) => <Row key={i} c={c} i={i} top={top + i * rowH} h={rowH} labelW={labelW} colW={colW} ink={ink[0]!} />)}
      {props.tallyAt && <Tally at={props.tallyAt} label={props.tallyLabel ?? 'Wins'} wins={t.wins} best={t.best} of={criteria.length} top={top + criteria.length * rowH} h={rowH} labelW={labelW} colW={colW} ink={ink[0]!} />}
    </div>
  )
}

function Row(props: { c: MatrixCriterion; i: number; top: number; h: number; labelW: number; colW: number; ink: string }) {
  const p = useReached(props.c.at, 0, 1, { duration: 0.6 })
  const w = useReached(props.c.winAt ?? props.c.at, 0, 1, { duration: 0.6 })
  const won = winners(props.c)
  return (
    <div style={{ opacity: clamp01(p * 2) }}>
      <div className="sl-mx-rule" style={{ top: props.top, left: 0, width: props.labelW + props.colW * props.c.values.length }} />
      <div className="sl-mx-label" style={{ top: props.top, height: props.h, width: props.labelW - 20 }}>{props.c.label}</div>
      {props.c.values.map((v, j) => (
        <Cell key={j} v={v} win={won.includes(j)} w={clamp01(w)} x={props.labelW + j * props.colW} y={props.top} cw={props.colW} h={props.h} ink={props.ink} />
      ))}
    </div>
  )
}

function Cell(props: { v: MatrixCell; win: boolean; w: number; x: number; y: number; cw: number; h: number; ink: string }) {
  const k = props.win ? props.w : 0
  return (
    <div className="sl-mx-cell" style={{ left: props.x + 6, top: props.y + 6, width: props.cw - 12, height: props.h - 12 }}>
      <div className="sl-mx-fill" style={{ opacity: k, transform: `scale(${0.94 + 0.06 * k})` }} />
      <span style={{ position: 'relative', color: k > 0.5 ? props.ink : 'var(--color-fg)', fontWeight: props.win && k > 0.5 ? 800 : 500 }}>{props.v.text}</span>
    </div>
  )
}

function Tally(props: { at: string; label: string; wins: number[]; best: number[]; of: number; top: number; h: number; labelW: number; colW: number; ink: string }) {
  const p = useReached(props.at, 0, 1, { duration: 0.6 })
  return (
    <div style={{ opacity: clamp01(p * 2) }}>
      <div className="sl-mx-rule sl-mx-rule-thick" style={{ top: props.top, left: 0, width: props.labelW + props.colW * props.wins.length }} />
      <div className="sl-mx-label sl-mx-tally" style={{ top: props.top, height: props.h, width: props.labelW - 20 }}>{props.label}</div>
      {props.wins.map((n, j) => {
        const best = props.best.includes(j)
        return (
          <div key={j} className="sl-mx-cell" style={{ left: props.labelW + j * props.colW + 6, top: props.top + 6, width: props.colW - 12, height: props.h - 12 }}>
            <div className="sl-mx-fill" style={{ opacity: best ? clamp01(p) : 0 }} />
            <span className="sl-mx-count" style={{ position: 'relative', color: best && p > 0.5 ? props.ink : 'var(--color-fg)' }}>{n}<small> of {props.of}</small></span>
          </div>
        )
      })}
    </div>
  )
}
