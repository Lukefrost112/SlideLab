import { createElement, useRef } from 'react'
import type { ReactNode } from 'react'
import { ease, oneOf, useApply, useReached, useTween } from './motion.ts'

// A marker drawn behind words, or a line drawn under them. Inline, so it can sit in the middle of a sentence and wrap with it.

const KINDS = ['marker', 'underline'] as const

export interface HighlightProps {
  children: ReactNode
  /** Step id at which the marker is drawn. Leave out to draw when the slide appears. */
  at?: string
  until?: string
  /** `marker` fills behind the lower part of the letters, `underline` draws a line beneath. Default `marker`. */
  kind?: (typeof KINDS)[number]
  /** Any CSS colour. Default: the accent colour, softened. The words keep their own colour, so choose one the text reads on. */
  color?: string
  duration?: number
  delay?: number
}

export function Highlight(props: HighlightProps) {
  const { children, at, until, kind = 'marker', color = 'color-mix(in srgb, var(--color-accent) 55%, transparent)', duration = 0.7, delay = 0 } = props
  oneOf('<Highlight kind>', kind, KINDS)
  const host = useRef<HTMLSpanElement>(null)
  const target = useReached(at, until)
  const p = useTween(target, { duration, delay, from: at === undefined ? 0 : undefined, ease: 'none' })
  useApply(
    p,
    (pp) => {
      const e = ease.inOut3(pp)
      const st = host.current!.style
      st.backgroundSize = kind === 'marker' ? `${e * 100}% 52%` : `${e * 100}% 0.09em`
    },
    [kind],
  )
  const position = kind === 'marker' ? '0 82%' : '0 100%'
  return createElement(
    'span',
    {
      ref: host,
      style: {
        backgroundImage: `linear-gradient(${color}, ${color})`,
        backgroundRepeat: 'no-repeat',
        backgroundPosition: position,
        backgroundSize: '0% 52%',
        WebkitBoxDecorationBreak: 'clone',
        boxDecorationBreak: 'clone',
        padding: kind === 'marker' ? '0 0.12em' : undefined,
        margin: kind === 'marker' ? '0 -0.12em' : undefined,
      },
    },
    children,
  )
}
