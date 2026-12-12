import { createElement, useRef } from 'react'
import type { ReactNode, SVGAttributes } from 'react'
import { clamp01, ease, oneOf, useApply, useReached, useTween } from './motion.ts'

// Strokes that draw themselves on. Put SVG shapes inside; every path, line, polyline, polygon, circle, ellipse
// and rect that has a stroke is drawn in document order. Filled shapes fade their fill in as the stroke finishes.

const ORDER = ['together', 'one-by-one'] as const

export interface DrawProps extends Omit<SVGAttributes<SVGSVGElement>, 'children'> {
  children: ReactNode
  /** Step id at which it draws. Leave out to draw when the slide appears. */
  at?: string
  until?: string
  /** Seconds for the whole drawing. Default 1.6. */
  duration?: number
  delay?: number
  /** `one-by-one` (default) draws each stroke after the one before, `together` draws all at once. */
  order?: (typeof ORDER)[number]
}

const SHAPES = 'path, line, polyline, polygon, circle, ellipse, rect'

export function Draw(props: DrawProps) {
  const { children, at, until, duration = 1.6, delay = 0, order = 'one-by-one', ...svg } = props
  oneOf('<Draw order>', order, ORDER)
  const host = useRef<SVGSVGElement>(null)
  const target = useReached(at, until)
  const p = useTween(target, { duration, delay, from: at === undefined ? 0 : undefined, ease: 'none' })
  useApply(
    p,
    (pp) => {
      const shapes = [...(host.current?.querySelectorAll<SVGGeometryElement>(SHAPES) ?? [])].filter((s) => {
        const cs = getComputedStyle(s)
        return cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0
      })
      const n = shapes.length
      shapes.forEach((s, i) => {
        // each stroke gets a slice of the time, overlapping the next a little
        const span = order === 'together' ? 1 : 1.6 / (n + 0.6)
        const start = order === 'together' ? 0 : (i * (1 - span)) / Math.max(1, n - 1)
        const raw = clamp01((pp - start) / span)
        const e = ease.inOut3(raw)
        s.setAttribute('pathLength', '1')
        if (pp >= 1) {
          s.style.strokeDasharray = s.style.strokeDashoffset = s.style.opacity = ''
          s.style.fillOpacity = ''
        } else {
          s.style.strokeDasharray = '1 2'
          s.style.strokeDashoffset = String(1 - e)
          s.style.opacity = raw <= 0 ? '0' : ''
          const hasFill = getComputedStyle(s).fill !== 'none'
          s.style.fillOpacity = hasFill ? String(clamp01((raw - 0.7) / 0.3)) : ''
        }
      })
    },
    [order, children],
  )
  return createElement('svg', { ref: host, ...svg }, children)
}
