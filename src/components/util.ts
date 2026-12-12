import { useMotion, useStep, useStepValue } from '../core/steps.ts'
import type { MotionOptions, Tweenable } from '../core/steps.ts'

export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ')

/** Throw an error that names the allowed values, for props that take one of a few words. */
export function oneOf<T extends string>(component: string, prop: string, value: T | undefined, allowed: readonly T[], fallback: T): T {
  if (value === undefined) return fallback
  if (!allowed.includes(value)) throw new Error(`<${component}> ${prop}="${String(value)}" is not one of: ${allowed.join(', ')}`)
  return value
}

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Moves become short fades for people who asked for less motion. */
export function motion(opts: MotionOptions = {}): MotionOptions {
  return reduced() ? { ...opts, duration: 0.15, ease: 'none' } : opts
}

/** Ids of this slide's steps, in order. (useStep() does not list them, but its error for an unknown id does.) */
export function parseStepList(message: string): string[] {
  const m = /This slide has: (.*)$/.exec(message)
  return m ? m[1]!.split(', ') : []
}
export function useStepIds(): string[] {
  const step = useStep()
  try {
    step.reached('\u0000')
  } catch (e) {
    return parseStepList(e instanceof Error ? e.message : '')
  }
  return []
}

/** Value that goes from `before` to `after` when step `at` is reached (and stays; or `until`). Tweened by the lab clock. */
export function useReached(at: string | undefined, before: number, after: number, opts?: MotionOptions & { until?: string }): number {
  const step = useStep()
  const on = at === undefined ? true : step.reached(at) && !(opts?.until !== undefined && step.reached(opts.until))
  const m = useStepValue({ [step.id]: on ? after : before }, motion({ duration: 0.6, ...opts }))
  return useMotion(m)
}

/**
 * A value per step, the way a step map reads: a step without an entry keeps the value of the one before it.
 * Before the first entry, the first entry applies.
 */
export function pickByStep<T>(map: Record<string, T>, ids: string[], index: number): T {
  for (let i = index; i >= 0; i--) {
    const id = ids[i]
    if (id !== undefined && id in map) return map[id]!
  }
  const first = ids.find((id) => id in map)
  if (first === undefined) throw new Error(`No value for any step of this slide. Step map keys: ${Object.keys(map).join(', ')}; slide steps: ${ids.join(', ')}`)
  return map[first]!
}

/** Tweened version of a per-step map (numbers, arrays of numbers). */
export function useByStep<T extends Tweenable>(map: Record<string, T>, opts?: MotionOptions): T {
  const step = useStep()
  const ids = useStepIds()
  const target = pickByStep(map, ids, step.index)
  return useMotion(useStepValue({ [step.id]: target } as Record<string, T>, motion({ duration: 0.8, ...opts })))
}

export const isStepMap = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
