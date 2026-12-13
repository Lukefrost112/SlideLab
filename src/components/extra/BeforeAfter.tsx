import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { useStep } from '../../core/steps.ts'
import { FitBox } from '../chart/FitBox.tsx'
import { pickByStep, useByStep, useStepIds } from '../util.ts'
import { labelFade, SPLIT_KEYS, splitFromKey, splitFromPointer } from './beforeafter.ts'

export interface BeforeAfterProps {
  /** Shown to the left of the divider. Fills the whole box (it is cut, not squeezed). */
  before: ReactNode
  /** Shown to the right of the divider. */
  after: ReactNode
  /** Words in the bottom corners. Default `['Before', 'After']`. */
  labels?: [string, string]
  /** A caption for each side, drawn above the picture and never cut by the divider (the picture itself is). Each fades out when the divider comes too close to it. */
  captions?: [ReactNode, ReactNode]
  /** Where the divider sits, from 0 (all `after`) to 1 (all `before`); a number, or one per step: `{ start: 0.5, look: 0.9 }`. Default 0.5. */
  split?: number | Record<string, number>
  width?: number
  height?: number
  /** For screen readers: what is being compared. */
  title?: string
}

export function BeforeAfter(props: BeforeAfterProps) {
  const check = (v: number, where: string) => {
    if (!(v >= 0 && v <= 1)) throw new Error(`<BeforeAfter> ${where} is ${v}; the divider position is a number from 0 to 1`)
  }
  if (typeof props.split === 'number') check(props.split, 'split')
  else if (props.split) for (const [k, v] of Object.entries(props.split)) check(v, `split for step "${k}"`)
  return <FitBox width={props.width} height={props.height}>{(w, h) => <Body {...props} width={w} height={h} />}</FitBox>
}

const GRAB = 96 // width of the strip around the divider that can be grabbed

function Body(props: BeforeAfterProps & { width: number; height: number }) {
  const { width: W, height: H } = props
  const step = useStep()
  const ids = useStepIds()
  const box = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const dragging = useRef<{ id: number; grab: number } | null>(null)
  // What the steps say. A drag or a key press overrides it until the next step; stills and the PDF never see an override.
  const target = typeof props.split === 'number' ? props.split : props.split ? pickByStep(props.split, ids, step.index) : 0.5
  const fromStep = useByStep({ [step.id]: target }, { duration: 0.8, ease: 'power2.inOut' })
  const [live, setLive] = useState<number | null>(null)
  useEffect(() => { setLive(null) }, [step.index])
  const split = live ?? fromStep
  const x = split * W
  const labels = props.labels ?? ['Before', 'After']
  const capL = useRef<HTMLDivElement>(null)
  const capR = useRef<HTMLDivElement>(null)
  const [capW, setCapW] = useState<[number, number]>([0, 0])
  useLayoutEffect(() => {
    const next: [number, number] = [capL.current?.offsetWidth ?? 0, capR.current?.offsetWidth ?? 0]
    setCapW((o) => (o[0] === next[0] && o[1] === next[1] ? o : next))
  })

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    const r = box.current!.getBoundingClientRect()
    dragging.current = { id: e.pointerId, grab: (e.clientX - r.left) / r.width - split }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.stopPropagation()
    e.preventDefault()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = dragging.current
    if (!d || d.id !== e.pointerId) return
    const r = box.current!.getBoundingClientRect()
    setLive(splitFromPointer(e.clientX, r, d.grab))
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current?.id !== e.pointerId) return
    dragging.current = null
    e.currentTarget.releasePointerCapture(e.pointerId)
    // After a drag, the arrow keys go back to the deck; Tab to the handle to move it with the keyboard.
    handle.current?.blur()
  }
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') { handle.current?.blur(); e.stopPropagation(); return }
    if (!SPLIT_KEYS.includes(e.key)) return
    const next = splitFromKey(split, e.key)
    if (next === null) return
    setLive(next)
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div ref={box} className="sl-ba" style={{ width: W, height: H }} role="group" aria-label={props.title ?? 'Before and after'}>
      <div className="sl-ba-layer">{props.before}</div>
      <div className="sl-ba-layer" style={{ clipPath: `inset(0 0 0 ${x}px)` }}>{props.after}</div>
      {props.captions && (
        <>
          <div ref={capL} className="sl-ba-cap sl-ba-cap-l" style={{ opacity: labelFade(x, capW[0] + 64, 60) }}>{props.captions[0]}</div>
          <div ref={capR} className="sl-ba-cap sl-ba-cap-r" style={{ opacity: labelFade(W - x, capW[1] + 64, 60) }}>{props.captions[1]}</div>
        </>
      )}
      <span className="sl-ba-chip" style={{ left: 24, opacity: labelFade(x, 220) }}>{labels[0]}</span>
      <span className="sl-ba-chip" style={{ right: 24, opacity: labelFade(W - x, 220) }}>{labels[1]}</span>
      <div
        className="sl-ba-grab"
        style={{ left: x - GRAB / 2, width: GRAB }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClick={(e) => e.stopPropagation()}
        // the deck's swipe (src/shell/TouchNav.tsx) must not see a drag that starts on the divider
        onTouchStart={(e) => e.stopPropagation()} onTouchEnd={(e) => e.stopPropagation()}
      >
        <div className="sl-ba-line" />
        <div
          ref={handle}
          className="sl-ba-handle"
          role="slider" tabIndex={0}
          aria-label="Position of the divider" aria-orientation="horizontal"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
          aria-valuetext={`${Math.round(split * 100)} percent ${labels[0]}, ${100 - Math.round(split * 100)} percent ${labels[1]}`}
          onKeyDown={key}
        >
          <svg width="44" height="28" viewBox="0 0 44 28" aria-hidden><path d="M12 4 L3 14 L12 24 M32 4 L41 14 L32 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      </div>
    </div>
  )
}
