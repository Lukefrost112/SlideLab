import { Children, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { useStepValue } from '../../core/steps.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { pieceProgress, scatterPose } from './kinetic.ts'

// An exploded view that comes together: each child starts scattered in space (seeded, so it is always the same), turned and out of focus,
// and flies to its place, one after another. Go back and it falls apart again. Children keep their own layout and are real elements.

export interface AssembleProps {
  children: ReactNode
  /** 1 is assembled, 0 is scattered, by step id. A step you leave out keeps the one before. */
  assembled: Record<string, number>
  /** How far pieces start from their place, px. Default 900. */
  spread?: number
  /** Share of the time over which the pieces start (0 all at once, 1 one after another). Default 0.6. */
  stagger?: number
  seed?: number
  duration?: number
  perspective?: number
  className?: string
  style?: CSSProperties
}

export function Assemble(props: AssembleProps): ReactElement {
  const { children, assembled, spread = 900, stagger = 0.6, seed = 1, duration = 1.8, perspective = 1800, className, style } = props
  const kids = Children.toArray(children)
  const n = kids.length
  const m = useStepValue(assembled, { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'none' })
  const els = useRef<(HTMLDivElement | null)[]>([])
  useLayoutEffect(() => {
    const draw = () => {
      const p = m.current as number
      els.current.forEach((el, i) => {
        if (!el) return
        const q = pieceProgress(p, i, n, stagger)
        if (q >= 1) {
          el.style.transform = ''
          el.style.opacity = ''
          el.style.filter = ''
          return
        }
        const e = 1 - (1 - q) ** 3
        const s = scatterPose(i, seed, spread)
        const k = 1 - e
        el.style.transform = `translate3d(${s.x * k}px, ${s.y * k}px, ${s.z * k}px) rotateX(${s.rx * k}deg) rotateY(${s.ry * k}deg) rotateZ(${s.rz * k}deg)`
        el.style.opacity = String(Math.min(1, 0.15 + e * 1.6))
        el.style.filter = k > 0.02 ? `blur(${(k * 6).toFixed(2)}px)` : ''
      })
    }
    draw()
    return m.subscribe(draw)
  }, [m, n, spread, stagger, seed])
  return (
    <div className={className} style={{ position: 'absolute', inset: 0, perspective: `${perspective}px`, ...style }}>
      <div style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d' }}>
        {kids.map((k, i) => (
          <div key={i} data-lab-allow="text-overlap text-covered off-stage contrast outside-safe-area text-clipped" ref={(el) => { els.current[i] = el }} style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', willChange: 'transform' }}>
            {k}
          </div>
        ))}
      </div>
    </div>
  )
}
