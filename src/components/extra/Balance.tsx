import { Line, paint, Plot, usePlot, xAt } from '../chart/Plot.tsx'
import type { AxisProps, Geometry } from '../chart/Plot.tsx'
import { clamp01 } from '../chart/scales.ts'
import { useReached } from '../util.ts'
import { crossings, regions, sharedGrid, validateCurve, valueAt } from './balance.ts'
import type { Crossing, Pt, Region } from './balance.ts'

export interface BalanceCurve {
  /** Written at the end of the curve. */
  label: string
  /** `[x, y]` points, x going up. The curve is straight between them. */
  points: [number, number][]
  /** Theme role, `series-N` or any CSS colour. Default `series-1` for the first, `series-2` for the second. */
  color?: string
  /** Step at which the curve is drawn. */
  at?: string
}
export interface BalanceProps {
  a: BalanceCurve
  b: BalanceCurve
  x?: AxisProps
  y?: AxisProps
  /** Step at which the stretches between the crossings are shaded, each in the colour of the curve that is on top. */
  shade?: string
  /** Words for the shaded stretches, `[where a is on top, where b is on top]`; written in a stretch that is big enough to hold them. */
  winLabels?: [string, string]
  /** Step at which the crossings are marked. */
  mark?: string
  /** Text for a crossing. Default: its x value with the axis unit. */
  crossLabel?: (c: { x: number; y: number }) => string
  width?: number
  height?: number
  title?: string
}

const num = (v: number) => String(Number(v.toPrecision(3)))

export function Balance(props: BalanceProps) {
  validateCurve(props.a.label, props.a.points)
  validateCurve(props.b.label, props.b.points)
  regions(props.a.points, props.b.points) // refuses curves that share no range
  return (
    <Plot x={props.x} y={props.y} width={props.width} height={props.height} title={props.title ?? `${props.a.label} against ${props.b.label}`}>
      <Shade a={props.a.points} b={props.b.points} ca={props.a.color ?? 'series-1'} cb={props.b.color ?? 'series-2'} at={props.shade} labels={props.winLabels} />
      <Line data={props.a.points} label={props.a.label} color={props.a.color ?? 'series-1'} at={props.a.at} endDot={false} />
      <Line data={props.b.points} label={props.b.label} color={props.b.color ?? 'series-2'} at={props.b.at} endDot={false} />
      <Cross a={props.a.points} b={props.b.points} at={props.mark} label={props.crossLabel} unit={props.x?.unit} />
    </Plot>
  )
}
Balance.displayName = 'Balance'

const px = (g: Geometry, p: Pt) => [xAt(g, p[0]), g.sy(p[1])] as const

function Shade(props: { a: [number, number][]; b: [number, number][]; ca: string; cb: string; at?: string; labels?: [string, string] }) {
  const g = usePlot('Balance')
  const p = useReached(props.at, 0, 1, { duration: 0.9, ease: 'power2.out' })
  if (!props.at) return null
  const grid = sharedGrid(props.a, props.b)
  const out = regions(props.a, props.b)
  return (
    <g opacity={clamp01(p)}>
      {out.map((r, i) => <Piece key={i} r={r} g={g} grid={grid} a={props.a} b={props.b} fill={paint(r.top === 'a' ? props.ca : props.cb, r.top === 'a' ? 0 : 1)} text={props.labels?.[r.top === 'a' ? 0 : 1]} />)}
    </g>
  )
}
Shade.plotKind = 'Note'

function Piece(props: { r: Region; g: Geometry; grid: number[]; a: [number, number][]; b: [number, number][]; fill: string; text?: string }) {
  const { r, g } = props
  const xs = [r.from, ...props.grid.filter((x) => x > r.from && x < r.to), r.to]
  const top = xs.map((x) => px(g, [x, valueAt(r.top === 'a' ? props.a : props.b, x)!]))
  const bot = xs.map((x) => px(g, [x, valueAt(r.top === 'a' ? props.b : props.a, x)!])).reverse()
  const d = [...top, ...bot].map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('') + 'Z'
  // a word goes where the stretch is deepest, if it is deep and wide enough
  let best = xs[0]!, gap = -1
  for (const x of xs) {
    const gp = Math.abs(g.sy(valueAt(props.a, x)!) - g.sy(valueAt(props.b, x)!))
    if (gp > gap) { gap = gp; best = x }
  }
  const width = Math.abs(xAt(g, r.to) - xAt(g, r.from))
  const mid = (g.sy(valueAt(props.a, best)!) + g.sy(valueAt(props.b, best)!)) / 2
  const fits = !!props.text && gap >= 60 && width >= props.text.length * 15 + 40
  return (
    <g>
      <path d={d} fill={props.fill} fillOpacity={0.24} />
      {fits && <text className="sl-direct" x={xAt(g, best)} y={mid} textAnchor="middle" dominantBaseline="central" style={{ fill: 'var(--color-fg)' }}>{props.text}</text>}
    </g>
  )
}

function Cross(props: { a: [number, number][]; b: [number, number][]; at?: string; label?: (c: Crossing) => string; unit?: string }) {
  const g = usePlot('Balance')
  const p = useReached(props.at, 0, 1, { duration: 0.7 })
  if (!props.at) return null
  const cs = crossings(props.a, props.b)
  return (
    <g opacity={clamp01(p)}>
      {cs.map((c, i) => {
        const [x, y] = px(g, [c.x, c.y])
        const text = props.label ? props.label(c) : `${num(c.x)}${props.unit ? ` ${props.unit}` : ''}`
        return (
          <g key={i}>
            <line className="sl-bal-drop" x1={x} x2={x} y1={y} y2={g.top + g.h} />
            <circle className="sl-bal-ring" cx={x} cy={y} r={15} />
            <text className="sl-value sl-halo" x={x - 24} y={y - 34} textAnchor="end" dominantBaseline="central" style={{ fill: 'var(--color-fg)' }}>{text}</text>
          </g>
        )
      })}
    </g>
  )
}
Cross.plotKind = 'Note'
