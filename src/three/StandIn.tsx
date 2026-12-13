import { Component, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { useStep } from '../core/steps.ts'
import { useStills } from '../core/stills.ts'
import { SceneRuntime, setLatestScene } from './runtime.ts'
import { isNoWebglError } from './webgl.ts'

// What <Scene> shows when the browser cannot draw it: the still picture of this step if `lab stills` made one, else an empty area.
// Live use only. Nothing here keeps time: a picture is replaced when the next one is ready, never faded on a timer.

/** The same box as the canvas. No text, no panel, no error: a deck must read without its model. */
export function StandIn(props: { style?: CSSProperties }) {
  // Nothing flies, so a title does not wait for a camera (see titleDelay).
  useLayoutEffect(() => {
    const stub = new SceneRuntime()
    stub.level = 'still'
    setLatestScene(stub)
    return () => setLatestScene(null)
  }, [])
  return (
    <div data-lab3d-scene="" data-lab3d-standin="" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...props.style }}>
      <StandInPicture />
    </div>
  )
}

/** Lightweight stand-in for Presenter / Overview previews: shows pre-rendered WebP stills with zero extra WebGL contexts. */
export function PreviewStandIn(props: { style?: CSSProperties }) {
  return (
    <div data-lab3d-scene="" data-lab3d-preview="" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...props.style }}>
      <StandInPicture fallback />
    </div>
  )
}

/** Fills the scene box it sits in with the picture of the current step. The first scene of a slide has pictures; a second one has none (its picture would be the first one's). */
export function StandInPicture(props: { fallback?: boolean } = {}) {
  const step = useStep()
  const stills = useStills()
  const wrap = useRef<HTMLDivElement>(null)
  const [first, setFirst] = useState(false)
  const [url, setUrl] = useState<string | null>(null)
  useLayoutEffect(() => {
    const host = wrap.current?.closest('[data-lab3d-scene]')
    const all = host?.closest('.slide')?.querySelectorAll('[data-lab3d-scene]')
    setFirst(!!host && !!all && all[0] === host)
  }, [])
  const id = step.id
  useEffect(() => {
    const load = first ? stills?.[id] : undefined
    if (!load) { setUrl(null); return }
    let alive = true
    // The old picture stays until the new one can be drawn at once, so that a step change never shows an empty frame.
    void load().then(async (u) => {
      if (u) await decoded(u)
      if (alive) setUrl(u)
    })
    return () => { alive = false }
  }, [first, stills, id])
  return (
    <div ref={wrap} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', ...(props.fallback && !url ? { background: 'rgba(255,255,255,0.06)' } : undefined) }}>
      {url ? <img data-lab3d-picture={id} src={url} alt="" aria-hidden="true" draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'fill', userSelect: 'none' }} /> : null}
    </div>
  )
}

/** Resolves when the browser has the picture ready to paint, or when it will not come (the picture is then simply not shown). */
function decoded(url: string): Promise<void> {
  const img = new Image()
  img.src = url
  return (typeof img.decode === 'function' ? img.decode() : new Promise<void>((ok) => { img.onload = img.onerror = () => ok() })).catch(() => undefined)
}

/**
 * Around the canvas. three throws while the canvas is being made when the browser has no WebGL (the probe passed but the context
 * could not be had: too many contexts, a blocklisted card); that and nothing else asks the Scene for the stand-in. Every other error is
 * the slide's own and goes on up to the slide's panel. In the lab's clock mode nothing is caught: there it must fail.
 */
export class CanvasBoundary extends Component<{ live: boolean; onNoWebgl: () => void; children: ReactNode }, { error: unknown; failed: boolean }> {
  state = { error: null as unknown, failed: false }
  static getDerivedStateFromError(error: unknown) {
    return { error, failed: true }
  }
  componentDidCatch(error: unknown) {
    if (this.props.live && isNoWebglError(error)) this.props.onNoWebgl()
  }
  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.live && isNoWebglError(this.state.error)) return null
    throw this.state.error
  }
}
