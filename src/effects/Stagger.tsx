import { createElement, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { clamp01, ease, oneOf, useApply, useReached, useTween } from './motion.ts'

// The children of one element arriving one after another. Nothing is wrapped or cloned: the direct children
// are moved as they are, and at the end their own styles are left alone.

const EFFECTS = ['rise', 'drop', 'deep', 'fade', 'scale', 'slide', 'clip'] as const
const FROM = ['start', 'end', 'center', 'edges'] as const

export interface StaggerProps {
  children: ReactNode
  /** `rise` (up and in), `drop` (falls in from above), `deep` (comes forward out of the depth), `fade`, `scale`, `slide` (from the left) or `clip` (revealed from the bottom edge). Default `rise`. */
  effect?: (typeof EFFECTS)[number]
  /** Step id at which they arrive. Leave out to play when the slide appears. */
  at?: string
  until?: string
  /** Seconds between children. Default 0.09. */
  stagger?: number
  /** Seconds each child takes. Default 0.7. */
  duration?: number
  delay?: number
  /** Which child goes first. Default `start`. */
  from?: (typeof FROM)[number]
  /** Distance for rise and slide, in px. Default 40. */
  distance?: number
  as?: string
  className?: string
  style?: CSSProperties
}

export function Stagger(props: StaggerProps) {
  const { children, effect = 'rise', at, until, stagger = 0.09, duration = 0.7, delay = 0, from = 'start', distance = 40, as = 'div', className, style } = props
  oneOf('<Stagger effect>', effect, EFFECTS)
  oneOf('<Stagger from>', from, FROM)
  const host = useRef<HTMLElement>(null)
  const target = useReached(at, until)
  const n = () => host.current?.children.length ?? 1
  const p = useTween(target, { duration: duration + 12 * stagger, delay, from: at === undefined ? 0 : undefined, ease: 'none' })
  useApply(
    p,
    (pp) => {
      const kids = [...(host.current?.children ?? [])] as HTMLElement[]
      const count = kids.length
      const total = duration + Math.max(0, count - 1) * stagger
      void n
      kids.forEach((el, i) => {
        const order = from === 'start' ? i : from === 'end' ? count - 1 - i : from === 'center' ? Math.abs(i - (count - 1) / 2) : (count - 1) / 2 - Math.abs(i - (count - 1) / 2)
        const raw = pp >= 1 ? 1 : clamp01((pp * total - order * stagger) / duration)
        apply(el, raw, effect, distance)
      })
    },
    [effect, stagger, duration, from, distance, children],
  )
  return createElement(as, { ref: host, className, style }, children)
}

function apply(el: HTMLElement, raw: number, effect: (typeof EFFECTS)[number], distance: number): void {
  const st = el.style
  if (raw >= 1) {
    st.transform = st.opacity = st.clipPath = st.visibility = ''
    return
  }
  if (raw <= 0) {
    st.visibility = 'hidden'
    return
  }
  st.visibility = ''
  const e = ease.out4(raw)
  switch (effect) {
    case 'rise':
      st.opacity = String(clamp01(e * 1.6))
      st.transform = `translate3d(0, ${(1 - e) * distance}px, 0)`
      break
    case 'drop':
      st.opacity = String(clamp01(e * 1.6))
      st.transform = `translate3d(0, ${-(1 - e) * distance}px, 0)`
      break
    case 'deep':
      st.opacity = String(clamp01(e * 1.6))
      st.transform = `perspective(900px) translate3d(0, ${(1 - e) * distance * 0.5}px, ${-(1 - e) * distance * 9}px)`
      break
    case 'fade':
      st.opacity = String(ease.out3(raw))
      break
    case 'scale':
      st.opacity = String(clamp01(e * 1.6))
      st.transform = `scale(${0.88 + 0.12 * ease.back(raw)})`
      break
    case 'slide':
      st.opacity = String(clamp01(e * 1.6))
      st.transform = `translate3d(${-(1 - e) * distance * 1.5}px, 0, 0)`
      break
    case 'clip':
      st.clipPath = `inset(0 0 ${(1 - e) * 100}% 0)`
      st.transform = `translate3d(0, ${(1 - e) * distance * 0.4}px, 0)`
      break
  }
}
