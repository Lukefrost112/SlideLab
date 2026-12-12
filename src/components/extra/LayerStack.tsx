import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { paint } from '../chart/Plot.tsx'
import { axisTicks, clamp01, makeScale, niceStep } from '../chart/scales.ts'
import { oneOf, pickByStep, useReached, useStepIds } from '../util.ts'
import { boundaries, curvePoints, layerBands, totalThickness } from './layers.ts'
import { useHeights } from './measure.ts'
import { stackLabels } from './place.ts'

export interface Layer {
  name: string
  /** How thick, in `unit`. Above 0. */
  thickness: number
  /** Theme role, `series-N` or any CSS colour. Default: quiet greys, so the layers you colour are the ones that matter. */
  color?: string
  /** A few words under the name. */
  note?: string
  /** Step at which the layer appears. */
  at?: string
}
export interface LayerCurve {
  /** What it measures, e.g. "Temperature". */
  label: string
  unit?: string
  /** One value at the top, one between every pair of layers, one at the bottom: layers + 1 values. */
  values: number[]
  /** Step at which it is drawn. */
  at?: string
  decimals?: number
}
export interface LayerStackProps {
  layers: Layer[]
  /** Unit of the thickness, written after each number. */
  unit?: string
  /** True: heights are in the ratio of the thicknesses, with a scale bar. Default false: thin layers are drawn thicker than they are, and it says so. */
  toScale?: boolean
  /** A value at every boundary, drawn as a line through the stack. */
  curve?: LayerCurve
  /** Width of the curve's panel as a share of the whole box (0.2 to 0.7). Default: what is left after the names and the stack. */
  curveWidth?: number
  /** Which side the names stand on. Default: left with a curve, right without. */
  labels?: 'left' | 'right'
  /** Per step, the layer(s) to keep lit (index or list of indexes); the others recede. */
  focus?: Record<string, number | number[]>
  width?: number
  height?: number
  title?: string
}

const GREYS = [18, 38, 26, 48, 12, 32]
const fill = (l: Layer, i: number) => (l.color ? paint(l.color, i) : `color-mix(in srgb, var(--color-fg) ${GREYS[i % GREYS.length]}%, var(--color-bg))`)

