import { createElement, useLayoutEffect, useReducer, useRef } from 'react'
import { gsap } from 'gsap'
import { PreviewContext } from '../core/preview.ts'
import { findDeck } from '../core/registry.ts'
import { StepProvider } from '../core/steps.ts'
import type { Slide, TransitionName } from '../core/types.ts'
import { LayerContext, prefersReducedMotion } from '../effects/layerContext.ts'
import type { LayerInfo } from '../effects/layerContext.ts'
import { destination, navigateLayers, presence } from '../effects/layers.ts'
import type { Layer } from '../effects/layers.ts'
import { crossActive, driveCrossMorph, remeasure, sharedMorphIds } from '../effects/Morph.tsx'
import { REDUCED, SPECS, layerStyle, specOf } from '../effects/transitions.ts'
import type { LayerStyle } from '../effects/transitions.ts'

// Holds the slide on show and, for a moment, the one it replaces. Presenting plays transitions on the lab clock;
// in still mode (inspect, export) only the target slide is mounted and nothing moves. `[data-lab-slide]` is always the target.
// `?transitions` next to `?mode=still` switches them on for a manual clock, which is how frame strips are made.

const animated = (still: boolean) => !still || new URLSearchParams(location.search).has('transitions')

interface RtLayer extends Layer {
  slide: Slide
  kind: TransitionName
  el: HTMLElement | null
  scrim: HTMLElement | null
  tween: gsap.core.Tween | null
  info: LayerInfo
}

interface Runtime {
  layers: RtLayer[]
  targetKey: number | null
  nextKey: number
  sig: string
  pending: { kind: 'transition'; prevKey: number; key: number } | null
  cross: { upper: number; lower: number } | null
  bump: () => void
}

export function SlideSwitcher(props: { deck: string; slide: Slide; stepIndex: number; epoch: number; still: boolean }) {
  if (!animated(props.still)) return <Host slide={props.slide} stepIndex={props.stepIndex} epoch={props.epoch} target key={props.epoch} />
  return <Switching {...props} />
}

function Switching(props: { deck: string; slide: Slide; stepIndex: number; epoch: number }) {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const ref = useRef<Runtime | null>(null)
  ref.current ??= { layers: [], targetKey: null, nextKey: 1, sig: '', pending: null, cross: null, bump }
  const rt = ref.current
  rt.bump = bump
  const { slide, stepIndex, epoch } = props
  const sig = `${slide.id}:${stepIndex}:${epoch}`
  if (rt.sig !== sig) {
    rt.sig = sig
    sync(rt, props.deck, slide, stepIndex, epoch)
  }
  rescueKilled(rt)

  useLayoutEffect(() => {
    const p = rt.pending
    if (!p) return
    rt.pending = null
    begin(rt, p.prevKey, p.key)
  }, [sig, rt])

  useLayoutEffect(
    () => () => {
      for (const l of rt.layers) l.tween?.kill()
      for (const l of rt.layers) crossActive.delete(l.key)
    },
    [rt],
  )

  return (
    <>
      {rt.layers.map((l) => (
        <div
          key={l.key}
          data-layer={l.key}
          ref={(el) => {
            l.el = el
            if (el) paint(l, rt)
          }}
          style={{ position: 'absolute', inset: 0, background: 'var(--color-bg)' }}
        >
          <LayerContext.Provider value={l.info}>
            <Host slide={l.slide} stepIndex={l.stepIndex} epoch={l.epoch} target={l.key === rt.targetKey} />
          </LayerContext.Provider>
          <div
            ref={(el) => {
              l.scrim = el
              if (el) paint(l, rt)
            }}
            style={{ position: 'absolute', inset: 0, background: '#000', opacity: 0, pointerEvents: 'none' }}
          />
        </div>
      ))}
    </>
  )
}

