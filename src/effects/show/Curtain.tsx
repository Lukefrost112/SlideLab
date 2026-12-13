import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement, ReactNode } from 'react'
import { useStepValue } from '../../core/steps.ts'
import { prefersReducedMotion } from '../layerContext.ts'

// Two curtains that part to show what is behind them, and close again. Folds are drawn with gradients, the content is plain.

export interface CurtainProps {
  /** What is revealed. */
  children?: ReactNode
  /** How open the curtains are by step id: 0 closed, 1 fully open. A step you leave out keeps the one before. */
  open: Record<string, number>
  /** `sides` parts left and right (default), `rise` lifts one curtain up. */
  kind?: 'sides' | 'rise'
  /** CSS colour of the cloth. Default a deep red mixed from the accent. */
  color?: string
  duration?: number
  className?: string
  style?: CSSProperties
}

/** Folds: a repeating soft stripe, wider at the bottom than at the top so the cloth seems gathered. */
function cloth(color: string, side: 'l' | 'r' | 't'): CSSProperties {
  const fold = `repeating-linear-gradient(${side === 't' ? '0deg' : '90deg'}, rgba(0,0,0,0.38) 0, rgba(0,0,0,0) 38px, rgba(255,255,255,0.10) 62px, rgba(0,0,0,0.30) 96px)`
  return { background: `${fold}, ${color}`, boxShadow: side === 'l' ? '24px 0 60px rgba(0,0,0,0.6)' : side === 'r' ? '-24px 0 60px rgba(0,0,0,0.6)' : '0 24px 60px rgba(0,0,0,0.6)' }
}

export function Curtain(props: CurtainProps): ReactElement {
  const { children, open, kind = 'sides', color = 'color-mix(in srgb, var(--color-accent) 55%, #1a0505)', duration = 1.6, className, style } = props
  const m = useStepValue(open, { duration: prefersReducedMotion() ? 0.15 : duration, ease: 'power3.inOut' })
  const a = useRef<HTMLDivElement>(null)
  const b = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const draw = () => {
      const o = m.current as number
      if (kind === 'rise') {
        if (a.current) a.current.style.transform = `translate3d(0, ${-o * 104}%, 0) scaleY(${1 - 0.12 * o})`
      } else {
        // each curtain slides aside and gathers (narrower) as it goes
        if (a.current) a.current.style.transform = `translate3d(${-o * 92}%, 0, 0) scaleX(${1 - 0.5 * o})`
        if (b.current) b.current.style.transform = `translate3d(${o * 92}%, 0, 0) scaleX(${1 - 0.5 * o})`
      }
    }
    draw()
    return m.subscribe(draw)
  }, [m, kind])
  const fill: CSSProperties = { position: 'absolute', top: 0, bottom: 0 }
  return (
    <div className={className} style={{ position: 'absolute', inset: 0, overflow: 'hidden', ...style }}>
      <div data-lab-allow="text-covered contrast" style={{ position: 'absolute', inset: 0 }}>{children}</div>
      {kind === 'rise' ? (
        <div ref={a} aria-hidden="true" style={{ ...fill, left: 0, right: 0, transformOrigin: '50% 0', ...cloth(color, 't') }} />
      ) : (
        <>
          <div ref={a} aria-hidden="true" style={{ ...fill, left: 0, width: '50%', transformOrigin: '0 50%', ...cloth(color, 'l') }} />
          <div ref={b} aria-hidden="true" style={{ ...fill, right: 0, width: '50%', transformOrigin: '100% 50%', ...cloth(color, 'r') }} />
        </>
      )}
    </div>
  )
}
