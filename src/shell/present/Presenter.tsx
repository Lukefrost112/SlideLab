import { runningOrder } from '../../core/order.ts'
import { ChevronLeft, ChevronRight, ExternalLink, Pause, Play, RotateCcw } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MasterLayer } from '../../components/Master.tsx'
import { findDeck, findSlide } from '../../core/registry.ts'
import type { Slide } from '../../core/types.ts'
import { navigate } from '../router.ts'
import { SlideHost } from '../SlideHost.tsx'
import { Stage } from '../Stage.tsx'
import { Help, ToolButtons, useToolKeys, useWakeLock } from './Tools.tsx'
import { JumpBox } from './Jump.tsx'
import { ConnectionChip } from './ConnectionChip.tsx'
import { useRelayStatus } from './relay.ts'
import { ToolSurface } from './ToolSurface.tsx'
import { formatElapsed, freshTimer, pace, pauseTimer, startTimer } from './timer.ts'
import { useTalkTimer } from './useTimer.ts'
import { inkKey, setJump, useToolState } from './toolState.ts'
import { NotesMarkdown } from './notesMarkdown.tsx'
import './present.css'

// The presenter's window: this step and the next as real slides, the notes, the clock, the time spent, a way to jump.
// It follows the audience window through sync.ts (and the address of its own page, which survives a reload). Previews are drawn
// as thumbnails are: no 3D canvas, so a heavy scene costs nothing a second time.

/** A slide drawn at the width of its box. */
export function Picture(props: { deck: string; slide: Slide; stepIndex: number; epoch?: number; live?: boolean; children?: ReactNode; onClick?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className={`pr-pic${props.onClick ? ' pr-next' : ''}`} data-live={props.live === true} onClick={props.onClick}>
      {w > 0 && (
        <Stage deck={props.deck} scale={w / 1920}>
          <SlideHost key={props.live ? `${props.slide.id}:${props.epoch ?? 0}` : undefined} slide={props.slide} stepIndex={props.stepIndex} epoch={props.epoch ?? 0} preview={!props.live} />
          <MasterLayer deck={props.deck} slide={props.slide.id} />
        </Stage>
      )}
      {props.children}
    </div>
  )
}

