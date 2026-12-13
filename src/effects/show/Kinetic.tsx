import { createElement, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactElement } from 'react'
import { clock } from '../../core/clock.ts'
import { useStep, useStepValue } from '../../core/steps.ts'
import type { MotionRef } from '../../core/steps.ts'
import { usePreview } from '../../core/preview.ts'
import { ease, useApply, useReached, useTween } from '../motion.ts'
import { prefersReducedMotion } from '../layerContext.ts'
import { fitSize, reelOffsets, tickerOffset, waveOffset } from './kinetic.ts'

// Type that moves for its own sake. All of it is a function of the lab clock and the step; the text stays real text.

// ---------------------------------------------------------------- WaveType

export interface WaveTypeProps {
  text: string
  /** How much of the wave there is by step id, 0 (still) to 1. A step you leave out keeps the one before. Default always 1. */
  amount?: Record<string, number>
  /** Height of the wave in em. Default 0.14. */
  amplitude?: number
  /** Waves per second. Default 0.7. */
  speed?: number
  /** Phase between neighbouring letters, in waves per letter. Default 0.5. */
  phase?: number
  as?: string
  className?: string
  style?: CSSProperties
}

/** Letters that ride a travelling wave. Reduced motion holds the letters still. */
export function WaveType(props: WaveTypeProps): ReactElement {
  const { text, amount, amplitude = 0.14, speed = 0.7, phase = 0.5, as = 'span', className, style } = props
  const here = useStep().id
  const m = useStepValue(amount ?? { [here]: 1 }, { duration: 0.8, ease: 'power1.inOut' })
  const host = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const chars = [...el.querySelectorAll<HTMLElement>('[data-ch]')]
    const draw = () => {
      const a = prefersReducedMotion() ? 0 : (m.current as number)
      const t = clock.seconds
      chars.forEach((c, i) => {
        const y = waveOffset(i, t, amplitude, speed, a, phase)
        c.style.transform = a === 0 ? '' : `translate(0, ${y.toFixed(4)}em)`
      })
    }
    draw()
    const o1 = m.subscribe(draw)
    const o2 = clock.subscribe(draw)
    return () => {
      o1()
      o2()
    }
  }, [m, amplitude, speed, phase, text])
  let i = 0
  const words = text.split(/(\s+)/)
  return createElement(
    as,
    { ref: host, className, style },
    words.map((w, wi) =>
      /^\s+$/.test(w) ? (
        w
      ) : (
        <span key={wi} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
          {[...w].map((ch) => (
            <span key={i} data-ch={i++} style={{ display: 'inline-block' }}>
              {ch}
            </span>
          ))}
        </span>
      ),
    ),
  )
}

// ---------------------------------------------------------------- RollNumber

export interface RollNumberProps {
  /** The number by step id; it rolls to the new value like an odometer. */
  value: Record<string, number>
  /** Digits shown (leading zeros are kept). Default: as many as the biggest value needs. */
  digits?: number
  /** Digits after the decimal point. Default 0. */
  decimals?: number
  /** Seconds a roll takes. Default 1.6. */
  duration?: number
  /** Text before and after, for example a unit. */
  prefix?: string
  suffix?: string
  className?: string
  style?: CSSProperties
}

/** An odometer: each digit is a reel that scrolls; a reel waits on its digit until the reel below it rolls over. */
export function RollNumber(props: RollNumberProps): ReactElement {
  const { value, decimals = 0, duration = 1.6, prefix, suffix, className, style } = props
  const scale = 10 ** decimals
  const biggest = Math.max(...Object.values(value).map((v) => Math.abs(v)))
  const digits = props.digits ?? Math.max(1, String(Math.round(biggest * scale)).length)
  const m = useStepValue(value, { duration: prefersReducedMotion() ? 0.1 : duration, ease: 'power3.inOut' })
  const reels = useRef<(HTMLElement | null)[]>([])
  const draw = (v: number) => {
    const offs = reelOffsets(Math.round(v * scale * 1000) / 1000, digits)
    offs.forEach((o, k) => {
      const el = reels.current[digits - 1 - k]
      if (!el) return
      el.style.transform = `translate(0, ${-o}em)`
      // only the digits that can be seen exist: the text is the number, in a still and in a PDF
      for (let j = 0; j < el.children.length; j++) (el.children[j] as HTMLElement).style.display = Math.abs(j - o) < 1.001 && !(j === 10 && o < 8) ? '' : 'none'
    })
  }
  useLayoutEffect(() => {
    draw(m.current as number)
    return m.subscribe(draw)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, digits, scale])
  const cols: ReactElement[] = []
  for (let k = 0; k < digits; k++) {
    if (decimals > 0 && k === digits - decimals) cols.push(<span key="dot" style={{ display: 'inline-block', lineHeight: 1 }}>.</span>)
    cols.push(
      <span key={k} style={{ display: 'inline-block', height: '1em', lineHeight: 1, overflow: 'hidden', verticalAlign: 'top', width: '0.62em', textAlign: 'center' }}>
        <span ref={(el) => { reels.current[k] = el }} data-lab-allow="text-clipped off-stage text-overlap outside-safe-area" style={{ display: 'block', position: 'relative', height: '1em' }}>
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d, j) => (
            <span key={j} style={{ position: 'absolute', left: 0, right: 0, top: `${j}em`, height: '1em', lineHeight: 1 }}>{d}</span>
          ))}
        </span>
      </span>,
    )
  }
  return (
    <span className={className} style={{ display: 'inline-flex', alignItems: 'flex-start', lineHeight: 1, fontVariantNumeric: 'tabular-nums', ...style }} aria-label={`${prefix ?? ''}${Object.values(value).at(-1)}${suffix ?? ''}`}>
      {prefix && <span>{prefix}</span>}
      {cols}
      {suffix && <span>{suffix}</span>}
    </span>
  )
}

