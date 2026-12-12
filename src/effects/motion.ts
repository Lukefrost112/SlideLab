import { useLayoutEffect, useRef } from 'react'
import { gsap } from 'gsap'
import type { MotionRef } from '../core/steps.ts'
import { useStep } from '../core/steps.ts'
import { prefersReducedMotion, useEnterDelay } from './layerContext.ts'

// Small pieces shared by the effects. Every effect is a pure function of one number `p` (0 = hidden, 1 = settled)
// and `p` is tweened on the lab clock, so it can be seeked, reversed and interrupted like any step value.

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

/** Named easings that are plain functions, so effects can ease each piece of themselves. */
export const ease = {
  out3: (t: number) => 1 - (1 - t) ** 3,
  out4: (t: number) => 1 - (1 - t) ** 4,
  out5: (t: number) => 1 - (1 - t) ** 5,
  inOut3: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t: number) => {
    const c = 1.4
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2
  },
}

class Value implements MotionRef<number> {
  current: number
  tween: gsap.core.Tween | null = null
  private listeners = new Set<(v: number) => void>()
  constructor(v: number) {
    this.current = v
  }
  subscribe = (fn: (v: number) => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  set(v: number) {
    this.current = v
    for (const fn of this.listeners) fn(v)
  }
}

export interface TweenOptions {
  /** Seconds the whole move takes. */
  duration: number
  /** Extra seconds before it starts. A slide arriving with a transition adds its own wait on top, on first mount only. */
  delay?: number
  ease?: string
  /** Where it starts when the component first mounts. Default: already at the target (nothing plays). */
  from?: number
}

/** A number that follows `target`, tweened on the lab clock. */
export function useTween(target: number, o: TweenOptions): MotionRef<number> {
  const enter = useEnterDelay()
  const v = useRef<Value>(null)
  const first = useRef(true)
  v.current ??= new Value(o.from ?? target)
  const val = v.current
  const opts = useRef(o)
  opts.current = o
  useLayoutEffect(() => {
    const isFirst = first.current
    first.current = false
    if (val.current === target) return
    val.tween?.kill()
    const state = { v: val.current }
    const { duration, delay = 0, ease: e = 'none' } = opts.current
    const reduced = prefersReducedMotion()
    val.tween = gsap.to(state, {
      v: target,
      duration: reduced ? 0.15 : duration,
      delay: reduced ? 0 : delay + (isFirst ? enter : 0),
      ease: reduced ? 'power1.out' : e,
      onUpdate: () => val.set(state.v),
      onComplete: () => val.set(target),
    })
  }, [target, val, enter])
  useLayoutEffect(
    () => () => {
      val.tween?.kill()
    },
    [val],
  )
  return val
}

/** Call `apply` with the current value now and on every change. Runs before paint, so nothing flashes. */
export function useApply(m: MotionRef<number>, apply: (p: number) => void, deps: readonly unknown[]): void {
  const fn = useRef(apply)
  fn.current = apply
  useLayoutEffect(() => {
    fn.current(m.current)
    return m.subscribe((p) => fn.current(p))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m, ...deps])
}

/** 1 from step `at` on (until step `until`, if given), otherwise 0. With no `at`, always 1: the effect plays when it mounts. */
export function useReached(at?: string, until?: string): number {
  const step = useStep()
  if (at === undefined) return 1
  if (!step.reached(at)) return 0
  if (until !== undefined && step.reached(until)) return 0
  return 1
}

/** Fail loudly, naming what is allowed. */
export function oneOf<T extends string>(what: string, value: string, allowed: readonly T[]): T {
  if (!(allowed as readonly string[]).includes(value)) throw new Error(`${what}: "${value}" is not one of ${allowed.join(', ')}`)
  return value as T
}
