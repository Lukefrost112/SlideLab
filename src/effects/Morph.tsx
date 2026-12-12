import { createElement, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { gsap } from 'gsap'
import { useStep } from '../core/steps.ts'
import { prefersReducedMotion, useLayer } from './layerContext.ts'
import { boxTransform, css, lerp, lerpBox, lerpColor, parseColor, sameBox, smooth, stretches } from './morphMath.ts'
import type { Box, Rgba } from './morphMath.ts'

// Morph: the same thing, somewhere else. Give an element an id; when an element with that id appears on the next step,
// or on the next slide, the new one starts where the old one was (position, size, colour, corner radius) and moves
// into place. Real elements both times, so what is left at the end is the plain still picture.
// Measuring is done in layout terms (offsets), never from on-screen rectangles, so the stage scale and the
// transform of a sliding slide do not matter.

interface Look { bg: Rgba | null; fg: Rgba | null; radius: number }

interface Inst {
  id: string
  el: HTMLElement
  layer: number // key of the slide layer it lives in, or -1 outside the switcher
  layout: Box // where it sits when nothing is moving
  look: Look // what it looks like when nothing is moving
  shown: Box | null // where it is drawn right now, while a flight or a cross-slide morph is running
  shownLook: Look | null
  tween: gsap.core.Tween | null
  flightTo: { box: Box; look: Look } | null
  t: number
  from: { box: Box; look: Look } | null
  duration: number
  ease: string
  styleProp: CSSProperties | undefined
  touched: boolean
}

const byLayer = new Map<number, Map<string, Inst>>()
// What a Morph looked like when it unmounted in this commit. A Morph that mounts in the same commit continues from it.
const orphans = new Map<string, { box: Box; look: Look }>()

function register(i: Inst): void {
  let m = byLayer.get(i.layer)
  if (!m) byLayer.set(i.layer, (m = new Map()))
  m.set(i.id, i)
}

function unregister(i: Inst): void {
  const m = byLayer.get(i.layer)
  if (m?.get(i.id) === i) m.delete(i.id)
  if (m && m.size === 0) byLayer.delete(i.layer)
}

/** Ids that exist in both layers: decides whether the default transition between two slides is a morph. */
export function sharedMorphIds(a: number, b: number): string[] {
  const ma = byLayer.get(a)
  const mb = byLayer.get(b)
  if (!ma || !mb) return []
  return [...ma.keys()].filter((id) => mb.has(id))
}

/** Test hook: how many Morph elements are registered. */
export function morphCount(): number {
  let n = 0
  for (const m of byLayer.values()) n += m.size
  return n
}

// ---- measuring ----

function layoutBox(el: HTMLElement, root: HTMLElement): Box {
  let x = 0
  let y = 0
  let cur: HTMLElement | null = el
  while (cur && cur !== root) {
    x += cur.offsetLeft
    y += cur.offsetTop
    const p = cur.offsetParent as HTMLElement | null
    if (p && p !== root) {
      x += p.clientLeft
      y += p.clientTop
    }
    cur = p
  }
  return { x, y, w: el.offsetWidth, h: el.offsetHeight }
}

function lookOf(el: HTMLElement): Look {
  const cs = getComputedStyle(el)
  return { bg: parseColor(cs.backgroundColor), fg: parseColor(cs.color), radius: parseFloat(cs.borderTopLeftRadius) || 0 }
}

function lerpLook(a: Look, b: Look, t: number): Look {
  return {
    bg: a.bg && b.bg ? lerpColor(a.bg, b.bg, t) : t < 1 ? a.bg : b.bg,
    fg: a.fg && b.fg ? lerpColor(a.fg, b.fg, t) : t < 1 ? a.fg : b.fg,
    radius: lerp(a.radius, b.radius, t),
  }
}

const OWNED = ['transform', 'transformOrigin', 'backgroundColor', 'color', 'borderRadius'] as const

/** Remove what a flight drew, putting back whatever the component itself asked for. */
function restore(i: Inst): void {
  if (!i.touched) return
  i.touched = false
  const st = i.el.style
  for (const k of OWNED) (st as unknown as Record<string, string>)[k] = ''
  // Clearing a longhand also clears the shorthand it came from (background, border-radius), so give the component's own values back.
  const own = (i.styleProp ?? {}) as Record<string, unknown>
  for (const [k, v] of Object.entries(own)) {
    if (v == null || !/^(background|border|color|transform)/.test(k)) continue
    ;(st as unknown as Record<string, string>)[k] = typeof v === 'number' && k.startsWith('border') ? `${v}px` : String(v)
  }
  for (const c of i.el.children) (c as HTMLElement).style.opacity = ''
  i.shown = null
  i.shownLook = null
}

/** Draw the element as if it were at `box` with `look`. `content` fades what is inside (1 = fully visible). */
function paint(i: Inst, box: Box, look: Look, content: number): void {
  const st = i.el.style
  st.transformOrigin = '0 0'
  st.transform = boxTransform(i.layout, box)
  if (look.bg) st.backgroundColor = css(look.bg)
  if (look.fg) st.color = css(look.fg.length === 4 ? [look.fg[0], look.fg[1], look.fg[2], look.fg[3] * content] : look.fg)
  // The transform stretches corners too; ask for corners that come out round on screen.
  const sx = i.layout.w > 0 ? box.w / i.layout.w : 1
  const sy = i.layout.h > 0 ? box.h / i.layout.h : 1
  const r = Math.min(look.radius, box.w / 2, box.h / 2)
  const q = (n: number) => Math.round(n * 100) / 100
  st.borderRadius = sx > 0 && sy > 0 ? `${q(r / sx)}px / ${q(r / sy)}px` : '0'
  for (const c of i.el.children) (c as HTMLElement).style.opacity = content >= 1 ? '' : String(content)
  i.shown = box
  i.shownLook = look
  i.touched = true
}

// ---- one element moving from where it was ----

function fly(i: Inst, from: { box: Box; look: Look }, to: { box: Box; look: Look }): void {
  i.tween?.kill()
  i.from = from
  i.flightTo = to
  const spread = stretches(from.box, to.box)
  const state = { t: 0 }
  i.t = 0
  const draw = () => {
    i.t = state.t
    const done = state.t >= 1
    if (done) {
      restore(i)
      i.tween = null
      i.flightTo = null
      return
    }
    // Between boxes of different shape the contents would be stretched; they fade out and in instead.
    const content = spread ? Math.min(smooth(0.45, 0.95, state.t), 1) : 1
    paint(i, lerpBox(from.box, to.box, state.t), lerpLook(from.look, to.look, state.t), content)
  }
  draw()
  const reduced = prefersReducedMotion()
  i.tween = gsap.to(state, {
    t: 1,
    duration: reduced ? 0.15 : i.duration,
    ease: reduced ? 'power1.out' : i.ease,
    onUpdate: draw,
    onComplete: draw,
  })
}

// ---- the two slides at once ----

/**
 * Cross-slide morph. `w` runs from 0 (the lower slide is what you see) to 1 (the upper one).
 * Both elements are drawn in the same box, so they read as one thing that travels and turns into the other.
 * `active` false hands the elements back to their slides.
 */
export function driveCrossMorph(upper: number, lower: number, w: number, active: boolean): void {
  const up = byLayer.get(upper)
  const lo = byLayer.get(lower)
  if (!up || !lo) return
  for (const [id, b] of up) {
    const a = lo.get(id)
    if (!a) continue
    if (!active) {
      restore(a)
      restore(b)
      continue
    }
    const box = lerpBox(a.layout, b.layout, w)
    const look = lerpLook(a.look, b.look, w)
    const spread = stretches(a.layout, b.layout)
    paint(a, box, look, spread ? 1 - smooth(0, 0.45, w) : 1)
    paint(b, box, look, spread ? smooth(0.45, 1, w) : 1)
  }
}

/** Measure again before a cross-slide morph starts: fonts and images may have changed sizes since mount. */
export function remeasure(layerKey: number): void {
  for (const i of byLayer.get(layerKey)?.values() ?? []) {
    const root = i.el.closest<HTMLElement>('.slide')
    if (!root) continue
    restore(i)
    i.layout = layoutBox(i.el, root)
    i.look = lookOf(i.el)
  }
}

// ---- the component ----

export interface MorphProps {
  /** Same id on two steps or two slides: the second one moves in from where the first was. */
  id: string
  /** The element to render. Default `div`. */
  as?: string
  /** Seconds. Default 0.7. */
  duration?: number
  /** A GSAP ease. Default `power3.inOut`. */
  ease?: string
  className?: string
  style?: CSSProperties
  children?: ReactNode
  [attr: string]: unknown
}

export function Morph(props: MorphProps) {
  const { id, as = 'div', duration = 0.7, ease = 'power3.inOut', style, children, ...rest } = props
  if (!id) throw new Error('<Morph> needs an id, for example <Morph id="title">')
  useStep() // re-render on every step, so a changed layout is noticed
  const layer = useLayer()
  const ref = useRef<HTMLElement>(null)
  const inst = useRef<Inst | null>(null)

  // Register, and leave a note for whoever takes over this id in the same commit.
  useLayoutEffect(() => {
    const el = ref.current!
    const i: Inst = {
      id, el, layer: layer?.key ?? -1, layout: { x: 0, y: 0, w: 0, h: 0 }, look: { bg: null, fg: null, radius: 0 },
      shown: null, shownLook: null, tween: null, flightTo: null, t: 0, from: null, duration, ease, styleProp: style, touched: false,
    }
    inst.current = i
    register(i)
    return () => {
      const live = layer === null || layer.isTarget()
      if (live) orphans.set(id, { box: i.shown ?? i.layout, look: i.shownLook ?? i.look })
      queueMicrotask(() => orphans.delete(id))
      i.tween?.kill()
      unregister(i)
      inst.current = null
    }
  }, [id, layer])

  // After every render: has it moved? Is there an old one to start from?
  useLayoutEffect(() => {
    const i = inst.current!
    i.duration = duration
    i.ease = ease
    i.styleProp = style
    const root = i.el.closest<HTMLElement>('.slide')
    if (!root) return
    const wasShown = i.shown
    const wasLook = i.shownLook
    const prevLayout = i.layout
    const prevLook = i.look
    const hadLayout = i.layout.w > 0 || i.layout.h > 0
    restore(i) // what follows is measured from the plain element
    const box = layoutBox(i.el, root)
    const look = lookOf(i.el)
    i.layout = box
    i.look = look
    const orphan = orphans.get(id)
    let from: { box: Box; look: Look } | null = null
    if (!hadLayout && orphan) {
      from = orphan
      orphans.delete(id)
    } else if (hadLayout) {
      from = wasShown ? { box: wasShown, look: wasLook ?? prevLook } : { box: prevLayout, look: prevLook }
    }
    if (layer !== null && crossActive.has(layer.key)) return // the switcher is drawing this one
    if (i.flightTo && sameBox(i.flightTo.box, box) && from) {
      // Re-rendered mid-flight for an unrelated reason: draw the same frame again.
      fly(i, i.from!, { box, look })
      i.tween?.progress(i.t)
      return
    }
    if (from && (!sameBox(from.box, box, 0.75) || differs(from.look, look))) fly(i, from, { box, look })
  })

  const merged = { ...style }
  return createElement(as, { ...rest, ref, style: merged, 'data-morph': id }, children)
}

function differs(a: Look, b: Look): boolean {
  const c = (x: Rgba | null, y: Rgba | null) => (x && y ? x.some((v, k) => Math.abs(v - y[k]!) > 2) : x !== y)
  return c(a.bg, b.bg) || c(a.fg, b.fg) || Math.abs(a.radius - b.radius) > 1
}

/** Layers whose Morphs the switcher is driving right now. */
export const crossActive = new Set<number>()
