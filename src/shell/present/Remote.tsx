import { runningOrder } from '../../core/order.ts'
import { ChevronLeft, ChevronRight, Focus, MonitorOff, Pointer } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { findDeck, findSlide } from '../../core/registry.ts'
import { neighbour, stepIndexOf } from '../Present.tsx'
import { navigate, useRouter } from '../router.ts'
import { ConnectionChip } from './ConnectionChip.tsx'
import { JumpBox } from './Jump.tsx'
import { Picture, Presenter } from './Presenter.tsx'
import { firstSlide, useRelayStatus } from './relay.ts'
import { ToolSurface } from './ToolSurface.tsx'
import { useToolKeys, useWakeLock } from './Tools.tsx'
import { formatElapsed } from './timer.ts'
import { useTalkTimer } from './useTimer.ts'
import { inkKey, setTool, toggleBlack, toggleTool, useToolState } from './toolState.ts'
import './present.css'

// A paired tablet or phone. The tablet gets the presenter's view with big back and next buttons and a pen that keeps its pressure.
// The phone gets what is needed with one thumb: big back and next, a pad that moves the laser on the audience view, the notes.

const usePhone = (): boolean => {
  const [phone, setPhone] = useState(() => Math.min(innerWidth, innerHeight) < 600)
  useEffect(() => {
    const on = () => setPhone(Math.min(innerWidth, innerHeight) < 600)
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return phone
}

export function Remote(props: { deck: string }) {
  const { route } = useRouter()
  const status = useRelayStatus()
  const phone = usePhone()
  // No place yet (the relay had none to give): the first slide, once the road is up so nothing is moved before the show is known.
  useEffect(() => {
    if (status === 'online' && route.kind !== 'slide') {
      const f = firstSlide(props.deck)
      if (f) navigate({ kind: 'slide', deck: props.deck, slide: f.slide, step: f.step }, false, true)
    }
  }, [status, route.kind, props.deck])
  if (route.kind !== 'slide' || route.deck !== props.deck) {
    return (
      <div className="rm-wait" role="status">
        <ConnectionChip />
        <p>{status === 'online' ? 'Opening the deck...' : status === 'refused' ? 'This device is not paired.' : 'Waiting for the laptop...'}</p>
      </div>
    )
  }
  const steps = findSlide(route.deck, route.slide)?.steps ?? []
  const nb = (dir: 1 | -1) => neighbour(route.deck, route.slide, stepIndexOf(steps, route.step), dir)
  return phone ? (
    <PhoneRemote deck={route.deck} slide={route.slide} step={route.step} neighbour={nb} />
  ) : (
    <Presenter deck={route.deck} slide={route.slide} step={route.step} neighbour={nb} stepIndexOf={stepIndexOf} remote />
  )
}

function PhoneRemote(props: { deck: string; slide: string; step?: string; neighbour: (dir: 1 | -1) => { slide: string; step: string } | null }) {
  const deck = findDeck(props.deck)
  const slide = findSlide(props.deck, props.slide)
  const stepIndex = slide ? stepIndexOf(slide.steps, props.step) : 0
  const stepId = slide?.steps[stepIndex]?.id ?? ''
  const key = inkKey(props.deck, props.slide, stepId)
  const keyRef = useRef(key)
  keyRef.current = key
  const status = useRelayStatus()
  const tools = useToolState()
  const { timer } = useTalkTimer(props.deck, props.slide, stepId)
  const [jump, setJump] = useState(false)
  useToolKeys(props.deck, () => keyRef.current) // also what hears the other windows about the tool and the ink
  useWakeLock()
  // The pad is a laser (or a spotlight). The pen belongs to the tablet.
  useEffect(() => {
    if (status === 'online' && tools.tool !== 'laser' && tools.tool !== 'spotlight') setTool('laser')
  }, [status, tools.tool])
  if (!deck || !slide) return <p className="message">No slide "{props.slide}".</p>
  const go = (dir: 1 | -1) => {
    const n = props.neighbour(dir)
    if (n) navigate({ kind: 'slide', deck: props.deck, slide: n.slide, step: n.step })
  }
  const offline = status !== 'online'
  const order = runningOrder(deck.slides, slide.id)
  const at = order.findIndex((s) => s.id === slide.id)
  const next = props.neighbour(1)
  const step = slide.steps[stepIndex]!
  return (
    <div className="rm" data-lab-ui="remote">
      <header className="rm-top">
        <ConnectionChip />
        <span className="rm-where">
          {at + 1}/{order.length}
          {slide.steps.length > 1 && ` · ${stepIndex + 1}/${slide.steps.length}`}
        </span>
        <span className="rm-elapsed" aria-label="Time spent">{formatElapsed(timer.carried)}</span>
      </header>
      <div className="rm-pad" aria-label="Laser pad">
        <Picture deck={props.deck} slide={slide} stepIndex={stepIndex} live>
          <ToolSurface deck={props.deck} keyOf={() => keyRef.current} slideKey={key} frame="box" interactive />
        </Picture>
        <p className="rm-hint">Slide a finger on the picture: the dot moves on the screen.</p>
      </div>
      <div className="rm-nav" role="group" aria-label="Move through the deck">
        <button type="button" className="rm-btn" data-do="back" disabled={!props.neighbour(-1) || offline} onClick={() => go(-1)}><ChevronLeft size={40} /> Back</button>
        <button type="button" className="rm-btn rm-next" data-do="next" disabled={!next || offline} onClick={() => go(1)}>Next <ChevronRight size={40} /></button>
      </div>
      <div className="rm-tools" role="toolbar" aria-label="Pointer">
        <button type="button" className="pt-btn" aria-pressed={tools.tool === 'laser'} aria-label="Laser" onClick={() => toggleTool('laser')}><Pointer size={22} /></button>
        <button type="button" className="pt-btn" aria-pressed={tools.tool === 'spotlight'} aria-label="Spotlight" onClick={() => toggleTool('spotlight')}><Focus size={22} /></button>
        <button type="button" className="pt-btn" aria-pressed={tools.black} aria-label="Black screen" onClick={toggleBlack}><MonitorOff size={22} /></button>
        <button type="button" className="pr-b" onClick={() => setJump((j) => !j)} aria-expanded={jump}>Go to slide</button>
      </div>
      {jump && <JumpBox deck={props.deck} onDone={() => setJump(false)} />}
      <div className="rm-notes" aria-label="Notes">
        {step.notes && <p>{step.notes}</p>}
        {slide.notes && <p>{slide.notes}</p>}
        {!step.notes && !slide.notes && <p className="pr-none">No notes for this step.</p>}
        {next && <p className="rm-next-title">Next: {findSlide(props.deck, next.slide)?.title}</p>}
      </div>
    </div>
  )
}