// ---------------------------------------------------------------- StackType

export interface StackTypeProps {
  /** One line per entry. Every line is sized so that all of them are exactly `width` wide. */
  lines: string[]
  /** Width of the block in px. Default 1200. */
  width?: number
  /** Step id at which the lines start to arrive. Leave out to play when the slide appears. */
  at?: string
  /** Seconds between lines. Default 0.18. */
  stagger?: number
  /** Seconds a line takes. Default 0.8. */
  duration?: number
  weight?: number
  /** Gap between lines as a share of the line height. Default -0.08 (tight). */
  gap?: number
  className?: string
  style?: CSSProperties
}

/** A poster of lines, each scaled to the same width, arriving one after another from below out of a mask. */
export function StackType(props: StackTypeProps): ReactElement {
  const preview = usePreview()
  const { lines, width = 1200, at, stagger = 0.18, duration = 0.8, weight = 800, gap = -0.08, className, style } = props
  const host = useRef<HTMLDivElement>(null)
  const target = useReached(at)
  const p = useTween(target, { duration: duration + stagger * Math.max(0, lines.length - 1), from: at === undefined ? 0 : undefined, ease: 'none' })
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const fit = () => {
      el.querySelectorAll<HTMLElement>('[data-line]').forEach((row) => {
        const inner = row.firstElementChild as HTMLElement
        inner.style.fontSize = '100px'
        const natural = inner.getBoundingClientRect().width / (el.getBoundingClientRect().width / el.offsetWidth || 1)
        inner.style.fontSize = `${fitSize(100, natural, width)}px`
        row.style.height = `${fitSize(100, natural, width) * (1 + gap)}px`
      })
    }
    fit()
    void document.fonts?.ready.then(fit)
  }, [lines.join('|'), width, gap, weight])
  useApply(
    p,
    (pp) => {
      const rows = [...(host.current?.querySelectorAll<HTMLElement>('[data-line]') ?? [])]
      const total = duration + stagger * Math.max(0, rows.length - 1)
      rows.forEach((row, i) => {
        const raw = pp >= 1 ? 1 : Math.min(1, Math.max(0, (pp * total - i * stagger) / duration))
        const inner = row.firstElementChild as HTMLElement
        inner.style.transform = raw >= 1 ? '' : `translate3d(0, ${(1 - ease.out5(raw)) * 110}%, 0)`
      })
    },
    [lines.join('|')],
  )
  void preview
  return (
    <div ref={host} className={className} style={{ width, ...style }}>
      {lines.map((l, i) => (
        <div key={i} data-line="" data-lab-allow="text-clipped text-covered off-stage text-overlap" style={{ overflow: 'hidden', whiteSpace: 'nowrap', lineHeight: 1 }}>
          <div style={{ display: 'inline-block', fontWeight: weight, lineHeight: 1, letterSpacing: '-0.03em' }}>{l}</div>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------- Ticker

export interface TickerProps {
  items: string[]
  /** Laps per second, by step id (0 stops it). Default 0.08. */
  speed?: number | Record<string, number>
  /** Text between items. Default a bullet. */
  separator?: string
  className?: string
  style?: CSSProperties
}

/** A band of text that scrolls round and round, as on a news channel. */
export function Ticker(props: TickerProps): ReactElement {
  const { items, separator = '•', className, style } = props
  const here = useStep().id
  const speed: Record<string, number> = typeof props.speed === 'object' ? props.speed : { [here]: props.speed ?? 0.08 }
  const m: MotionRef<number> = useStepValue(speed, { duration: 0.8, ease: 'power1.inOut' })
  const track = useRef<HTMLDivElement>(null)
  const phase = useRef({ pos: 0, last: 0 })
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const draw = () => {
      const lap = (el.firstElementChild as HTMLElement | null)?.offsetWidth ?? 1
      // position is the integral of speed: advance by speed * dt on the lab clock (a still has a fixed time, so a fixed place)
      const t = clock.seconds
      const dt = Math.max(0, t - phase.current.last)
      phase.current.last = t
      if (clock.mode === 'manual') phase.current.pos = tickerOffset(t, m.current as number, 1)
      else phase.current.pos = (phase.current.pos + (m.current as number) * dt) % 1
      el.style.transform = `translate3d(${-phase.current.pos * lap}px, 0, 0)`
    }
    draw()
    return clock.subscribe(draw)
  }, [m])
  const one = items.flatMap((it, i) => [<span key={`a${i}`}>{it}</span>, <span key={`s${i}`} style={{ margin: '0 0.7em', opacity: 0.6 }}>{separator}</span>])
  return (
    <div className={className} style={{ overflow: 'hidden', whiteSpace: 'nowrap', ...style }}>
      <div ref={track} data-lab-allow="text-clipped off-stage contrast outside-safe-area" style={{ display: 'inline-flex', willChange: 'transform' }}>
        <span style={{ display: 'inline-flex' }}>{one}</span>
        {clock.mode === 'live' && <span style={{ display: 'inline-flex' }} aria-hidden="true">{one}</span>}
        {clock.mode === 'live' && <span style={{ display: 'inline-flex' }} aria-hidden="true">{one}</span>}
      </div>
    </div>
  )
}
