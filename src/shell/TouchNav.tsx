import { useEffect, useRef, useState } from 'react'
import { navigate } from './router.ts'

// Buttons and swipes for phones and tablets. shell.css shows the buttons only where the main pointer is a finger. They sit in the
// black space next to the slide: under it on an upright phone, left and right of it on a phone held sideways.

const SWIPE = 48

/** A sideways swipe that starts on the slide steps the deck. One that starts on a 3D model turns the model (or on something marked `data-lab-play`, which a finger plays with), and two fingers zoom the page. */
export function useSwipe(onStep: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0]
      start.current = e.touches.length === 1 && t && !(e.target instanceof HTMLCanvasElement) && !(e.target instanceof Element && e.target.closest('[data-lab-play]')) ? { x: t.clientX, y: t.clientY } : null
    },
    onTouchEnd: (e: React.TouchEvent) => {
      const from = start.current
      const t = e.changedTouches[0]
      start.current = null
      if (!from || !t) return
      const dx = t.clientX - from.x
      if (Math.abs(dx) > SWIPE && Math.abs(dx) > 1.5 * Math.abs(t.clientY - from.y)) onStep(dx < 0 ? 1 : -1)
    },
  }
}

async function toggleFullscreen() {
  if (document.fullscreenElement) return document.exitFullscreen()
  await document.documentElement.requestFullscreen()
  // Phones that allow it turn to landscape, so the slide fills the screen. The others refuse, and that is fine.
  const o = screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }
  await o?.lock?.('landscape').catch(() => {})
}

export function TouchNav(props: { deck: string; at: number; of: number; onStep: (dir: 1 | -1) => void }) {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', on)
    return () => document.removeEventListener('fullscreenchange', on)
  }, [])
  return (
    <nav className="touch-nav" aria-label="Slide controls">
      <button type="button" data-do="slides" aria-label="All slides" onClick={() => navigate({ kind: 'deck', deck: props.deck })}><Icon d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></button>
      <button type="button" data-do="back" aria-label="Back" disabled={props.at <= 1} onClick={() => props.onStep(-1)}><Icon d="M15 5l-7 7 7 7" /></button>
      <span data-do="count">{props.at} / {props.of}</span>
      <button type="button" data-do="next" aria-label="Next" disabled={props.at >= props.of} onClick={() => props.onStep(1)}><Icon d="M9 5l7 7-7 7" /></button>
      {/* Some phones (iPhone) do not let a page go full screen: no button that does nothing. */}
      {document.fullscreenEnabled && (
        <button type="button" data-do="full" aria-label={full ? 'Leave full screen' : 'Full screen'} onClick={() => void toggleFullscreen().catch(() => {})}>
          <Icon d={full ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
        </button>
      )}
    </nav>
  )
}

const Icon = (p: { d: string }) => (
  <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={p.d} /></svg>
)