export function Presenter(props: {
  deck: string
  slide: string
  step?: string
  epoch?: number
  neighbour: (dir: 1 | -1) => { slide: string; step: string } | null
  stepIndexOf: (steps: { id: string }[], id?: string) => number
  /** A paired tablet: no audience button, a connection chip, big back and next buttons. */
  remote?: boolean
}) {
  const deck = findDeck(props.deck)
  const slide = findSlide(props.deck, props.slide)
  const stepIndex = slide ? props.stepIndexOf(slide.steps, props.step) : 0
  const stepId = slide?.steps[stepIndex]?.id ?? ''
  const key = inkKey(props.deck, props.slide, stepId)
  const keyRef = useRef(key)
  keyRef.current = key
  const tools = useToolState()
  const [live3d, setLive3d] = useState(!props.remote)
  useToolKeys(props.deck, () => keyRef.current)
  useWakeLock()

  const next = slide ? props.neighbour(1) : null
  const nextSlide = next ? findSlide(props.deck, next.slide) : undefined
  const go = (dir: 1 | -1) => {
    const n = props.neighbour(dir)
    if (n) navigate({ kind: 'slide', deck: props.deck, slide: n.slide, step: n.step })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') return
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go(-1)
      else if (e.key === 'r' || e.key === 'R') {
        if (slide) navigate({ kind: 'slide', deck: props.deck, slide: props.slide, step: stepId }, true)
      } else if (e.key === 'o') navigate({ kind: 'deck', deck: props.deck })
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const relayStatus = useRelayStatus()
  const offline = props.remote === true && relayStatus !== 'online'
  const { timer, setTimer, target, setTarget, now } = useTalkTimer(props.deck, props.slide, stepId)

  if (!deck || !slide) return <p className="message">No slide "{props.slide}" in deck "{props.deck}".</p>
  const order = runningOrder(deck.slides, slide.id)
  const at = order.findIndex((s) => s.id === slide.id)
  const targetMs = (Number(target) || 0) * 60_000
  const p = pace(timer.carried, targetMs, at, order.length)
  const share = targetMs > 0 ? targetMs / order.length : 0
  const spent = timer.slideMs[slide.id] ?? 0
  const step = slide.steps[stepIndex]!
  const audience = () => window.open(`${location.pathname}${location.hash}`, 'slidelab-audience')

  return (
    <div className="pr" data-lab-ui="presenter">
      <header className="pr-top">
        <p className="pr-where">
          <b>{deck.def.title}</b> · slide {at + 1} of {order.length}
          {slide.steps.length > 1 && ` · step ${stepIndex + 1} of ${slide.steps.length} (${step.id})`}
        </p>
        <div className="pr-time">
          <span className="pr-elapsed" aria-label="Time spent">{formatElapsed(timer.carried)}</span>
          {p.state !== 'none' && <span className="pr-pace" data-state={p.state}>{p.label}</span>}
          <span className="pr-clock" aria-label="Time of day">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="pr-ctl">
          <button type="button" className="pr-b" onClick={() => setTimer((t) => (t.running ? pauseTimer(t, Date.now(), props.slide) : startTimer(t, Date.now())))} title="Start or pause the clock">
            {timer.running ? <Pause size={16} /> : <Play size={16} />} {timer.running ? 'Pause' : 'Start'}
          </button>
          <button type="button" className="pr-b" onClick={() => setTimer(freshTimer())} title="Reset the clock and the time per slide" aria-label="Reset the clock"><RotateCcw size={16} /></button>
          <label className="pr-where" title="Planned length of the whole talk. Each slide gets an equal share.">
            Talk{' '}
            <input
              className="pr-input"
              inputMode="numeric"
              value={target}
              placeholder="min"
              aria-label="Planned minutes"
              onKeyDown={(e) => e.stopPropagation()}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          {!props.remote && (
            <button
              type="button"
              className="pr-b"
              aria-pressed={live3d}
              onClick={() => setLive3d((v) => !v)}
              title="Toggle live 3D animations in Now preview (switch to stills on weak laptops)"
            >
              {live3d ? '3D: Live' : '3D: Stills'}
            </button>
          )}
          {props.remote ? <ConnectionChip /> : <button type="button" className="pr-b" onClick={audience} title="Open the audience window"><ExternalLink size={16} /> Audience</button>}
        </div>
      </header>
      <main className="pr-main">
        <section className="pr-left" aria-label="Now">
          <div>
            <p className="pr-label">Now{tools.black && <> <span className="pr-flag">audience screen is black</span></>}</p>
            <Picture deck={props.deck} slide={slide} stepIndex={stepIndex} epoch={props.epoch} live={live3d}>
              <ToolSurface deck={props.deck} keyOf={() => keyRef.current} slideKey={key} frame="box" interactive />
            </Picture>
          </div>
          <div className="pr-slidebar" aria-label="Time on this slide">
            <span className="pt-mono">{formatElapsed(spent)}{share > 0 && ` / ${formatElapsed(share)}`}</span>
            {share > 0 && <span className="pr-bar" data-over={spent > share}><i style={{ width: `${Math.min(100, (spent / share) * 100)}%` }} /></span>}
            <span>on this slide{share > 0 ? ' (equal share of the talk)' : ' (set the talk length for a plan)'}</span>
          </div>
          {props.remote && (
            <div className="rm-nav" role="group" aria-label="Move through the deck">
              <button type="button" className="rm-btn" data-do="back" disabled={!props.neighbour(-1) || offline} onClick={() => go(-1)}><ChevronLeft size={36} /> Back</button>
              <button type="button" className="rm-btn rm-next" data-do="next" disabled={!next || offline} onClick={() => go(1)}>Next <ChevronRight size={36} /></button>
            </div>
          )}
          <div className="pr-tools" role="toolbar" aria-label="Pointer tools, drawn in the audience window">
            <ToolButtons deck={props.deck} keyOf={() => keyRef.current} />
          </div>
        </section>
        <section className="pr-right" aria-label="Next and notes">
          <div>
            <p className="pr-label">{next && nextSlide ? `Next: ${next.slide === slide.id ? 'step' : `slide ${deck.slides.indexOf(nextSlide) + 1}`} ${next.step}` : 'Next'}</p>
            {next && nextSlide ? (
              <Picture deck={props.deck} slide={nextSlide} stepIndex={props.stepIndexOf(nextSlide.steps, next.step)} onClick={() => go(1)} />
            ) : (
              <div className="pr-end">End of the deck</div>
            )}
          </div>
          <div className="pr-notes" aria-label="Notes">
            {step.notes && (<><h3>This step</h3><NotesMarkdown text={step.notes} /></>)}
            {slide.notes && (<><h3>This slide</h3><NotesMarkdown text={slide.notes} /></>)}
            {!step.notes && !slide.notes && <p className="pr-none">No notes for this step.</p>}
          </div>
          <JumpBox deck={props.deck} />
        </section>
      </main>
      {tools.help && <Help />}
      {tools.jump && <JumpFocus />}
    </div>
  )
}

/** `g` in the presenter window: the jump box is always there, so the key only has to move into it. */
function JumpFocus() {
  useEffect(() => {
    document.querySelector<HTMLInputElement>('.pr .pt-jump-input')?.focus()
    setJump(false)
  }, [])
  return null
}
