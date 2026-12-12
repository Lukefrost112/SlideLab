import type { ReactNode } from 'react'
import { useStep } from '../core/steps.ts'
import { cx } from './util.ts'

export interface Column {
  key: string
  label: string
  align?: 'left' | 'right' | 'center'
  /** Digits after the point for numbers in this column. Numbers align right with tabular figures. */
  decimals?: number
  unit?: string
  format?: (value: unknown, row: Row) => ReactNode
}
export type Row = Record<string, unknown>
export interface CellHighlight {
  at: string
  until?: string
  rows?: number[]
  cols?: string[]
  cells?: [row: number, col: string][]
}
export interface TableProps {
  columns: Column[]
  rows: Row[]
  /** Cells to light up from a step on. Rows outside the highlight recede while any row highlight is on. */
  highlight?: CellHighlight[]
  size?: 'body' | 'small'
  caption?: string
}

function cellText(col: Column, row: Row): ReactNode {
  const v = row[col.key]
  if (col.format) return col.format(v, row)
  if (typeof v === 'number') return v.toLocaleString('en-US', { minimumFractionDigits: col.decimals ?? 0, maximumFractionDigits: col.decimals ?? (Number.isInteger(v) ? 0 : 2) })
  return v === undefined || v === null ? '' : (v as ReactNode)
}

/** A table whose numbers line up. Highlights come in by step. */
export function Table(props: TableProps) {
  const step = useStep()
  const active = (props.highlight ?? []).filter((h) => step.reached(h.at) && !(h.until && step.reached(h.until)))
  const rowFocus = active.some((h) => h.rows)
  const rowHit = (r: number) => active.some((h) => h.rows?.includes(r))
  const cellHit = (r: number, key: string) =>
    active.some((h) => h.rows?.includes(r) || h.cols?.includes(key) || h.cells?.some(([cr, ck]) => cr === r && ck === key))
  const alignOf = (c: Column) => c.align ?? (typeof props.rows[0]?.[c.key] === 'number' ? 'right' : 'left')
  return (
    <table className={cx('sl-table', props.size === 'small' && 'sl-table-small')}>
      {props.caption && <caption>{props.caption}</caption>}
      <thead>
        <tr>
          {props.columns.map((c) => (
            <th key={c.key} style={{ textAlign: alignOf(c) }} className={cx(active.some((h) => h.cols?.includes(c.key)) && 'hit')}>
              {c.label}
              {c.unit && <span className="sl-table-unit"> {c.unit}</span>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.rows.map((row, r) => (
          <tr key={r} className={cx(rowFocus && !rowHit(r) && 'recede')}>
            {props.columns.map((c, ci) => (
              <td key={c.key} style={{ textAlign: alignOf(c) }} className={cx(typeof row[c.key] === 'number' && 'sl-num', cellHit(r, c.key) && 'hit', ci === 0 && 'first')}>
                {cellText(c, row)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** People or any list of things with a few named columns (name, role, ID). Bigger and calmer than Table. */
export function PeopleTable(props: { people: Row[]; columns?: { key: string; label: string }[]; size?: 'large' | 'medium' }) {
  const columns = props.columns ?? Object.keys(props.people[0] ?? {}).map((k) => ({ key: k, label: k.charAt(0).toUpperCase() + k.slice(1) }))
  return (
    <table className={cx('sl-people', props.size === 'medium' && 'sl-people-medium')}>
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c.key}>{c.label}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {props.people.map((p, i) => (
          <tr key={i}>
            {columns.map((c, ci) => (
              <td key={c.key} className={cx(ci === 0 && 'first', /^[\d\s-]+$/.test(String(p[c.key] ?? '')) && 'sl-num')}>
                {p[c.key] as ReactNode}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
