import { gsap } from 'gsap'
import { clock } from '../core/clock.ts'
import { prefersReducedMotion } from '../core/motion.ts'
import { snapInput } from './model.ts'
import type { InputDef, LiveModel, OutputValue, Values } from './model.ts'

// The values of one <Model> on one slide, and who is told when they change.
//
// Three rules keep the picture a function of (step, time, inputs):
//  1. A step sets the inputs. Mounting at a step shows its values at once; a later step change moves there on the lab clock (gsap).
//  2. A drag writes the value straight in and stops any move under way. It exists only in live mode: under a manual clock
//     (still, inspect, export) drag() does nothing.
//  3. Every step change (by index, not by value) heads for the step's values, so a step that keeps the same inputs still takes a drag back.

export type ChangeSource = 'drag' | 'step' | 'external'
export interface ModelChange { model: string; inputs: Record<string, number>; source: ChangeSource }

export interface Snapshot<I extends Record<string, InputDef>, O extends Record<string, OutputValue>> {
  readonly inputs: Values<I>
  readonly outputs: O
}

const MEMO = 16
const listeners = new Set<(c: ModelChange) => void>()
const active = new Map<string, Set<ModelStore<never, never>>>()

/** Called on every change of every model on show. A presenter window can mirror the audience window through this. */
export function onModelChange(fn: (change: ModelChange) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Set inputs of a model from outside (a presenter window). Returns false when no model of that name is on show. */
export function driveModel(model: string, inputs: Record<string, number>): boolean {
  const set = active.get(model)
  if (!set || set.size === 0) return false
  for (const s of set) (s as unknown as ModelStore).drive(inputs)
  return true
}

/** The model of this name most recently mounted, for code that React context does not reach (a 3D scene). */
export function activeStore(model: string): ModelStore | undefined {
  const set = active.get(model)
  return set && set.size > 0 ? ([...set].at(-1) as unknown as ModelStore) : undefined
}

type AnyValues = Record<string, number>

export class ModelStore<I extends Record<string, InputDef> = Record<string, InputDef>, O extends Record<string, OutputValue> = Record<string, OutputValue>> {
  readonly model: LiveModel<I, O>
  /** What is shown now. */
  private values: AnyValues
  /** What the step says. */
  private target: AnyValues
  /** Index and values of the step this store last headed for. */
  stepKey: string
  /** The inputs of every step of the slide, by step id (set by <Model>), for comparisons "against the step called base". */
  named: Record<string, Values<I>> = {}
  /** Dragging only works in live mode; tests of the store itself switch it on. */
  interactive: boolean
  private version = 0
  private snap: { version: number; value: Snapshot<I, O> } | null = null
  private ref: { key: string; value: O } | null = null
  private subs = new Set<() => void>()
  private tween: gsap.core.Tween | null = null
  private memo = new Map<string, O>()

  constructor(model: LiveModel<I, O>, at: Values<I>, stepKey = '', interactive = clock.mode === 'live') {
    this.model = model
    this.values = { ...(at as AnyValues) }
    this.target = { ...(at as AnyValues) }
    this.stepKey = stepKey
    this.interactive = interactive
  }

  // ---- reading ----

  subscribe = (fn: () => void): (() => void) => {
    this.subs.add(fn)
    return () => this.subs.delete(fn)
  }

  /** Same object until something changes, which is what React needs from an external store. */
  getSnapshot = (): Snapshot<I, O> => {
    if (this.snap?.version !== this.version) {
      this.snap = { version: this.version, value: { inputs: Object.freeze({ ...this.values }) as Values<I>, outputs: this.outputsFor(this.values) } }
    }
    return this.snap.value
  }

  /** One input's value: a number, so a Slider re-renders only when its own input moves. */
  input = (name: string): number => this.values[name]!
  /** The value the current step gives this input. */
  stepValue = (name: string): number => this.target[name]!

  /** Outputs at the step's own inputs: what the "x4" of a Readout is measured against. */
  reference(): O {
    const key = JSON.stringify(this.model.inputNames.map((n) => this.target[n]))
    if (this.ref?.key !== key) this.ref = { key, value: this.outputsFor(this.target) }
    return this.ref.value
  }

  /** Outputs at the inputs of the step with this id. */
  outputsAtStep(id: string): O {
    const at = this.named[id]
    if (!at) throw new Error(`Unknown step "${id}". This slide has: ${Object.keys(this.named).join(', ')}`)
    return this.outputsFor(at as AnyValues)
  }

  private outputsFor(values: AnyValues): O {
    const key = JSON.stringify(this.model.inputNames.map((n) => values[n]))
    let out = this.memo.get(key)
    if (!out) {
      out = this.model.compute({ ...values } as Values<I>)
      if (this.memo.size >= MEMO) this.memo.delete(this.memo.keys().next().value!) // a move back to the step feeds it a new value every frame
      this.memo.set(key, out)
    }
    return out
  }

  // ---- writing ----

  private commit(values: AnyValues, source: ChangeSource): void {
    this.values = values
    this.version++
    for (const fn of this.subs) fn()
    if (listeners.size) {
      const change: ModelChange = { model: this.model.id, inputs: { ...values }, source }
      for (const fn of listeners) fn(change)
    }
  }

  private stop(): void {
    this.tween?.kill()
    this.tween = null
  }

  /** The presenter moves an input. Ignored under a manual clock. */
  drag(name: string, value: number): void {
    if (!this.interactive) return
    const d = this.model.inputs[name]
    if (!d) throw new Error(`Unknown input "${name}". The model "${this.model.id}" has: ${this.model.inputNames.join(', ')}`)
    this.stop()
    const v = snapInput(d, value)
    if (v === this.values[name]) return
    this.commit({ ...this.values, [name]: v }, 'drag')
  }

  /** Set inputs from outside, as if dragged. */
  drive(inputs: Record<string, number>): void {
    this.stop()
    const next = { ...this.values }
    for (const [name, value] of Object.entries(inputs)) {
      const d = this.model.inputs[name]
      if (d) next[name] = snapInput(d, value)
    }
    this.commit(next, 'external')
  }

  /**
   * Head for the values of a step (all of them), from wherever the inputs are now, dropping any move under way.
   * The first call for a store just records the step: mounting at a step shows its values at once.
   */
  goTo(stepKey: string, target: AnyValues, opts: { duration?: number } = {}): void {
    this.stepKey = stepKey
    this.target = { ...target }
    this.moveTo(this.target, opts.duration ?? 0.6, 'power2.inOut', 'step')
  }

  /** One input back to the step's value. */
  reset(name: string): void {
    if (!this.interactive) return
    this.moveTo({ ...this.values, [name]: this.target[name]! }, 0.25, 'power2.out', 'drag')
  }

  private moveTo(to: AnyValues, seconds: number, easeName: string, source: ChangeSource): void {
    this.stop()
    const from = { ...this.values }
    const names = this.model.inputNames.filter((n) => from[n] !== to[n])
    if (names.length === 0) {
      // nothing to move, but the step's values may have changed what a comparison means
      this.version++
      for (const fn of this.subs) fn()
      return
    }
    const reduced = prefersReducedMotion()
    if (seconds <= 0) {
      this.commit({ ...from, ...Object.fromEntries(names.map((n) => [n, to[n]!])) }, source)
      return
    }
    const ease = gsap.parseEase(reduced ? 'none' : easeName)
    const progress = { p: 0 }
    this.tween = gsap.to(progress, {
      p: 1,
      duration: reduced ? 0.15 : seconds,
      ease: 'none',
      onUpdate: () => {
        const done = progress.p >= 1
        const e = ease(progress.p)
        const next = { ...this.values }
        for (const n of names) next[n] = done ? to[n]! : from[n]! + (to[n]! - from[n]!) * e // the end is exact, as for useStepValue
        if (done) this.tween = null
        this.commit(next, source)
      },
    })
  }

  // ---- on show ----

  /** Register as on show, for `driveModel` and code outside React context. Returns the way out. */
  attach(): () => void {
    let set = active.get(this.model.id)
    if (!set) active.set(this.model.id, (set = new Set()))
    set.add(this as unknown as ModelStore<never, never>)
    return () => {
      set.delete(this as unknown as ModelStore<never, never>)
      this.stop()
    }
  }
}
