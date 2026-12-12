import { createElement, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { ease, oneOf, useApply, useReached, useTween } from './motion.ts'

// Reveal content through a shape: a wipe, a circle that opens, or a polygon that grows from a few points to the whole box.

const SHAPES = ['wipe', 'circle', 'polygon'] as const
const FROM = ['left', 'right', 'top', 'bottom'] as const

export interface MaskProps {
  children: ReactNode
  /** `wipe` (soft-edged), `circle` or `polygon`. Default `wipe`. */
  shape?: (typeof SHAPES)[number]
  /** Direction of a wipe, default `left` (moves from left to right). */
  from?: (typeof FROM)[number]
  /** Centre of a circle, as percentages of the box. Default 50 50. */
  origin?: [number, number]
  /** For `polygon`: the full outline as percentages, and the small outline it grows from (same number of points). */
  points?: [number, number][]
  fromPoints?: [number, number][]
  /** Step id at which it opens. Leave out to open when the slide appears. */
  at?: string
  until?: string
  duration?: number
  delay?: number
  className?: string
  style?: CSSProperties
}

export function Mask(props: MaskProps) {
  const { children, shape = 'wipe', from = 'left', origin = [50, 50], at, until, duration = 1.1, delay = 0, className, style } = props
  oneOf('<Mask shape>', shape, SHAPES)
  oneOf('<Mask from>', from, FROM)
  const full = props.points ?? [[0, 0], [100, 0], [100, 100], [0, 100]]
  const small = props.fromPoints ?? full.map(([x, y]) => [50 + (x - 50) * 0.12, 50 + (y - 50) * 0.12] as [number, number])
  if (small.length !== full.length) throw new Error('<Mask>: points and fromPoints need the same number of points')
  const host = useRef<HTMLDivElement>(null)
  const target = useReached(at, until)
  const p = useTween(target, { duration, delay, from: at === undefined ? 0 : undefined, ease: 'none' })
  useApply(
    p,
    (pp) => {
      const el = host.current!
      const st = el.style as CSSStyleDeclaration & { webkitMaskImage: string }
      st.clipPath = st.maskImage = st.webkitMaskImage = ''
      if (pp >= 1) return
      const e = ease.inOut3(pp)
      if (shape === 'circle') {
        const r = e * 150 // percent of the box's diagonal-ish; 150 covers every corner from any centre
        st.clipPath = `circle(${r}% at ${origin[0]}% ${origin[1]}%)`
      } else if (shape === 'polygon') {
        st.clipPath = `polygon(${full.map(([x, y], i) => `${small[i]![0]! + (x - small[i]![0]!) * e}% ${small[i]![1]! + (y - small[i]![1]!) * e}%`).join(', ')})`
      } else {
        const v = -16 + 116 * e
        const dir = { left: '90deg', right: '270deg', top: '180deg', bottom: '0deg' }[from]
        st.maskImage = st.webkitMaskImage = `linear-gradient(${dir}, #000 ${v}%, transparent ${v + 16}%)`
      }
    },
    [shape, from, origin[0], origin[1], props.points, props.fromPoints],
  )
  return createElement('div', { ref: host, className, style }, children)
}
