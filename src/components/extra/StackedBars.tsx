import { FitBox } from '../chart/FitBox.tsx'
import { paint } from '../chart/Plot.tsx'
import { axisTicks, clamp01, labelRoom, makeScale, niceDomain, spreadLabels } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { maxTotal, stackColumns } from './stack.ts'
import { useInks } from './useInk.tsx'

export interface StackedPart {
  /** Name of the part, written at the end of the last column. */
  label: string
  /** One value per category, 0 or more. */
  values: number[]
  /** Theme role, `series-N` or any CSS colour. Default: the next colour in the theme's fixed order. */
  color?: string
  /** Step at which the part grows in. */
  at?: string
}
export interface StackedBarsProps {
  /** One column each. */
  categories: string[]
  /** From the bottom up. */
  series: StackedPart[]
  /** Every column is scaled to 100: the picture shows shares, the numbers in the parts stay the original values. */
  percent?: boolean
  /** Axis title and unit, as in `Plot`. */
  y?: { label?: string; unit?: string; compact?: boolean; ticks?: number; decimals?: number }
  /** Write the value inside every part that is big enough. Default true. */
  numbers?: boolean
  /** Write the total above each column (not in percent mode). Default true. */
  totals?: boolean
  width?: number
  height?: number
  title?: string
}

export function StackedBars(props: StackedBarsProps) {
  if (props.series.length < 1 || props.series.length > 6) throw new Error(`<StackedBars> takes 1 to 6 parts, got ${props.series.length}. Fold the small ones into "Other".`)
  if (props.categories.length < 1) throw new Error('<StackedBars> needs at least one category')
  stackColumns(props.categories, props.series, props.percent) // checks the numbers
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function Body(props: StackedBarsProps & { width: number; height: number }) {
  const { width: W, height: H, categories, series } = props
  const percent = props.percent ?? false
  const cols = stackColumns(categories, series, percent)
  const colour = (s: StackedPart, i: number) => paint(s.color ?? `series-${(i % 6) + 1}`, i)
  const fills = series.map(colour)
  const { probe, ink } = useInks(fills)

  const yTitle = [props.y?.label, props.y?.unit && `(${props.y.unit})`].filter(Boolean).join(' ')
  const top = yTitle ? 64 : 40
  const bottom = 64
  const [d0, d1] = percent ? [0, 100] : niceDomain(0, maxTotal(cols), props.y?.ticks ?? 5)
  const ticks = axisTicks('linear', [d0, d1], percent ? 4 : (props.y?.ticks ?? 5), props.y?.compact ?? false)
  const left = Math.ceil(Math.max(...ticks.map((t) => t.label.length), 2) * 15.5 + 28)
  const right = Math.max(28, labelRoom(series.map((s) => s.label)))
  const w = W - left - right, h = H - top - bottom
  const sy = makeScale('linear', [d0, d1], [top + h, top])
  const band = w / cols.length
  const barW = Math.min(band * 0.62, 190)
  const x0 = (c: number) => left + band * (c + 0.5) - barW / 2

  // names at the end of the last column, at the middle of each part, pushed apart
  const lastCol = cols[cols.length - 1]!
  const wanted = lastCol.segments.map((s) => sy((s.from + s.to) / 2))
  const placed = spreadLabels(wanted, 40, top + 14, top + h - 8)
  const dec = props.y?.decimals ?? (series.every((s) => s.values.every(Number.isInteger)) ? 0 : 1)
  const text = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })
  // in percent mode the part says its share of the column; otherwise its own value
  const label = (v: number, c: number, s: number) => (percent ? `${Math.round(cols[c]!.segments[s]!.to - cols[c]!.segments[s]!.from)}%` : text(v))
  const showTotals = (props.totals ?? true) && !percent

  return (
    <div className="sl-sb" style={{ width: W, height: H, position: 'relative' }}>
      {probe}
      <svg className="sl-plot" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={props.title ?? 'Stacked bars'}>
        {ticks.map((t) => <line key={t.value} className="sl-grid-line" x1={left} x2={left + w} y1={sy(t.value)} y2={sy(t.value)} />)}
        <line className="sl-axis-line" x1={left} x2={left + w} y1={top + h} y2={top + h} />
        {ticks.map((t) => <text key={t.value} className="sl-tick" x={left - 16} y={sy(t.value)} textAnchor="end" dominantBaseline="central">{t.label}</text>)}
        {cols.map((c, i) => <text key={c.category} className="sl-tick sl-tick-band" x={left + band * (i + 0.5)} y={top + h + 40} textAnchor="middle" style={{ fill: 'var(--color-fg)' }}>{c.category}</text>)}
        {(yTitle || percent) && <text className="sl-axis-title" x={left} y={30}>{yTitle || 'Share of each column (%)'}</text>}
        {cols.map((c, ci) => (
          <g key={ci}>
            {c.segments.map((s, si) => (
              <Segment key={si} part={series[si]!} x={x0(ci)} width={barW} from={sy(s.from)} to={sy(s.to)} fill={fills[si]!} ink={ink[si]!} text={s.to - s.from > 0 ? label(s.value, ci, si) : ''} />
            ))}
            {showTotals && <Total x={left + band * (ci + 0.5)} y={sy(c.total) - 16} text={text(c.total)} />}
          </g>
        ))}
        {series.map((s, i) => <PartName key={i} part={s} fill={fills[i]!} x={x0(cols.length - 1) + barW + 24} y={placed[i]!} />)}
      </svg>
    </div>
  )
}

function Segment(props: { part: StackedPart; x: number; width: number; from: number; to: number; fill: string; ink: string; text: string }) {
  const p = useReached(props.part.at, 0, 1, { duration: 0.9, ease: 'power3.out' })
  const h = (props.from - props.to) * p - 2 // 2 px of surface between parts
  if (h <= 0.5) return null
  const y = props.from - 1 - h
  const fits = h >= 40 && props.text.length * 17 + 28 <= props.width
  return (
    <g>
      <rect x={props.x} y={y} width={props.width} height={h} fill={props.fill} />
      {fits && props.text && <text className="sl-value" x={props.x + props.width / 2} y={y + h / 2} textAnchor="middle" dominantBaseline="central" style={{ fill: props.ink }} opacity={clamp01((p - 0.8) * 5)}>{props.text}</text>}
    </g>
  )
}

function Total(props: { x: number; y: number; text: string }) {
  return <text className="sl-value" x={props.x} y={props.y} textAnchor="middle" dominantBaseline="auto">{props.text}</text>
}

function PartName(props: { part: StackedPart; fill: string; x: number; y: number }) {
  const p = useReached(props.part.at, 0, 1, { duration: 0.6 })
  return (
    <g opacity={clamp01((p - 0.3) * 2)}>
      <rect x={props.x} y={props.y - 9} width={18} height={18} fill={props.fill} />
      <text className="sl-direct" x={props.x + 32} y={props.y} dominantBaseline="central">{props.part.label}</text>
    </g>
  )
}
