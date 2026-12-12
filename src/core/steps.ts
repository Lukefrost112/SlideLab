import { createContext, createElement, useContext, useEffect, useRef, useSyncExternalStore } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { gsap } from 'gsap'
import type { Step } from './types.ts'

// Steps are names, not numbers. A slide reads the current step; values that depend on it are tweened by the lab clock.

interface StepState { steps: Step[]; index: number; direction: 1 | -1 }

const StepContext = createContext<StepState | null>(null)

export function StepProvider(props: { steps: Step[]; index: number; children?: ReactNode }): ReactElement {
  const prev = useRef(props.index)
  const direction = useRef<1 | -1>(1)
  if (prev.current !== props.index) {
    direction.current = props.index > prev.current ? 1 : -1
    prev.current = props.index
  }
  const state: StepState = { steps: props.steps, index: props.index, direction: direction.current }
  return createElement(StepContext.Provider, { value: state }, props.children)
}

function useStepState(): StepState {
  const s = useContext(StepContext)
  if (!s) throw new Error('useStep() was called outside a slide')
  return s
}

export interface StepInfo {
  index: number
  id: string
  is(id: string): boolean
  reached(id: string): boolean
  direction: 1 | -1
}

export function useStep(): StepInfo {
  const { steps, index, direction } = useStepState()
  const idx = (id: string) => {
    const i = steps.findIndex((s) => s.id === id)
    if (i < 0) throw new Error(`Unknown step "${id}". This slide has: ${steps.map((s) => s.id).join(', ')}`)
    return i
  }
  return { index, id: steps[index]!.id, is: (id) => idx(id) === index, reached: (id) => idx(id) <= index, direction }
}

// ---- values that follow the step ----

export type Tweenable = number | number[] | Record<string, number> | string | boolean

/** A live value. Read `current` anywhere; `subscribe` or useMotion() to react to changes. */
export interface MotionRef<T> {
  readonly current: T
  subscribe(fn: (value: T) => void): () => void
}

export interface MotionOptions { duration?: number; ease?: string; delay?: number }

/** Value for step `index`: a step missing from the map inherits the one before it. */
export function valueAt<T>(steps: Step[], map: Record<string, T>, index: number): T {
  for (let i = index; i >= 0; i--) {
    const id = steps[i]!.id
    if (id in map) return map[id]!
  }
  throw new Error(`useStepValue: no value for step "${steps[index]!.id}" or any step before it`)
}

/**
 * Value between `from` and `to` at eased progress `p`. Numbers follow `p` exactly, so an overshooting ease
 * (back, elastic) goes past the target and comes back. `done` says the move has really ended (raw progress
 * reached 1): only then is the result exactly `to`, and only then do strings and booleans switch.
 * Without `done`, only p === 1 counts as the end; never pass an eased value there to mean "finished".
 */
export function interpolate<T>(from: T, to: T, p: number, done = p === 1): T {
  if (done) return to
  if (typeof from === 'number' && typeof to === 'number') return (from + (to - from) * p) as T
  if (Array.isArray(from) && Array.isArray(to) && from.length === to.length) {
    return from.map((v, i) => interpolate(v, to[i], p, done)) as T
  }
  if (isRecord(from) && isRecord(to)) {
    return Object.fromEntries(Object.keys(to).map((k) => [k, interpolate(from[k] ?? to[k], to[k], p, done)])) as T
  }
  return from // strings and booleans cannot be in between: they switch when the move ends
}

function isRecord(v: unknown): v is Record<string, number> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

class Motion<T> implements MotionRef<T> {
  current: T
  /** Where the latest move is heading, as JSON. `current` only gets there when the move ends: it stays put until the first tick. */
  heading: string
  private listeners = new Set<(v: T) => void>()
  private tween: gsap.core.Tween | null = null

  constructor(initial: T) {
    this.current = initial
    this.heading = JSON.stringify(initial)
  }

  subscribe = (fn: (value: T) => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Head for `target` from wherever the value is now, dropping any move still under way. */
  to(target: T, opts: MotionOptions): void {
    this.kill()
    this.heading = JSON.stringify(target)
    const from = this.current
    if (JSON.stringify(from) === this.heading) return // a move that never started (or was reversed before its first tick) has nowhere to go
    const ease = gsap.parseEase(opts.ease ?? 'power2.inOut')
    const progress = { p: 0 }
    this.tween = gsap.to(progress, {
      p: 1,
      duration: opts.duration ?? 0.6,
      delay: opts.delay ?? 0,
      ease: 'none',
      onUpdate: () => this.set(interpolate(from, target, ease(progress.p), progress.p >= 1)), // the end is decided by raw progress
    })
  }

  kill(): void {
    this.tween?.kill()
    this.tween = null
  }

  private set(v: T): void {
    this.current = v
    for (const fn of this.listeners) fn(v)
  }
}

/**
 * Value that depends on the step, tweened by the lab clock.
 * Mounting at a step shows its value at once; only later step changes animate.
 */
export function useStepValue<T extends Tweenable>(map: Record<string, T>, opts: MotionOptions = {}): MotionRef<T> {
  const { steps, index } = useStepState()
  const target = valueAt(steps, map, index)
  const motion = useRef<Motion<T>>(null)
  motion.current ??= new Motion(target)
  const key = JSON.stringify(target)
  const optsRef = useRef(opts)
  optsRef.current = opts
  useEffect(() => {
    const m = motion.current!
    // Compare with where the value is heading, not with where it is: a move that has not ticked yet has not changed `current`.
    if (m.heading !== key) m.to(JSON.parse(key) as T, optsRef.current)
  }, [key])
  useEffect(() => () => motion.current?.kill(), [])
  return motion.current
}

/** Re-render when the value changes. */
export function useMotion<T>(ref: MotionRef<T>): T {
  return useSyncExternalStore(
    (notify) => ref.subscribe(notify),
    () => ref.current,
  )
}

// ---- Reveal ----

export interface RevealProps {
  at: string
  until?: string
  from?: { x?: number; y?: number; scale?: number } // offset the content starts from while hidden
  children: ReactNode
}

/** Shows its content from step `at` on (until step `until`, if given). */
export function Reveal({ at, until, from = { y: 24 }, children }: RevealProps): ReactElement {
  const { steps } = useStepState()
  const ids = steps.map((s) => s.id)
  for (const id of until ? [at, until] : [at]) {
    if (!ids.includes(id)) throw new Error(`<Reveal> names step "${id}", but this slide has: ${ids.join(', ')}`)
  }
  const visible: Record<string, number> = {}
  let on = 0
  for (const id of ids) {
    if (id === at) on = 1
    if (id === until) on = 0
    visible[id] = on
  }
  const p = useMotion(useStepValue(visible, { duration: 0.5 }))
  const hidden = 1 - p
  const transform = `translate(${(from.x ?? 0) * hidden}px, ${(from.y ?? 0) * hidden}px) scale(${1 + ((from.scale ?? 1) - 1) * hidden})`
  const style = { opacity: p, transform, visibility: p === 0 ? ('hidden' as const) : undefined }
  return createElement('div', { style }, children)
}
