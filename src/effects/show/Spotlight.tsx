import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { PointerTrail } from './pointer.ts'

// The slide goes dark except for a soft light on what matters. A step moves the light (and its size, and how dark the rest is);
// while presenting live, the pointer or a finger carries it around, and it drifts back to the step's target when the pointer rests.
// The text underneath is real and stays readable in a still: the dimming is a layer on top that never changes the content.

export interface SpotTarget {
  /** Centre of the light in px of the 1920x1080 slide. */
  x: number
  y: number
  /** Radii of the light in px. `r` is a circle; `w` and `h` an ellipse. Default r 260. */
  r?: number
  w?: number
  h?: number
  /** How dark the rest is, 0..1. Default the component's `dim`. */
  dim?: number
}

export interface SpotlightProps {
  children?: ReactNode
  /** The light by step id; a step you leave out keeps the one before. Use `dim: 0` for "lights on". */
  targets: Record<string, SpotTarget>
  /** How dark the rest is by default, 0..1. Default 0.88. */
  dim?: number
  /** Softness of the edge as a share of the radius. Default 0.55. */
  soft?: number
  /** Seconds a move takes. Default 1.1. */
  duration?: number
  /** Let the pointer carry the light while presenting. Default true. */
  play?: boolean
  className?: string
  style?: CSSProperties
}

export function Spotlight(props: SpotlightProps): ReactElement {
  const preview = usePreview()
  const { children, targets, dim = 0.88, soft = 0.55, duration = 1.1, play = true, className, style } = props
  const map: Record<string, number[]> = {}
  for (const [id, t] of Object.entries(targets)) map[id] = [t.x, t.y, t.w ?? t.r ?? 260, t.h ?? t.r ?? 260, t.dim ?? dim]
  if (Object.keys(map).length === 0) throw new Error('<Spotlight targets> needs at least one entry, for example { intro: { x: 960, y: 540, r: 300 } }')
  const m = useStepValue(map, { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'power2.inOut' })
  const host = useRef<HTMLDivElement>(null)
  const veil = useRef<HTMLDivElement>(null)
  const live = useRef({ x: 0, y: 0, k: 0, last: 0 })
  useLayoutEffect(() => {
    const el = host.current
    const v = veil.current
    if (!el || !v || preview) return
    const trail = new PointerTrail()
    const stop = play ? trail.attach(el) : () => {}
    const apply = () => {
      const c = m.current as number[]
      const L = live.current
      if (clock.mode === 'live') {
        const dt = Math.min(0.1, Math.max(0, (clock.ms - L.last) / 1000))
        L.last = clock.ms
        const here = trail.here
        const near = here && clock.ms - here.ms < 2200
        const kt = near ? 1 : 0
        L.k += (kt - L.k) * (1 - Math.exp(-dt * (near ? 7 : 1.6)))
        if (near) {
          L.x += (here.x - L.x) * (1 - Math.exp(-dt * 9))
          L.y += (here.y - L.y) * (1 - Math.exp(-dt * 9))
        }
      }
      const x = c[0]! + (L.x - c[0]!) * L.k
      const y = c[1]! + (L.y - c[1]!) * L.k
      const a = Math.max(0, Math.min(1, c[4]!))
      const inner = Math.max(0, 100 - soft * 100)
      v.style.background = `radial-gradient(ellipse ${c[2]}px ${c[3]}px at ${x}px ${y}px, transparent ${inner * 0.6}%, color-mix(in srgb, var(--color-bg) ${a * 100}%, transparent) 100%)`
      v.style.opacity = a <= 0.001 ? '0' : '1'
    }
    live.current.x = (m.current as number[])[0]!
    live.current.y = (m.current as number[])[1]!
    apply()
    const off1 = m.subscribe(apply)
    const off2 = clock.subscribe(apply)
    return () => {
      off1()
      off2()
      stop()
    }
  }, [m, soft, play, preview])
  return (
    <div ref={host} data-lab-play={play ? '' : undefined} className={className} style={{ position: 'absolute', inset: 0, ...style }}>
      {children}
      <div ref={veil} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 50 }} />
    </div>
  )
}
