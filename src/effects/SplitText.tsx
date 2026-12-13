import { createElement, useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { trackAsset } from '../core/assets.ts'
import { random } from '../core/random.ts'
import { clamp01, ease, oneOf, useApply, useReached, useTween } from './motion.ts'

// Text that arrives piece by piece. The words are real text in the DOM (selectable, in reading order, one aria-label
// for the whole), cut into spans by script. Everything on screen is a function of one number, so it settles, seeks and reverses.

const BY = ['chars', 'words', 'lines'] as const
const EFFECTS = ['rise', 'drop', 'fade', 'blur', 'scramble', 'weight'] as const
const WEIGHTS = [400, 500, 600, 700, 800] as const
const GLYPHS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=?'

export interface SplitTextProps {
  /** The text. A string, so that it can be cut up. */
  children: string
  /** What the pieces are. Default `words`. */
  by?: (typeof BY)[number]
  /** `rise` slides each piece up out of a mask, `drop` lets it fall in from above through a mask, `fade` and `blur` come in softly, `scramble` resolves letter by letter, `weight` thickens. Default `rise`. */
  effect?: (typeof EFFECTS)[number]
  /** Step id at which it plays; before that the text is hidden. Leave out to play when the slide appears. */
  at?: string
  /** Step id at which it hides again. */
  until?: string
  /** Seconds between one piece and the next. Defaults suit the piece size. */
  stagger?: number
  /** Seconds each piece takes. Default 0.8. */
  duration?: number
  /** Seconds to wait first. */
  delay?: number
  /** For `weight`: the weight it settles at. Default 800 (it starts at 400). */
  weight?: (typeof WEIGHTS)[number]
  as?: string
  className?: string
  style?: CSSProperties
}

interface Unit { el: HTMLElement; mask: HTMLElement | null; line: number; text: string; width: number }

export function SplitText(props: SplitTextProps) {
  const { children: text, by = 'words', effect = 'rise', at, until, delay = 0, duration = 0.8, weight = 800, as = 'div', className, style } = props
  oneOf('<SplitText by>', by, BY)
  oneOf('<SplitText effect>', effect, EFFECTS)
  if (typeof text !== 'string') throw new Error('<SplitText> takes a string as its child, for example <SplitText>Hello there</SplitText>')
  const stagger = props.stagger ?? (by === 'chars' ? 0.03 : by === 'words' ? 0.09 : 0.14)
  const host = useRef<HTMLElement>(null)
  const units = useRef<Unit[]>([])
  const lastP = useRef(0)

  const target = useReached(at, until)
  const count = () => (by === 'lines' ? Math.max(...units.current.map((u) => u.line + 1), 1) : Math.max(units.current.length, 1))
  const total = () => duration + (count() - 1) * stagger
  const p = useTween(target, { duration: duration + (estimate(text, by) - 1) * stagger, delay, from: at === undefined ? 0 : undefined, ease: 'none' })

  const paint = (pp: number) => {
    lastP.current = pp
    const us = units.current
    const t = pp * total()
    for (let i = 0; i < us.length; i++) {
      const u = us[i]!
      const raw = clamp01((t - (by === 'lines' ? u.line : i) * stagger) / duration)
      draw(u, raw, pp, effect, i, weight)
    }
  }

  // Build the pieces. Re-done when the text or the way of cutting it changes.
  useLayoutEffect(() => {
    const el = host.current!
    el.textContent = ''
    units.current = build(el, text, by, effect)
    const fonts = (document.fonts?.ready ?? Promise.resolve()).then(() => {
      if (host.current !== el) return
      for (const u of units.current) u.width = u.el.offsetWidth
      if (by === 'lines') group(units.current)
      paint(lastP.current)
    })
    trackAsset('split text', fonts)
    for (const u of units.current) u.width = u.el.offsetWidth
    if (by === 'lines') group(units.current)
    paint(lastP.current)
    return () => {
      el.textContent = ''
      units.current = []
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, by, effect])

  useApply(p, paint, [stagger, duration, weight, text, by, effect])

  return createElement(as, {
    ref: host,
    className,
    style: { ...style, display: style?.display ?? 'block' },
    'aria-label': text,
    role: 'text',
    'data-lab-allow': 'text-overlap',
  })
}

function span(css: string): HTMLSpanElement {
  const s = document.createElement('span')
  s.style.cssText = css
  return s
}

function build(host: HTMLElement, text: string, by: (typeof BY)[number], effect: (typeof EFFECTS)[number]): Unit[] {
  const out: Unit[] = []
  const words = text.split(/(\s+)/)
  const masked = effect === 'rise' || effect === 'drop'
  const add = (parent: HTMLElement, label: string, line = 0): void => {
    const inner = span('display:inline-block;will-change:auto;white-space:pre')
    inner.textContent = label
    inner.setAttribute('aria-hidden', 'true')
    let outer: HTMLElement | null = null
    if (masked) {
      outer = span('display:inline-block;vertical-align:top;white-space:pre')
      outer.append(inner)
      parent.append(outer)
    } else {
      parent.append(inner)
    }
    out.push({ el: inner, mask: outer, line, text: label, width: 0 })
  }
  for (const w of words) {
    if (/^\s+$/.test(w)) {
      host.append(document.createTextNode(w))
      continue
    }
    if (by === 'chars') {
      const word = span('display:inline-block;white-space:nowrap')
      for (const ch of [...w]) add(word, ch)
      host.append(word)
    } else {
      add(host, w)
    }
  }
  return out
}

/** Lines: pieces that sit at the same height belong together. */
function group(us: Unit[]): void {
  let line = -1
  let top = -Infinity
  for (const u of us) {
    const y = (u.mask ?? u.el).offsetTop
    if (Math.abs(y - top) > 4) {
      line++
      top = y
    }
    u.line = line
  }
}

/** How many pieces there will be, before they exist: sets how long the whole thing takes. */
function estimate(text: string, by: (typeof BY)[number]): number {
  const words = text.split(/\s+/).filter(Boolean)
  if (by === 'words') return words.length
  if (by === 'chars') return words.reduce((n, w) => n + [...w].length, 0)
  return Math.max(1, Math.ceil(words.length / 7))
}

function draw(u: Unit, raw: number, pp: number, effect: (typeof EFFECTS)[number], i: number, weight: number): void {
  const st = u.el.style
  const done = raw >= 1
  if (pp >= 1) {
    // Settled: no transform, no filter, no clip. The same picture that a still shows.
    st.cssText = `display:inline-block;white-space:pre${effect === 'weight' ? `;font-weight:${weight}` : ''}`
    if (u.mask) u.mask.style.clipPath = ''
    if (u.el.textContent !== u.text) u.el.textContent = u.text
    return
  }
  if (raw <= 0) {
    st.visibility = 'hidden'
    st.transform = ''
    return
  }
  st.visibility = ''
  switch (effect) {
    case 'rise': {
      const e = ease.out5(raw)
      st.transform = done ? '' : `translate3d(0, ${(1 - e) * 1.4}em, 0)`
      if (u.mask) u.mask.style.clipPath = done ? '' : 'inset(-0.2em -0.1em 0 -0.1em)'
      break
    }
    case 'drop': {
      const e = ease.out5(raw)
      st.transform = done ? '' : `translate3d(0, ${-(1 - e) * 1.4}em, 0)`
      if (u.mask) u.mask.style.clipPath = done ? '' : 'inset(0 -0.1em -0.25em -0.1em)'
      break
    }
    case 'fade': {
      const e = ease.out3(raw)
      st.opacity = String(e)
      st.transform = `translate3d(0, ${(1 - e) * 0.25}em, 0)`
      break
    }
    case 'blur': {
      const e = ease.out3(raw)
      st.opacity = String(clamp01(e * 1.4))
      st.filter = done ? '' : `blur(${(1 - e) * 0.28}em)`
      st.transform = `translate3d(0, ${(1 - e) * 0.18}em, 0)`
      break
    }
    case 'scramble': {
      if (done) {
        if (u.el.textContent !== u.text) u.el.textContent = u.text
        break
      }
      // Each letter shows seeded noise that changes about 24 times a second of its own progress, then settles.
      const rng = random(`${u.text}${i}${Math.floor(raw * 14)}`)
      const g = u.text.trim() === '' ? u.text : GLYPHS[Math.floor(rng() * GLYPHS.length)]!
      u.el.textContent = g
      st.minWidth = `${u.width}px`
      st.textAlign = 'center'
      st.opacity = String(clamp01(raw * 5))
      break
    }
    case 'weight': {
      const e = ease.inOut3(raw)
      const target = (WEIGHTS as readonly number[]).indexOf(weight)
      const k = Math.round(e * target)
      st.fontWeight = String(WEIGHTS[Math.max(0, Math.min(target, k))])
      st.opacity = String(clamp01(raw * 4))
      break
    }
  }
}
