import { lazy, Suspense, useEffect } from 'react'
import { toggleMotion } from '../core/motion.ts'
import { findDeck, findSlide } from '../core/registry.ts'
import { MasterLayer } from '../components/Master.tsx'
import { deckPosition, inFrame, isStepMessage } from './embed.ts'
import type { StateMessage } from './embed.ts'
import { runningOrder } from '../core/order.ts'
import { navigate } from './router.ts'
import { FitStage } from './Stage.tsx'
import { SlideSwitcher } from './SlideSwitcher.tsx'
import { TouchNav, useSwipe } from './TouchNav.tsx'
import { isRecording } from './mode.ts'
import { Tools } from './present/Tools.tsx'

// Design comments exist only with the dev server and in the copy `lab review` serves: in any other build this is null and the module is not part of the site.
const CommentLayer = import.meta.env.DEV || import.meta.env.MODE === 'review' ? lazy(() => import('./comments/CommentLayer.tsx')) : null

/** Keys typed into a box are the box's, not the deck's. */
const typing = (t: EventTarget | null): boolean => {
  const e = t as HTMLElement | null
  return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable)
}

export function stepIndexOf(slideSteps: { id: string }[], id?: string): number {
  const i = slideSteps.findIndex((s) => s.id === id)
  return i < 0 ? 0 : i
}

/** Step or slide that comes `dir` positions from here, or null at the ends of the deck. */
export function neighbour(deckId: string, slideId: string, stepIndex: number, dir: 1 | -1): { slide: string; step: string } | null {
  const deck = findDeck(deckId)!
  const order = runningOrder(deck.slides, slideId)
  const at = order.findIndex((s) => s.id === slideId)
  const cur = order[at]!
  const next = stepIndex + dir
  if (next >= 0 && next < cur.steps.length) return { slide: cur.id, step: cur.steps[next]!.id }
  const other = order[at + dir]
  if (!other) return null
  return { slide: other.id, step: other.steps[dir === 1 ? 0 : other.steps.length - 1]!.id }
}

export function Present(props: { deck: string; slide: string; step?: string; epoch: number; still: boolean }) {
  const slide = findSlide(props.deck, props.slide)
  const stepIndex = slide ? stepIndexOf(slide.steps, props.step) : 0

  const go = (dir: 1 | -1) => {
    const n = slide && !props.still ? neighbour(props.deck, props.slide, stepIndex, dir) : null
    if (n) navigate({ kind: 'slide', deck: props.deck, slide: n.slide, step: n.step })
  }
  const swipe = useSwipe(go)

  useEffect(() => {
    if (props.still || !slide) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) go(-1)
      else if (e.key === 'f') void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())
      else if (e.key === 'r') navigate({ kind: 'slide', deck: props.deck, slide: props.slide, step: slide.steps[stepIndex]!.id }, true) // play this step again from its start
      else if (e.key === 'm') toggleMotion()
      else if (e.key === 'o') navigate({ kind: 'deck', deck: props.deck })
      else return
      e.preventDefault()
    }
    // A page that shows this deck in a frame can step it (the demo website's buttons).
    const onMessage = (e: MessageEvent) => {
      if (e.source === parent && isStepMessage(e.data)) go(e.data.dir)
    }
    addEventListener('keydown', onKey)
    addEventListener('message', onMessage)
    return () => {
      removeEventListener('keydown', onKey)
      removeEventListener('message', onMessage)
    }
  }, [props.deck, props.slide, stepIndex, props.still, slide])

  // ...and is told where the deck is, so it can show "3 / 12" and keep its full-screen link on the current slide.
  useEffect(() => {
    if (props.still || !slide || !inFrame()) return
    const deck = findDeck(props.deck)
    if (!deck) return
    const msg: StateMessage = { type: 'slidelab:state', deck: props.deck, slide: props.slide, step: slide.steps[stepIndex]!.id, ...deckPosition(runningOrder(deck.slides, props.slide), props.slide, stepIndex) }
    parent.postMessage(msg, '*')
  }, [props.deck, props.slide, stepIndex, props.still, slide])

  if (!slide) return <p className="message">No slide "{props.slide}" in deck "{props.deck}".</p>
  const onClick = (e: React.MouseEvent) => {
    if (!(e.target as Element).closest('a')) go(1)
  }
  return (
    <>
    <div onClick={onClick} {...swipe}>
      <FitStage deck={props.deck} still={props.still}>
        {/* Slides in a transition are stacked by z-index; the isolated box keeps them under the master. */}
        <div style={{ position: 'absolute', inset: 0, isolation: 'isolate' }}>
          <SlideSwitcher deck={props.deck} slide={slide} stepIndex={stepIndex} epoch={props.epoch} still={props.still} />
        </div>
        <MasterLayer deck={props.deck} slide={props.slide} />
      </FitStage>
    </div>
    {CommentLayer && !props.still && !isRecording && (
      <Suspense fallback={null}>
        <CommentLayer deck={props.deck} slideId={props.slide} slideFile={slide.file} step={slide.steps[stepIndex]!.id} still={props.still} />
      </Suspense>
    )}
    {!props.still && !inFrame() && !isRecording && <TouchNav deck={props.deck} {...deckPosition(runningOrder(findDeck(props.deck)!.slides, props.slide), props.slide, stepIndex)} onStep={go} />}
    {!props.still && !inFrame() && <Tools deck={props.deck} slide={props.slide} step={slide.steps[stepIndex]!.id} />}
    </>
  )
}
