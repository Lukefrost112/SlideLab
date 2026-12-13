import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { useByStep, useStepIds } from '../util.ts'
import { fillOf, percentText, unitGrid, unitPos, validateCounts, validateTotal } from './units.ts'
import type { UnitShape } from './units.ts'

export interface UnitsProps {
  /** How many things are drawn: a whole number from 1 to 400 (100 makes 10 by 10). */
  total: number
  /** How many are filled at each step; it counts up (or down) to the new number and stays between steps that do not mention it. Fractions fill a thing part-way. */
  filled: Record<string, number>
  /** What the things are, in the plural: `cells`, `squares`. Written under the number. */
  things?: string
  /** `square` (default), `dot` or `cell` (a battery cell standing upright). */
  shape?: UnitShape
  /** Write the percent as well. Default true. */
  percent?: boolean
  width?: number
  height?: number
  title?: string
}

const SIDE = 400

export function Units(props: UnitsProps) {
  validateTotal(props.total)
  validateCounts(props.filled, props.total)
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

function pickLatest(map: Record<string, number>, ids: string[], index: number): number | undefined {
  let best: number | undefined
  let at = -1
  for (const [k, v] of Object.entries(map)) {
    const i = ids.indexOf(k)
    if (i >= 0 && i <= index && i > at) { best = v; at = i }
  }
  return best
}

function Body(props: UnitsProps & { width: number; height: number }) {
  const { width: W, height: H, total } = props
  const step = useStep()
  const ids = useStepIds()
  const shape = props.shape ?? 'square'
  const cur = pickLatest(props.filled, ids, step.index) ?? 0
  // the count walks to the new number, so the things fill one after another in reading order
  const count = useByStep({ [step.id]: cur }, { duration: Math.min(2.2, 0.6 + Math.abs(cur) * 0.012), ease: 'power1.inOut' })
  const gw = W - SIDE - 40
  const g0 = unitGrid(total, gw, H, shape)
  const g = { ...g0, x0: 0 } // left edge of the grid on the left edge of the slide's text
  const gridPx = g.cols * g.w + (g.cols - 1) * g.gapX
  const shown = Math.round(count * 10) / 10
  const whole = Math.abs(shown - Math.round(shown)) < 0.05 ? String(Math.round(shown)) : shown.toFixed(1)
  return (
    <div className="sl-un" style={{ width: W, height: H }} role="img" aria-label={props.title ?? `${cur} of ${total} ${props.things ?? 'things'}`}>
      <svg width={gridPx + 4} height={H} viewBox={`0 0 ${gridPx + 4} ${H}`} className="sl-un-grid">
        {Array.from({ length: total }, (_, i) => {
          const { x, y } = unitPos(g, i)
          return <Thing key={i} x={x} y={y} w={g.w} h={g.h} f={fillOf(i, count)} shape={shape} />
        })}
      </svg>
      <div className="sl-un-read" style={{ left: gridPx + 70, width: SIDE, height: H }}>
        <div className="sl-un-num">{whole}</div>
        <div className="sl-un-of">of {total}{props.things ? ` ${props.things}` : ''}</div>
        {props.percent !== false && <div className="sl-un-pct">{percentText(cur, total)}</div>}
      </div>
    </div>
  )
}

function Thing(props: { x: number; y: number; w: number; h: number; f: number; shape: UnitShape }) {
  const { x, y, w, h, f, shape } = props
  const fy = y + h * (1 - f)
  if (shape === 'dot') {
    const r = Math.min(w, h) / 2
    const id = `u${Math.round(x)}-${Math.round(y)}`
    return (
      <g>
        <circle className="sl-un-empty" cx={x + w / 2} cy={y + h / 2} r={r} />
        {f > 0 && (
          <>
            <clipPath id={id}><rect x={x} y={fy} width={w} height={h * f} /></clipPath>
            <circle className="sl-un-full" cx={x + w / 2} cy={y + h / 2} r={r} clipPath={`url(#${id})`} />
          </>
        )}
      </g>
    )
  }
  const cap = shape === 'cell' ? h * 0.07 : 0
  const bodyY = y + cap, bodyH = h - cap
  const fyb = bodyY + bodyH * (1 - f)
  const rx = shape === 'cell' ? w * 0.14 : Math.min(w, h) * 0.08
  const id = `u${Math.round(x)}-${Math.round(y)}`
  return (
    <g>
      {shape === 'cell' && <rect className="sl-un-cap" x={x + w * 0.32} y={y} width={w * 0.36} height={cap + 2} rx={2} />}
      <rect className="sl-un-empty" x={x} y={bodyY} width={w} height={bodyH} rx={rx} />
      {f > 0 && (
        <>
          <clipPath id={id}><rect x={x} y={fyb} width={w} height={bodyH * f + 1} /></clipPath>
          <rect className="sl-un-full" x={x} y={bodyY} width={w} height={bodyH} rx={rx} clipPath={`url(#${id})`} />
        </>
      )}
    </g>
  )
}