/** The slide itself. Same wrapper as the shell's SlideHost, but only the target carries the marks the probe looks for. */
function Host(props: { slide: Slide; stepIndex: number; epoch: number; target: boolean }) {
  const { slide, stepIndex } = props
  const marks = props.target
    ? { 'data-lab-slide': '', 'data-epoch': props.epoch, 'data-slide': slide.id, 'data-step': slide.steps[stepIndex]!.id }
    : { 'data-leaving': slide.id }
  return (
    <PreviewContext.Provider value={false}>
      <StepProvider steps={slide.steps} index={stepIndex}>
        <div className="slide" {...marks}>
          {createElement(slide.component)}
        </div>
      </StepProvider>
    </PreviewContext.Provider>
  )
}

// ---- what a navigation does to the layers ----

function sync(rt: Runtime, deckId: string, slide: Slide, stepIndex: number, epoch: number): void {
  const deck = findDeck(deckId)!
  const index = deck.slides.findIndex((s) => s.id === slide.id)
  const prevTarget = rt.layers.find((l) => l.key === rt.targetKey)
  const res = navigateLayers(rt.layers, rt.targetKey, { slideId: slide.id, index, stepIndex, epoch }, () => rt.nextKey++)
  const old = new Map(rt.layers.map((l) => [l.key, l]))
  rt.layers = res.layers.map((m) => {
    const prev = old.get(m.key)
    if (prev) {
      Object.assign(prev, { stepIndex: m.stepIndex, epoch: m.epoch })
      return prev
    }
    const info: LayerInfo = { key: m.key, enterDelay: 0, isTarget: () => rt.targetKey === m.key }
    return { ...m, slide, kind: 'none' as TransitionName, el: null, scrim: null, tween: null, info }
  })
  for (const k of old.keys()) if (!res.layers.some((l) => l.key === k)) {
    old.get(k)!.tween?.kill()
    crossActive.delete(k)
  }
  rt.targetKey = res.targetKey
  if (res.kind === 'transition' && prevTarget) {
    const target = rt.layers.find((l) => l.key === res.targetKey)!
    const decider = target.index > prevTarget.index ? target.slide : prevTarget.slide
    const explicit = decider.transition
    if (explicit && explicit !== 'morph' && explicit !== 'none') {
      const spec = prefersReducedMotion() ? REDUCED : specOf(explicit)
      if (target.pos !== 0) target.info.enterDelay = spec.duration * spec.settleAt
    }
    rt.pending = { kind: 'transition', prevKey: prevTarget.key, key: res.targetKey }
  } else if (res.kind === 'replace') {
    for (const l of old.values()) {
      l.tween?.kill()
      crossActive.delete(l.key)
    }
  }
}

/** A tween killed from outside (the clock resets GSAP before a driver's fresh mount) never finishes; finish it here. */
function rescueKilled(rt: Runtime): void {
  const target = rt.layers.find((l) => l.key === rt.targetKey)
  if (!target) return
  let changed = false
  for (const l of rt.layers) {
    if (l.tween && !l.tween.parent) {
      l.tween = null
      l.pos = destination(l, target)
      changed = true
    }
  }
  if (changed) {
    rt.layers = rt.layers.filter((l) => l.key === rt.targetKey || l.pos === 0)
    if (rt.layers.length === 1) rt.cross = null
  }
}