/** A cross-section: layers stacked top to bottom with their names, thicknesses and notes; optionally a curve through them. */
export function LayerStack(props: LayerStackProps) {
  if (props.layers.length === 0) throw new Error('<LayerStack> needs at least one layer')
  oneOf('LayerStack', 'labels', props.labels, ['left', 'right'] as const, 'left')
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

const fmt = (v: number) => String(Number(v.toFixed(2)))

function Body(props: LayerStackProps & { width: number; height: number }) {
  const { layers, curve } = props
  const toScale = props.toScale ?? false
  const side = oneOf('LayerStack', 'labels', props.labels, ['left', 'right'] as const, curve ? 'left' : 'right')
  const step = useStep()
  const ids = useStepIds()
  const W = props.width, H = props.height
  const head = curve ? 56 : 0 // room above for the curve's title
  const foot = 120 // room under the stack for the scale note, and under the curve for its axis
  const stackH = H - foot - head
  if (props.curveWidth !== undefined && !(props.curveWidth >= 0.2 && props.curveWidth <= 0.7)) throw new Error(`<LayerStack> curveWidth is ${props.curveWidth}; use a share of the width from 0.2 to 0.7`)
  const gapLead = 56
  const labelW = Math.max(340, Math.round(W * (curve ? 0.25 : 0.4)))
  const stackW = Math.round(W * (curve ? 0.16 : 0.3))
  const curveW = curve ? (props.curveWidth !== undefined ? Math.round(W * props.curveWidth) : W - labelW - stackW - gapLead * 2) : 0
  const stackX = side === 'left' ? labelW + gapLead : 0
  const labelX = side === 'left' ? 0 : stackW + gapLead
  const curveX = side === 'left' ? stackX + stackW + gapLead : 0

  const bands = layerBands(layers.map((l) => l.thickness), stackH, { toScale, minH: 92, gap: 4 })
  const { ref, heights } = useHeights(layers.length, 64)
  const centers = bands.map((b) => b.y + b.h / 2)
  const tops = stackLabels(centers, heights, 10, 0, stackH)

  const focus = props.focus ? pickByStep(props.focus, ids, step.index) : undefined
  const lit = (i: number) => focus === undefined || [focus].flat().includes(i)

  const total = totalThickness(layers.map((l) => l.thickness))
  const unit = props.unit ? ` ${props.unit}` : ''
  const barValue = niceStep(total, 4)
  const barPx = (barValue / total) * (stackH - 4 * (layers.length - 1))

  return (
    <div className="sl-ls" style={{ width: W, height: H }} role="group" aria-label={props.title ?? 'Layers, top to bottom: ' + layers.map((l) => l.name).join(', ')}>
      <svg className="sl-ls-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
        <g transform={`translate(0, ${head})`}>
        {bands.map((b, i) => <LayerRect key={i} layer={layers[i]!} i={i} x={stackX} w={stackW} y={b.y} h={b.h} lit={lit(i)} />)}
        {bands.map((_, i) => (
          <Leader key={i} layer={layers[i]!} lit={lit(i)} side={side} x={side === 'left' ? stackX : stackX + stackW} labelX={side === 'left' ? labelW : labelX} y={centers[i]!} labelY={tops[i]! + heights[i]! / 2} />
        ))}
        {curve && <CurvePanel curve={curve} x={curveX} w={curveW} bands={bands} stackH={stackH} foot={foot} />}
        {/* the note under the stack says what kind of drawing this is */}
        <g transform={`translate(${stackX}, ${stackH + 24})`}>
          {toScale ? (
            <>
              <line x1={0} x2={barPx} y1={14} y2={14} className="sl-ls-bar" />
              <line x1={0} x2={0} y1={4} y2={24} className="sl-ls-bar" />
              <line x1={barPx} x2={barPx} y1={4} y2={24} className="sl-ls-bar" />
              <text className="sl-ls-scale" x={0} y={62} dominantBaseline="central">{`Bar = ${fmt(barValue)}${unit}. To scale.`}</text>
            </>
          ) : (
            <text className="sl-ls-scale" x={0} y={14} dominantBaseline="central">Not to scale</text>
          )}
        </g>
        </g>
      </svg>
      <div className="sl-ls-labels" style={{ left: labelX, width: labelW, top: head, height: stackH }}>
        {layers.map((l, i) => (
          <LayerLabel key={i} layer={l} unit={unit} top={tops[i]!} align={side === 'left' ? 'right' : 'left'} lit={lit(i)} elRef={ref(i)} />
        ))}
      </div>
    </div>
  )
}

function LayerRect(props: { layer: Layer; i: number; x: number; w: number; y: number; h: number; lit: boolean }) {
  const p = useReached(props.layer.at, 0, 1, { duration: 0.6 })
  return (
    <rect
      className="sl-ls-rect"
      x={props.x} y={props.y} width={props.w} height={props.h * p}
      fill={fill(props.layer, props.i)} opacity={props.lit ? 1 : 0.28}
    />
  )
}

function Leader(props: { layer: Layer; lit: boolean; side: 'left' | 'right'; x: number; labelX: number; y: number; labelY: number }) {
  const p = useReached(props.layer.at, 0, 1, { duration: 0.6 })
  const dir = props.side === 'left' ? -1 : 1
  const bend = props.x + dir * 24
  const end = props.labelX + dir * -8
  const d = `M${props.x} ${props.y} L${bend} ${props.y} L${bend + dir * 20} ${props.labelY} L${end} ${props.labelY}`
  return <path d={d} className="sl-ls-leader" opacity={clamp01((p - 0.4) * 2) * (props.lit ? 1 : 0.3)} />
}

function LayerLabel(props: { layer: Layer; unit: string; top: number; align: 'left' | 'right'; lit: boolean; elRef: (el: HTMLElement | null) => void }) {
  const p = useReached(props.layer.at, 0, 1, { duration: 0.6 })
  const l = props.layer
  return (
    <div ref={props.elRef} className="sl-ls-label" style={{ top: props.top, textAlign: props.align, opacity: p, color: props.lit ? undefined : 'var(--color-muted)' }}>
      <div className="sl-ls-name">{l.name}</div>
      <div className="sl-ls-meta"><span className="sl-num sl-ls-thick">{fmt(l.thickness)}{props.unit}</span>{l.note ? <span> · {l.note}</span> : null}</div>
    </div>
  )
}

function CurvePanel(props: { curve: LayerCurve; x: number; w: number; bands: ReturnType<typeof layerBands>; stackH: number; foot: number }) {
  const { curve, bands } = props
  const p = useReached(curve.at, 0, 1, { duration: 1.2, ease: 'power2.inOut' })
  const pts = curvePoints(curve.values, bands)
  let lo = Math.min(...curve.values), hi = Math.max(...curve.values)
  if (lo === hi) { lo -= 1; hi += 1 }
  const padR = 130 // room for the value written beside the last point
  const padL = 110 // and on the other side, for values written to the left of a point
  const sx = makeScale('linear', [lo, hi], [props.x + padL, props.x + props.w - padR])
  const ticks = axisTicks('linear', [lo, hi], 3, false)
  const ys = boundaries(bands)
  const d = pts.map(([v, y], i) => `${i ? 'L' : 'M'}${sx(v).toFixed(1)} ${y.toFixed(1)}`).join('')
  const dec = curve.decimals ?? (curve.values.every(Number.isInteger) ? 0 : 1)
  const text = (v: number) => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }).replace('-', '−')
  const axisY = props.stackH + 12
  // a value is written on the side away from the line that arrives at its point, so the line never runs through the number
  const left = (i: number) => (i > 0 ? curve.values[i - 1]! > curve.values[i]! : curve.values[1]! > curve.values[0]!)
  // the value written beside each point: spread so that neighbours at nearly the same depth do not touch
  const vTops = stackLabels(pts.map(([, y]) => y), pts.map(() => 34), 4, 2, props.stackH + 6)
  return (
    <g>
      {ys.map((y, i) => <line key={i} className="sl-ls-guide" x1={props.x - 24} x2={props.x + props.w - padR + 40} y1={y} y2={y} />)}
      <line className="sl-axis-line" x1={props.x + padL - 40} x2={props.x + props.w - padR + 40} y1={axisY} y2={axisY} />
      {ticks.map((t) => <text key={t.value} className="sl-tick" x={sx(t.value)} y={axisY + 34} textAnchor="middle">{t.label}</text>)}
      <text className="sl-axis-title" x={props.x} y={-22}>{[curve.label, curve.unit && `(${curve.unit})`].filter(Boolean).join(' ')}</text>
      <path d={d} pathLength={1} className="sl-ls-curve" strokeDasharray="1" strokeDashoffset={1 - p} />
      {pts.map(([v, y], i) => {
        const shown = clamp01((p * (pts.length) - i) * 1.2)
        return (
          <g key={i} opacity={shown}>
            <circle className="sl-dot" cx={sx(v)} cy={y} r={10} fill="var(--color-accent)" />
            <text className="sl-value sl-halo" x={sx(v) + (left(i) ? -24 : 24)} y={vTops[i]! + 17} dominantBaseline="central" textAnchor={left(i) ? 'end' : 'start'} fill="var(--color-fg)">{text(v)}</text>
          </g>
        )
      })}
    </g>
  )
}
