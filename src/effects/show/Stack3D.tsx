import { Children, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { useStepValue } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { prefersReducedMotion } from '../layerContext.ts'

// Cards in a deep 3D stack or a ring. A step brings one card to the front; the others fall back in depth (stack) or around the ring.
// Cards are ordinary elements (any content), so they stay real text. Where card `i` sits is a function of one number: the (fractional)
// index of the card at the front, which is tweened by the step with the lab clock.

export interface Stack3DProps {
  /** One child per card. */
  children: ReactNode
  /** Which card is in front, by step id (0 is the first child). A step you leave out keeps the one before. */
  front: Record<string, number>
  /** `stack` puts the others behind, fanned up and to the side; `ring` puts all of them on a ring. Default `stack`. */
  layout?: 'stack' | 'ring'
  /** Card size in px. Default 760 x 440. */
  card?: [number, number]
  /** Centre of the stack in the slide, px. Default the middle. */
  at?: [number, number]
  /** Depth between cards in `stack` (px), or ring radius in `ring`. Default 260 / 900. */
  gap?: number
  /** Eye distance in px. Default 2400. */
  perspective?: number
  duration?: number
  className?: string
  style?: CSSProperties
}

/** Pose of a card `d` places behind the front card (negative: already passed, in front of it). Pure, for tests. */
export function stackPose(d: number, gap: number): { x: number; y: number; z: number; ry: number; opacity: number } {
  const a = Math.abs(d)
  if (d < 0) {
    // passed: swings up and out through the viewer, fading
    const q = Math.min(1, -d)
    return { x: -q * 380, y: -q * 460, z: q * 700, ry: q * 22, opacity: 1 - q }
  }
  return { x: a * 120, y: -a * 78, z: -a * gap, ry: -10 - a * 0, opacity: Math.max(0, 1 - a * 0.18) }
}

/** Pose on a ring of `n` cards: card `d` places from the front goes round by 360/n degrees each. */
export function ringPose(d: number, n: number, radius: number): { x: number; z: number; ry: number } {
  const th = (d / n) * Math.PI * 2
  return { x: Math.sin(th) * radius, z: Math.cos(th) * radius - radius, ry: (th * 180) / Math.PI }
}

export function Stack3D(props: Stack3DProps): ReactElement {
  const preview = usePreview()
  const { children, front, layout = 'stack', card = [760, 440], at = [960, 540], perspective = 2400, duration = 1.1, className, style } = props
  const gap = props.gap ?? (layout === 'ring' ? 900 : 260)
  const kids = Children.toArray(children)
  const n = kids.length
  const map: Record<string, number> = {}
  for (const [id, v] of Object.entries(front)) map[id] = v
  const m = useStepValue(map, { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'power3.inOut' })
  const els = useRef<(HTMLDivElement | null)[]>([])
  useLayoutEffect(() => {
    if (preview) return
    const draw = () => {
      const f = m.current as number
      els.current.forEach((el, i) => {
        if (!el) return
        let d = i - f
        if (layout === 'ring') {
          d = ((((d + n / 2) % n) + n) % n) - n / 2
          const p = ringPose(d, n, gap)
          el.style.transform = `translate3d(${p.x}px, 0, ${p.z}px) rotateY(${p.ry}deg)`
          el.style.opacity = String(Math.abs(d) > n / 2 - 0.5 ? 0.0 + (n / 2 - Math.abs(d)) / 0.5 : 1)
          el.style.zIndex = String(Math.round(1000 + p.z))
        } else {
          const p = stackPose(d, gap)
          el.style.transform = `translate3d(${p.x}px, ${p.y}px, ${p.z}px) rotateY(${p.ry}deg)`
          el.style.opacity = String(p.opacity)
          el.style.zIndex = String(1000 - Math.round(Math.abs(d) * 10))
          el.style.visibility = p.opacity <= 0.01 ? 'hidden' : ''
        }
      })
    }
    draw()
    return m.subscribe(draw)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, layout, gap, n, preview])
  void clock
  return (
    <div className={className} style={{ position: 'absolute', inset: 0, perspective: `${perspective}px`, perspectiveOrigin: `${(at[0] / 1920) * 100}% ${(at[1] / 1080) * 100}%`, ...style }}>
      <div style={{ position: 'absolute', left: at[0] - card[0] / 2, top: at[1] - card[1] / 2, width: card[0], height: card[1], transformStyle: 'preserve-3d' }}>
        {kids.map((k, i) => (
          <div key={i} data-lab-allow="text-covered text-overlap contrast off-stage text-clipped" ref={(el) => { els.current[i] = el }} style={{ position: 'absolute', inset: 0, backfaceVisibility: 'hidden' }}>
            {k}
          </div>
        ))}
      </div>
    </div>
  )
}
