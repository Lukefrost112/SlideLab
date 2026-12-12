import { Children, cloneElement, createContext, isValidElement, useContext, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { oneOf, pickByStep, useByStep, useReached, useStepIds } from '../util.ts'
import { axisTicks, clamp01, makeScale, niceDomain, spreadLabels } from './scales.ts'
import type { Scale, ScaleKind } from './scales.ts'

// ---- types ----

export type XValue = number | string | Date
export type Pt = [x: XValue, y: number]
export type PtSize = [x: XValue, y: number, size: number]
type ByStep<T> = T | Record<string, T>

export interface AxisProps {
  /** [min, max]; or one per step: { start: [0, 10], zoom: [0, 4] }; it moves smoothly. Default: fits the data. */
  domain?: [number, number] | Record<string, [number, number]>
  scale?: 'linear' | 'log' | 'time' | 'band'
  /** Axis title. */
  label?: string
  unit?: string
  /** About how many ticks. */
  ticks?: number
  /** 1200000 -> 1.2M */
  compact?: boolean
  format?: (v: number) => string
  /** Light grid lines across the plot. Default: on for y, off for x. */
  grid?: boolean
}

export interface PlotProps {
  x?: AxisProps
  y?: AxisProps
  /** Size in stage pixels. Left out, the plot fills the space it is given (the rest of the slide, or its grid cell). */
  width?: number
  height?: number
  /** One sentence for screen readers: what the chart shows. */
  title?: string
  children?: ReactNode
}

interface Geometry {
  width: number
  height: number
  left: number
  top: number
  w: number
  h: number
  sx: Scale | null
  sy: Scale
  bands: string[]
  bandW: number
  barUnit: number
  uid: string
  labelDy: Record<number, number>
}
const Ctx = createContext<Geometry | null>(null)
function usePlot(who: string): Geometry {
  const g = useContext(Ctx)
  if (!g) throw new Error(`<${who}> must be inside <Plot>`)
  return g
}

// ---- helpers ----

const NAMED = new Set(['accent', 'accent-2', 'positive', 'warning', 'danger', 'muted', 'fg'])
/** A series colour: a theme role name, series-N, or any CSS colour. */
export function paint(c: string | undefined, index: number): string {
  if (c === undefined) return `var(--series-${(index % 6) + 1})`
  if (NAMED.has(c)) return `var(--color-${c})`
  return /^series-\d$/.test(c) ? `var(--${c})` : c
}

function xNum(v: XValue, kind: string): number {
  if (typeof v === 'number') return v
  if (v instanceof Date) return v.getTime()
  const t = kind === 'time' ? Date.parse(v) : Number(v)
  if (Number.isNaN(t)) throw new Error(`Plot: x value "${v}" is not a number${kind === 'time' ? ' or a date' : ''}. For text categories, use Bars.`)
  return t
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Date)
const allVariants = <T,>(d: ByStep<T[]>): T[][] => (isRecord(d) ? (Object.values(d) as T[][]) : [d as T[]])

type SeriesKind = 'Line' | 'Area' | 'Bars' | 'Points'
const SERIES = new Set<string>(['Line', 'Area', 'Bars', 'Points'])
const kindOf = (el: ReactElement): string | undefined => (el.type as { plotKind?: string }).plotKind

function seriesData(el: ReactElement): ByStep<unknown[]> | undefined {
  return (el.props as { data?: ByStep<unknown[]> }).data
}

// ---- Plot ----

export function Plot(props: PlotProps) {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<{ w: number; h: number } | null>(null)
  const fixed = props.width !== undefined && props.height !== undefined
  useLayoutEffect(() => {
    if (fixed || !box.current) return
    const el = box.current
    const measure = () => setFit((f) => (f && f.w === el.clientWidth && f.h === el.clientHeight ? f : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixed])
  if (fixed) return <PlotSvg {...props} width={props.width!} height={props.height!} />
  return (
    <div ref={box} className="sl-plot-box" style={{ width: props.width, height: props.height }}>
      {fit && fit.w > 0 && fit.h > 0 && <PlotSvg {...props} width={props.width ?? fit.w} height={props.height ?? fit.h} />}
    </div>
  )
}

function PlotSvg(props: PlotProps & { width: number; height: number }) {
  const step = useStep()
  const ids = useStepIds()
  const uid = 'pl' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const { width, height } = props
  const xa = props.x ?? {}
  const ya = props.y ?? {}
  const kids = Children.toArray(props.children).filter(isValidElement) as ReactElement[]
  const series = kids.filter((k) => SERIES.has(kindOf(k) ?? ''))

  // categories (band axis) and extents over every step's data, so axes stay put unless a domain says otherwise
  const bands: string[] = []
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity
  const hasBars = series.some((k) => kindOf(k) === 'Bars')
  const isText = (p: unknown) => typeof (Array.isArray(p) ? p[0] : (p as { x: XValue }).x) === 'string'
  const textBars = series.some((k) => kindOf(k) === 'Bars' && allVariants(seriesData(k) ?? []).some((d) => d.some(isText)))
  const xKind: ScaleKind = xa.scale ?? (textBars ? 'band' : 'linear')
  const yKind = oneOf<'linear' | 'log' | 'time'>('Plot', 'y.scale', ya.scale as 'linear' | 'log' | 'time' | undefined, ['linear', 'log', 'time'], 'linear')
  for (const k of series) {
    for (const variant of allVariants(seriesData(k) ?? [])) {
      for (const p of variant) {
        const [x, y] = Array.isArray(p) ? [p[0] as XValue, p[1] as number] : [(p as { x: XValue }).x, (p as { y: number }).y]
        if (xKind === 'band') {
          if (!bands.includes(String(x))) bands.push(String(x))
        } else {
          const n = xNum(x, xKind)
          xMin = Math.min(xMin, n); xMax = Math.max(xMax, n)
        }
        yMin = Math.min(yMin, y); yMax = Math.max(yMax, y)
        if (kindOf(k) === 'Bars' && yKind !== 'log') { yMin = Math.min(yMin, 0); yMax = Math.max(yMax, 0) }
      }
    }
  }
  for (const k of kids) {
    const p = k.props as { y?: number | [number, number]; x?: number | [number, number] }
    if (kindOf(k) === 'Rule' || kindOf(k) === 'Band') {
      for (const v of [p.y].flat()) if (typeof v === 'number') { yMin = Math.min(yMin, v); yMax = Math.max(yMax, v) }
      if (xKind !== 'band') for (const v of [p.x].flat()) if (typeof v === 'number') { xMin = Math.min(xMin, v); xMax = Math.max(xMax, v) }
    }
  }
  if (!Number.isFinite(yMin)) { yMin = 0; yMax = 1 }
  if (!Number.isFinite(xMin)) { xMin = 0; xMax = 1 }

  const autoY: [number, number] = yKind === 'log' ? [Math.pow(10, Math.floor(Math.log10(yMin))), Math.pow(10, Math.ceil(Math.log10(yMax)))] : niceDomain(yMin, yMax, 5)
  const autoX: [number, number] = xKind === 'time' || xKind === 'band' ? [xMin, xMax] : niceDomain(xMin, xMax, 8)
  const yDomain = useDomain(ya.domain, autoY)
  const xDomain = useDomain(xa.domain, autoX)

  // margins from what has to fit
  const yTicks = axisTicks(yKind, yDomain, ya.ticks ?? 5, ya.compact ?? false, ya.format)
  const tickW = Math.max(...yTicks.map((t) => t.label.length), 2) * 15.5
  const labelled = series.filter((k) => kindOf(k) === 'Line' && (k.props as { label?: string }).label)
  const labelRoom = labelled.length ? Math.min(380, Math.max(...labelled.map((k) => String((k.props as { label?: string }).label).length)) * 16.5 + 40) : 0
  const left = Math.ceil(tickW + 28)
  const top = ya.label || ya.unit ? 64 : 24
  const right = Math.max(28, labelRoom)
  const bottom = 56 + (xa.label || xa.unit ? 44 : 0)
  const w = width - left - right
  const h = height - top - bottom

  const sy = makeScale(yKind, yDomain, [top + h, top])
  const sx = xKind === 'band' ? null : makeScale(xKind, xDomain, [left, left + w])
  const bandW = bands.length ? w / bands.length : 0

  // bar width on continuous axes: 70% of the smallest gap between bars
  let barUnit = bandW
  if (sx && hasBars) {
    const xs = [...new Set(series.filter((k) => kindOf(k) === 'Bars').flatMap((k) => allVariants(seriesData(k) ?? []).flat().map((p) => xNum(Array.isArray(p) ? p[0] : (p as { x: XValue }).x, xKind))))].sort((a, b) => a - b)
    let gap = w
    for (let i = 1; i < xs.length; i++) gap = Math.min(gap, Math.abs(sx(xs[i]!) - sx(xs[i - 1]!)))
    barUnit = gap
  }

  // direct labels at line ends, pushed apart; each Line adds the offset to its own end y
  const labelDy: Record<number, number> = {}
  if (labelled.length) {
    const wanted: number[] = []
    const which: number[] = []
    series.forEach((k, i) => {
      if (kindOf(k) !== 'Line' || !(k.props as { label?: string }).label) return
      const pts = pickByStep(isRecord(seriesData(k)) ? (seriesData(k) as Record<string, unknown[]>) : { _: seriesData(k) as unknown[] }, isRecord(seriesData(k)) ? ids : ['_'], isRecord(seriesData(k)) ? step.index : 0) as Pt[]
      const last = pts.at(-1)
      if (last) { wanted.push(sy(last[1])); which.push(i) }
    })
    const placed = spreadLabels(wanted, 36, top + 14, top + h - 8)
    which.forEach((i, n) => { labelDy[i] = placed[n]! - wanted[n]! })
  }

  const geo: Geometry = { width, height, left, top, w, h, sx, sy, bands, bandW, barUnit, uid, labelDy }
  const xTicks = xKind === 'band' ? [] : axisTicks(xKind as 'linear', xDomain, xa.ticks ?? (xKind === 'time' ? 6 : 8), xa.compact ?? false, xa.format)
  const gridY = ya.grid ?? true
  const gridX = xa.grid ?? false
  const yTitle = [ya.label, ya.unit && `(${ya.unit})`].filter(Boolean).join(' ')
  const xTitle = [xa.label, xa.unit && `(${xa.unit})`].filter(Boolean).join(' ')

  // series get their colour by position: the first series is series-1, and so on
  let n = 0
  const placed = kids.map((k, i) => ({ k, kind: kindOf(k) ?? '', el: <g key={i}>{SERIES.has(kindOf(k) ?? '') ? cloneElement(k, { _index: n++, _slot: i } as object) : k}</g> }))
  const under = placed.filter((e) => e.kind === 'Band').map((e) => e.el)
  const data = placed.filter((e) => SERIES.has(e.kind)).map((e) => e.el)
  const marks = placed.filter((e) => e.kind !== 'Band' && !SERIES.has(e.kind)).map((e) => e.el)

  return (
    <Ctx.Provider value={geo}>
      <svg className="sl-plot" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={props.title ?? 'Chart'}>
        <defs>
          <clipPath id={`${uid}-clip`}>
            <rect x={left - 2} y={top - 12} width={width - left + 2} height={h + 12 + 2} />
          </clipPath>
        </defs>
        {gridY && yTicks.map((t) => <line key={t.value} className="sl-grid-line" x1={left} x2={left + w} y1={sy(t.value)} y2={sy(t.value)} />)}
        {gridX && sx && xTicks.map((t) => <line key={t.value} className="sl-grid-line" x1={sx(t.value)} x2={sx(t.value)} y1={top} y2={top + h} />)}
        {under}
        <line className="sl-axis-line" x1={left} x2={left + w} y1={top + h} y2={top + h} />
        {yTicks.map((t) => (
          <text key={t.value} className="sl-tick" x={left - 16} y={sy(t.value)} textAnchor="end" dominantBaseline="central">{t.label}</text>
        ))}
        {sx && xTicks.map((t) => (
          <text key={t.value} className="sl-tick" x={sx(t.value)} y={top + h + 38} textAnchor="middle">{t.label}</text>
        ))}
        {!sx && bands.map((b, i) => (
          <text key={b} className="sl-tick sl-tick-band" x={left + bandW * (i + 0.5)} y={top + h + 38} textAnchor="middle">{b}</text>
        ))}
        {yTitle && <text className="sl-axis-title" x={left} y={30}>{yTitle}</text>}
        {xTitle && <text className="sl-axis-title" x={left + w} y={height - 10} textAnchor="end">{xTitle}</text>}
        <g clipPath={`url(#${uid}-clip)`}>{data}</g>
        {marks}
      </svg>
    </Ctx.Provider>
  )
}

function useDomain(d: AxisProps['domain'], auto: [number, number]): [number, number] {
  const map = isRecord(d) ? (d as Record<string, [number, number]>) : { _: (d as [number, number] | undefined) ?? auto }
  const step = useStep()
  const ids = useStepIds()
  const target = isRecord(d) ? pickByStep(map, ids, step.index) : map._!
  // `useByStep` needs a step map keyed by real step ids
  const moving = useByStep({ [step.id]: target }, { duration: 0.9 })
  return moving as [number, number]
}

// ---- position helpers shared by the children ----

function xAt(g: Geometry, v: XValue, kind?: string): number {
  if (!g.sx) {
    const i = g.bands.indexOf(String(v))
    if (i < 0) throw new Error(`Plot: "${String(v)}" is not one of the categories: ${g.bands.join(', ')}`)
    return g.left + g.bandW * (i + 0.5)
  }
  return g.sx(xNum(v, kind ?? g.sx.kind))
}

function useSeriesData<T>(data: ByStep<T[]>): T[] {
  const step = useStep()
  const ids = useStepIds()
  if (!isRecord(data)) return data as T[]
  const target = pickByStep(data as Record<string, T[]>, ids, step.index)
  // numbers move smoothly when the number of points is unchanged; otherwise the new data switches in
  const flat = target.map((p) => (Array.isArray(p) ? p.map((v) => (v instanceof Date ? v.getTime() : v)) : [p])) as (number | string)[][]
  const numeric = flat.every((r) => r.every((v) => typeof v === 'number'))
  const moved = useByStep({ [step.id]: numeric ? flat.flat() : [] } as Record<string, number[]>, { duration: 0.9 })
  if (!numeric || moved.length !== flat.flat().length) return target
  const cols = flat[0]?.length ?? 0
  return target.map((p, i) => (Array.isArray(p) ? (moved.slice(i * cols, i * cols + cols) as unknown as T) : p))
}

interface SeriesCommon { _index?: number; _slot?: number; color?: string; at?: string; until?: string }

// ---- Line ----

export interface LineProps extends SeriesCommon {
  data: ByStep<Pt[]>
  /** Direct label at the end of the line. */
  label?: string
  dashed?: boolean
  /** Dot at the last point. Default true. */
  endDot?: boolean
  /** Dots on every point. */
  markers?: boolean
}
export function Line(props: LineProps) {
  const g = usePlot('Line')
  const data = useSeriesData(props.data)
  const p = useReached(props.at, 0, 1, { duration: 1.1, ease: 'power2.inOut' })
  const colour = paint(props.color, props._index ?? 0)
  const pts = data.map(([x, y]) => [xAt(g, x), g.sy(y)] as const)
  if (pts.length === 0) return null
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')
  const last = pts.at(-1)!
  const dy = g.labelDy[props._slot ?? -1] ?? 0
  return (
    <g className="sl-series" data-series={props.label}>
      <path d={d} pathLength={1} className="sl-line" stroke={colour} strokeDasharray={props.dashed ? '0.012 0.012' : '1'} strokeDashoffset={props.dashed ? 0 : 1 - p} opacity={props.dashed ? clamp01(p * 3) : 1} />
      {props.markers && pts.map(([x, y], i) => <circle key={i} className="sl-dot" cx={x} cy={y} r={8} fill={colour} opacity={p >= 1 ? 1 : 0} />)}
      {(props.endDot ?? true) && <circle className="sl-dot" cx={last[0]} cy={last[1]} r={10} fill={colour} opacity={clamp01((p - 0.92) * 12)} />}
      {props.label && (
        <text className="sl-direct" x={last[0] + 24} y={last[1] + dy} dominantBaseline="central" opacity={clamp01((p - 0.85) * 7)}>
          {props.label}
        </text>
      )}
    </g>
  )
}
Line.plotKind = 'Line' satisfies SeriesKind

// ---- Area ----

export interface AreaProps extends SeriesCommon {
  data: ByStep<Pt[]>
  /** Value the area fills down to. Default: the bottom of the plot. */
  base?: number
  label?: string
}
export function Area(props: AreaProps) {
  const g = usePlot('Area')
  const data = useSeriesData(props.data)
  const p = useReached(props.at, 0, 1, { duration: 1.1, ease: 'power2.inOut' })
  const colour = paint(props.color, props._index ?? 0)
  const pts = data.map(([x, y]) => [xAt(g, x), g.sy(y)] as const)
  if (pts.length === 0) return null
  const baseY = props.base === undefined ? g.top + g.h : g.sy(props.base)
  const top = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('')
  const area = `${top}L${pts.at(-1)![0].toFixed(2)} ${baseY}L${pts[0]![0].toFixed(2)} ${baseY}Z`
  const clip = `${g.uid}-area-${props._slot}`
  const x0 = pts[0]![0], x1 = pts.at(-1)![0]
  return (
    <g className="sl-series">
      <clipPath id={clip}><rect x={x0 - 2} y={g.top - 12} width={(x1 - x0 + 4) * p} height={g.h + 24} /></clipPath>
      <path d={area} fill={colour} fillOpacity={0.22} clipPath={`url(#${clip})`} />
      <path d={top} className="sl-line" stroke={colour} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
    </g>
  )
}
Area.plotKind = 'Area' satisfies SeriesKind

// ---- Bars ----

export type Bar = { x: XValue; y: number } | [XValue, number]
export interface BarsProps extends SeriesCommon {
  data: ByStep<Bar[]>
  /** Show the value above each bar: true for all, or a list of bar positions (0-based). */
  values?: boolean | number[]
  decimals?: number
  /** Colour one bar differently: { 2: 'accent' }. */
  highlight?: Record<number, string>
  label?: string
}
export function Bars(props: BarsProps) {
  const g = usePlot('Bars')
  const data = useSeriesData(props.data as ByStep<Bar[]>)
  const p = useReached(props.at, 0, 1, { duration: 0.9, ease: 'power3.out' })
  const colour = paint(props.color, props._index ?? 0)
  const bars = data.map((b) => (Array.isArray(b) ? { x: b[0], y: b[1] } : b))
  const width = Math.max(6, g.barUnit * 0.62)
  const baseline = g.sy.kind === 'log' ? g.top + g.h : g.sy(0)
  return (
    <g className="sl-series" data-series={props.label}>
      {bars.map((b, i) => {
        const cx = xAt(g, b.x)
        const stagger = clamp01(p * (1 + 0.5) - (i / Math.max(1, bars.length)) * 0.5)
        const y = g.sy(b.y)
        const hgt = (baseline - y) * stagger
        const c = props.highlight?.[i] ? paint(props.highlight[i], 0) : colour
        const showValue = props.values === true || (Array.isArray(props.values) && props.values.includes(i))
        return (
          <g key={i}>
            <rect className="sl-bar" x={cx - width / 2} y={hgt >= 0 ? baseline - hgt : baseline} width={width} height={Math.abs(hgt)} fill={c} />
            {showValue && (
              <text className="sl-value" x={cx} y={(hgt >= 0 ? baseline - hgt : baseline - hgt) - 14} textAnchor="middle" opacity={clamp01((stagger - 0.9) * 10)}>
                {b.y.toLocaleString('en-US', { minimumFractionDigits: props.decimals ?? 0, maximumFractionDigits: props.decimals ?? (Number.isInteger(b.y) ? 0 : 1) })}
              </text>
            )}
          </g>
        )
      })}
    </g>
  )
}
Bars.plotKind = 'Bars' satisfies SeriesKind

// ---- Points ----

export interface PointsProps extends SeriesCommon {
  data: ByStep<(Pt | PtSize)[]>
  /** Radius in pixels, or the biggest radius when points carry a third value. */
  size?: number
  label?: string
  /** Text next to each point, from the same index. */
  names?: string[]
}
export function Points(props: PointsProps) {
  const g = usePlot('Points')
  const data = useSeriesData(props.data)
  const p = useReached(props.at, 0, 1, { duration: 0.8, ease: 'back.out(1.7)' })
  const colour = paint(props.color, props._index ?? 0)
  const r0 = props.size ?? 12
  const sizes = data.map((d) => (d.length === 3 ? (d as PtSize)[2] : 1))
  const maxS = Math.max(...sizes, 1)
  return (
    <g className="sl-series" data-series={props.label}>
      {data.map((d, i) => {
        const r = (d.length === 3 ? r0 * Math.sqrt(sizes[i]! / maxS) * 1.8 : r0) * clamp01(p * 1.4 - (i / data.length) * 0.4)
        const x = xAt(g, d[0]), y = g.sy(d[1])
        return (
          <g key={i}>
            <circle className="sl-point" cx={x} cy={y} r={Math.max(0, r)} fill={colour} fillOpacity={0.9} />
            {props.names?.[i] && <text className="sl-direct" x={x + r + 10} y={y} dominantBaseline="central" opacity={clamp01((p - 0.8) * 5)}>{props.names[i]}</text>}
          </g>
        )
      })}
      {props.label && data.length > 0 && (
        <text className="sl-direct" x={xAt(g, data.at(-1)![0]) + 24} y={g.sy(data.at(-1)![1]) - 24} opacity={clamp01((p - 0.8) * 5)}>{props.label}</text>
      )}
    </g>
  )
}
Points.plotKind = 'Points' satisfies SeriesKind

// ---- Rule, Band, Note ----

export interface RuleProps { x?: XValue; y?: number; label?: string; dashed?: boolean; color?: string; at?: string }
/** A reference line across the plot: a target, a limit, a threshold. */
export function Rule(props: RuleProps) {
  const g = usePlot('Rule')
  const p = useReached(props.at, 0, 1, { duration: 0.6 })
  const colour = props.color ? paint(props.color, 0) : 'var(--color-fg)'
  if ((props.x === undefined) === (props.y === undefined)) throw new Error('<Rule> takes exactly one of x or y')
  if (props.y !== undefined) {
    const y = g.sy(props.y)
    return (
      <g opacity={p}>
        <line className="sl-rule" x1={g.left} x2={g.left + g.w} y1={y} y2={y} stroke={colour} strokeDasharray={props.dashed === false ? undefined : '14 10'} />
        {props.label && <text className="sl-note-text sl-halo" x={g.left + g.w - 8} y={y - 14} textAnchor="end">{props.label}</text>}
      </g>
    )
  }
  const x = xAt(g, props.x!)
  return (
    <g opacity={p}>
      <line className="sl-rule" x1={x} x2={x} y1={g.top} y2={g.top + g.h} stroke={colour} strokeDasharray={props.dashed === false ? undefined : '14 10'} />
      {props.label && <text className="sl-note-text sl-halo" x={x + 12} y={g.top + 28}>{props.label}</text>}
    </g>
  )
}
Rule.plotKind = 'Rule'

export interface BandProps { x?: [XValue, XValue]; y?: [number, number]; label?: string; color?: string; at?: string }
/** A shaded range behind the data: a safe zone, a period. */
export function Band(props: BandProps) {
  const g = usePlot('Band')
  const p = useReached(props.at, 0, 1, { duration: 0.6 })
  if ((props.x === undefined) === (props.y === undefined)) throw new Error('<Band> takes exactly one of x or y')
  const colour = props.color ? paint(props.color, 0) : 'var(--color-fg)'
  let rect: { x: number; y: number; w: number; h: number }
  if (props.y) {
    const [a, b] = props.y.map((v) => g.sy(v)) as [number, number]
    rect = { x: g.left, y: Math.min(a, b), w: g.w, h: Math.abs(a - b) }
  } else {
    const [a, b] = props.x!.map((v) => xAt(g, v)) as [number, number]
    rect = { x: Math.min(a, b), y: g.top, w: Math.abs(a - b), h: g.h }
  }
  return (
    <g opacity={p}>
      <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} fill={colour} fillOpacity={0.09} />
      {props.label && <text className="sl-band-label" x={rect.x + 16} y={rect.y + 34}>{props.label}</text>}
    </g>
  )
}
Band.plotKind = 'Band'

export interface NoteProps { x: XValue; y: number; children: ReactNode; dx?: number; dy?: number; at?: string; anchor?: 'start' | 'end' | 'middle' }
/** A remark pinned to a point, with a leader line. */
export function Note(props: NoteProps) {
  const g = usePlot('Note')
  const p = useReached(props.at, 0, 1, { duration: 0.5 })
  const x = xAt(g, props.x), y = g.sy(props.y)
  const dx = props.dx ?? 40, dy = props.dy ?? -70
  const anchor = props.anchor ?? (dx < 0 ? 'end' : 'start')
  return (
    <g opacity={p}>
      <circle cx={x} cy={y} r={7} fill="none" stroke="var(--color-fg)" strokeWidth={3} />
      <line className="sl-leader" x1={x + Math.sign(dx || 1) * 7} y1={y + Math.sign(dy || -1) * 6} x2={x + dx - Math.sign(dx || 1) * 8} y2={y + dy} />
      <text className="sl-note-text sl-halo" x={x + dx} y={y + dy} textAnchor={anchor} dominantBaseline={dy < 0 ? 'auto' : 'hanging'}>{String(props.children)}</text>
    </g>
  )
}
Note.plotKind = 'Note'
