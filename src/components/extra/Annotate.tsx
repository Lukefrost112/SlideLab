import type { ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { clamp01 } from '../chart/scales.ts'
import { oneOf, useReached, useStepIds } from '../util.ts'
import { fitRatio, nudgeMarkers, placeCallouts } from './annotate.ts'
import type { CalloutInput } from './annotate.ts'
import { useHeights } from './measure.ts'

export interface Callout {
  /** Where on the picture, as fractions: x from the left, y from the top (0 to 1). */
  x: number
  y: number
  /** What to say. Short: a few words, not a sentence. */
  text: string
  /** A bold first line. */
  title?: string
  /** Step at which it appears. */
  at?: string
  /** Which side the label stands on. Default: the side the point is nearer to. */
  side?: 'left' | 'right'
}
export interface AnnotateProps {
  /** The picture (or anything): it fills the middle of the box. */
  children: ReactNode
  callouts: Callout[]
  /** `words`: labels beside the picture joined by lines. `numbers`: numbered markers on the picture and a key at the side. Default words. */
  style?: 'words' | 'numbers'
  /** Width divided by height of the picture, when it is a fixed shape (an image): the fractions then land on the picture itself. Default: the picture fills the space. */
  ratio?: number
  /** Only the newest callout is bold; earlier ones recede (muted). Default false: all stay. */
  solo?: boolean
  width?: number
  height?: number
  /** For screen readers: what the picture shows. */
  title?: string
}

export function Annotate(props: AnnotateProps) {
  if (props.callouts.length === 0) throw new Error('<Annotate> needs at least one callout')
  props.callouts.forEach((c, i) => {
    if (!(c.x >= 0 && c.x <= 1) || !(c.y >= 0 && c.y <= 1)) throw new Error(`<Annotate> callout ${i} is at x=${c.x}, y=${c.y}; both are fractions of the picture between 0 and 1`)
    oneOf('Annotate', `callouts[${i}].side`, c.side, ['left', 'right'] as const, 'left')
  })
  oneOf('Annotate', 'style', props.style, ['words', 'numbers'] as const, 'words')
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

const LABEL_W = 480
const LEAD_GAP = 28
const MARK = 60 // diameter of a numbered marker

/** Per callout: has it appeared, and is it the newest one? */
function useStates(callouts: Callout[], solo: boolean): { shown: boolean; latest: boolean }[] {
  const step = useStep()
  const ids = useStepIds()
  const idx = callouts.map((c) => (c.at === undefined ? -1 : ids.indexOf(c.at)))
  const reached = idx.map((i) => i <= step.index)
  const newest = Math.max(...idx.filter((_, k) => reached[k]), -1)
  return callouts.map((_, k) => ({ shown: reached[k]!, latest: !solo || idx[k] === newest }))
}

function Body(props: AnnotateProps & { width: number; height: number }) {
  const { callouts, width: W, height: H } = props
  const style = props.style ?? 'words'
  const states = useStates(callouts, props.solo ?? false)
  const sideOf = (c: Callout): 'left' | 'right' => c.side ?? (c.x < 0.5 ? 'left' : 'right')
  const sides = callouts.map((c) => (style === 'numbers' ? 'right' : sideOf(c)))
  const useLeft = sides.includes('left'), useRight = sides.includes('right')
  const x0 = useLeft ? LABEL_W + LEAD_GAP : 0
  const x1 = W - (useRight ? LABEL_W + LEAD_GAP : 0)
  const rect = fitRatio({ x: x0, y: 0, w: x1 - x0, h: H }, props.ratio)
  const pts = callouts.map((c) => [rect.x + c.x * rect.w, rect.y + c.y * rect.h] as [number, number])
  const { ref, heights } = useHeights(callouts.length, 72)

  let content: ReactNode
  if (style === 'words') {
    const items: CalloutInput[] = callouts.map((_, i) => ({ point: pts[i]!, side: sides[i]!, height: heights[i]! }))
    const plan = placeCallouts(items, { left: LABEL_W + 8, right: W - LABEL_W - 8 }, 14, 0, H)
    content = (
      <>
        <svg className="sl-an-lines" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          {callouts.map((c, i) => <LeaderLine key={i} c={c} state={states[i]!} from={pts[i]!} to={plan[i]!.anchor} />)}
        </svg>
        {callouts.map((c, i) => (
          <WordLabel key={i} c={c} state={states[i]!} plan={plan[i]!} width={LABEL_W} left={plan[i]!.side === 'left' ? 0 : W - LABEL_W} elRef={ref(i)} />
        ))}
      </>
    )
  } else {
    const marks = nudgeMarkers(pts, MARK + 8, rect)
    // the key: numbered lines in order at the right, from the top of the box
    const keyTops = keyPositions(heights, 18, H)
    content = (
      <>
        <svg className="sl-an-lines" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
          {callouts.map((c, i) => <Marker key={i} n={i + 1} c={c} state={states[i]!} at={marks[i]!} />)}
        </svg>
        <div className="sl-an-key" style={{ left: W - LABEL_W, width: LABEL_W, height: H }}>
          {callouts.map((c, i) => <KeyItem key={i} n={i + 1} c={c} state={states[i]!} top={keyTops[i]!} elRef={ref(i)} />)}
        </div>
      </>
    )
  }
  return (
    <div className="sl-an" style={{ width: W, height: H }} role="group" aria-label={props.title ?? 'Annotated picture'}>
      <div className="sl-an-pic" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>{props.children}</div>
      {content}
    </div>
  )
}

/** Key entries stacked from the top with a gap, centred vertically in the box. */
function keyPositions(heights: number[], gap: number, H: number): number[] {
  const total = heights.reduce((a, b) => a + b, 0) + gap * (heights.length - 1)
  let y = Math.max(0, (H - total) / 2)
  return heights.map((h) => {
    const t = y
    y += h + gap
    return t
  })
}

function useAppear(c: Callout, state: { shown: boolean }) {
  return useReached(c.at, 0, 1, { duration: 0.5 }) * (state.shown ? 1 : 0)
}

function LeaderLine(props: { c: Callout; state: { shown: boolean; latest: boolean }; from: [number, number]; to: [number, number] }) {
  const p = useAppear(props.c, props.state)
  const [x, y] = props.from, [ax, ay] = props.to
  const cls = props.state.latest ? 'sl-an-leader' : 'sl-an-leader sl-an-past'
  return (
    <g opacity={p > 0 ? 1 : 0}>
      <path d={`M${ax} ${ay} L${x} ${y}`} className={cls} pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p} />
      <circle cx={x} cy={y} r={11} className={props.state.latest ? 'sl-an-dot' : 'sl-an-dot sl-an-past-dot'} opacity={clamp01(p * 3 - 1.5)} />
    </g>
  )
}

function WordLabel(props: { c: Callout; state: { shown: boolean; latest: boolean }; plan: { top: number; side: 'left' | 'right' }; width: number; left: number; elRef: (el: HTMLElement | null) => void }) {
  const p = useAppear(props.c, props.state)
  return (
    <div
      ref={props.elRef}
      className={'sl-an-label' + (props.state.latest ? '' : ' sl-an-past')}
      style={{ left: props.left, width: props.width, top: props.plan.top, textAlign: props.plan.side === 'left' ? 'right' : 'left', opacity: p, visibility: p === 0 ? 'hidden' : undefined }}
    >
      {props.c.title && <div className="sl-an-title">{props.c.title}</div>}
      <div className="sl-an-text">{props.c.text}</div>
    </div>
  )
}

function Marker(props: { n: number; c: Callout; state: { shown: boolean; latest: boolean }; at: [number, number] }) {
  const p = useAppear(props.c, props.state)
  return (
    <g opacity={p > 0 ? 1 : 0} transform={`translate(${props.at[0]} ${props.at[1]}) scale(${0.6 + 0.4 * clamp01(p)})`}>
      <circle r={MARK / 2} className={props.state.latest ? 'sl-an-mark' : 'sl-an-mark sl-an-mark-past'} />
      <text className="sl-an-num" textAnchor="middle" dominantBaseline="central" y={1}>{props.n}</text>
    </g>
  )
}

function KeyItem(props: { n: number; c: Callout; state: { shown: boolean; latest: boolean }; top: number; elRef: (el: HTMLElement | null) => void }) {
  const p = useAppear(props.c, props.state)
  return (
    <div ref={props.elRef} className={'sl-an-item' + (props.state.latest ? '' : ' sl-an-past')} style={{ top: props.top, opacity: p, visibility: p === 0 ? 'hidden' : undefined }}>
      <span className="sl-an-keynum">{props.n}</span>
      <div>
        {props.c.title && <div className="sl-an-title">{props.c.title}</div>}
        <div className="sl-an-text">{props.c.text}</div>
      </div>
    </div>
  )
}
