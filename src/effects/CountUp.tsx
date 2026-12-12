import { createElement, useRef } from 'react'
import type { CSSProperties } from 'react'
import { ease, useApply, useReached, useTween } from './motion.ts'

// A number that counts to its value. Tabular figures, so the width does not wobble while it runs.

export interface CountUpProps {
  /** The value it settles at. */
  to: number
  /** The value it starts at. Default 0. */
  from?: number
  /** Digits after the decimal point. Default 0. */
  decimals?: number
  prefix?: string
  suffix?: string
  /** Thousands separator. Default none; use `,` or a thin space. */
  separator?: string
  /** Step id at which it counts. Leave out to count when the slide appears. */
  at?: string
  until?: string
  duration?: number
  delay?: number
  as?: string
  className?: string
  style?: CSSProperties
}

export function format(v: number, decimals: number, separator: string): string {
  const [int, frac] = Math.abs(v).toFixed(decimals).split('.')
  const grouped = separator ? int!.replace(/\B(?=(\d{3})+(?!\d))/g, separator) : int
  return `${v < 0 ? '-' : ''}${grouped}${frac ? `.${frac}` : ''}`
}

export function CountUp(props: CountUpProps) {
  const { to, from = 0, decimals = 0, prefix = '', suffix = '', separator = '', at, until, duration = 1.8, delay = 0, as = 'span', className, style } = props
  const host = useRef<HTMLElement>(null)
  const target = useReached(at, until)
  const p = useTween(target, { duration, delay, from: at === undefined ? 0 : undefined, ease: 'none' })
  useApply(
    p,
    (pp) => {
      const v = from + (to - from) * ease.out5(pp)
      host.current!.textContent = `${prefix}${format(pp >= 1 ? to : v, decimals, separator)}${suffix}`
    },
    [to, from, decimals, prefix, suffix, separator],
  )
  return createElement(as, { ref: host, className, style: { fontVariantNumeric: 'tabular-nums', ...style } })
}