/** Decide which transition this is, then start every layer moving to its place. */
function begin(rt: Runtime, prevKey: number, key: number): void {
  const target = rt.layers.find((l) => l.key === key)
  const prev = rt.layers.find((l) => l.key === prevKey)
  if (!target) return
  if (!prev) {
    // The slide we came from is already gone (the clock was reset under us): nothing to animate, just show the target.
    for (const l of rt.layers) l.tween?.kill()
    target.pos = 0
    rt.layers = [target]
    rt.cross = null
    crossActive.clear()
    paintAll(rt)
    rt.bump()
    return
  }
  const later = target.index > prev.index ? target : prev
  const explicit = later.slide.transition
  const shared = sharedMorphIds(prev.key, target.key).length > 0
  let kind: TransitionName = explicit ?? (shared ? 'morph' : 'none')
  if (kind === 'morph' && !shared) kind = 'fade'
  const reduced = prefersReducedMotion()
  const spec = reduced && kind !== 'none' ? REDUCED : SPECS[kind] ?? specOf(kind)
  // A layer already on its way keeps the look it started with, so it does not jump; the others adopt this transition.
  for (const l of rt.layers) if (l.pos === 0 || Math.abs(l.pos) === 1 || l === target) l.kind = kind
  if (kind === 'morph') {
    remeasure(prev.key)
    remeasure(target.key)
    rt.cross = target.index > prev.index ? { upper: target.key, lower: prev.key } : { upper: prev.key, lower: target.key }
    crossActive.add(prev.key)
    crossActive.add(target.key)
  }
  for (const l of rt.layers) {
    const dest = destination(l, target)
    if (l.pos === dest) continue
    l.tween?.kill()
    if (kind === 'none' || spec.duration === 0) {
      l.pos = dest
      continue
    }
    const moving = l.tween !== null || Math.abs(l.pos) % 1 !== 0 // already on its way: carry on with a decelerating curve
    const dist = Math.abs(dest - l.pos)
    l.tween = gsap.to(l, {
      pos: dest,
      duration: spec.duration * Math.min(1, Math.max(0.4, dist)),
      ease: moving ? 'power2.out' : spec.ease,
      onUpdate: () => paintAll(rt),
      onComplete: () => finish(rt, l),
    })
  }
  if (kind === 'none' || spec.duration === 0) {
    rt.layers = rt.layers.filter((l) => l.key === target.key)
    rt.cross = null
    crossActive.clear()
  }
  paintAll(rt)
  rt.bump()
}

function finish(rt: Runtime, l: RtLayer): void {
  l.tween = null
  const target = rt.layers.find((x) => x.key === rt.targetKey)
  if (target && l.key !== target.key && destination(l, target) === l.pos) {
    rt.layers = rt.layers.filter((x) => x.key !== l.key)
    crossActive.delete(l.key)
    rt.bump()
  }
  if (!rt.layers.some((x) => x.tween)) {
    if (rt.cross) driveCrossMorph(rt.cross.upper, rt.cross.lower, 1, false)
    rt.cross = null
    for (const x of rt.layers) crossActive.delete(x.key)
    paintAll(rt)
    rt.bump()
  }
}

// ---- drawing ----

function paintAll(rt: Runtime): void {
  for (const l of rt.layers) paint(l, rt)
  if (rt.cross) {
    const up = rt.layers.find((l) => l.key === rt.cross!.upper)
    const lo = rt.layers.find((l) => l.key === rt.cross!.lower)
    if (up && lo) {
      const pu = presence(up.pos)
      const pl = presence(lo.pos)
      driveCrossMorph(up.key, lo.key, pu + pl > 0 ? pu / (pu + pl) : 1, true)
    }
  }
}

function paint(l: RtLayer, rt: Runtime): void {
  const el = l.el
  if (!el) return
  const moving = l.pos !== 0
  const s: LayerStyle = moving ? layerStyle(l.kind, l.pos, prefersReducedMotion()) : {}
  const st = el.style
  st.zIndex = String(l.index)
  st.opacity = s.opacity === undefined ? '' : String(Math.round(s.opacity * 1000) / 1000)
  st.transform = s.transform ?? ''
  st.clipPath = s.clipPath ?? ''
  st.filter = s.filter ?? ''
  st.willChange = moving ? 'transform, opacity' : ''
  const m = st as CSSStyleDeclaration & { webkitMaskImage: string; webkitMaskSize: string }
  m.maskImage = m.webkitMaskImage = s.mask ?? ''
  m.maskSize = m.webkitMaskSize = s.maskSize ?? ''
  if (l.scrim) l.scrim.style.opacity = s.scrim ? String(Math.round(s.scrim * 1000) / 1000) : '0'
  el.toggleAttribute('inert', l.key !== rt.targetKey)
  el.dataset.pos = String(Math.round(l.pos * 1000) / 1000)
}
