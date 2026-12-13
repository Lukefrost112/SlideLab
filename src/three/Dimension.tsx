import { useEffect, useId } from 'react'
import { useStep, useStepValue } from '../core/steps.ts'
import { useSceneRuntime } from './runtime.ts'
import type { Vec3 } from './rig/types.ts'

export interface DimensionProps {
  /** The two ends, in the model's coordinates at rest (metres). */
  from: Vec3
  to: Vec3
  /** The part the ends belong to: they follow it when it moves and fade with it. Default: fixed in the model. */
  part?: string
  /** The words. Default: the distance between the ends, worked out from the points, with `unit`. */
  children?: string
  /** What the default text is in: millimetres (`'mm'`, the default), `'cm'` or `'m'`. */
  unit?: 'mm' | 'cm' | 'm'
  /** Digits after the point in the default text (default 0 for mm, 1 for cm, 2 for m). */
  digits?: number
  /** Show from this step on (until `until`). Default: always. */
  at?: string
  until?: string
}

const PER_METRE = { mm: 1000, cm: 100, m: 1 } as const

/** The length of a dimension in its unit, as the text that is drawn. */
export function dimensionText(from: Vec3, to: Vec3, unit: 'mm' | 'cm' | 'm' = 'mm', digits?: number): string {
  const d = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) * PER_METRE[unit]
  return `${d.toFixed(digits ?? (unit === 'mm' ? 0 : unit === 'cm' ? 1 : 2))} ${unit}`
}

/**
 * A measurement on the model: a line with end marks between two points and its length written on it, as on an engineering drawing. The text is
 * real DOM and the length is worked out from the two points, so the number cannot disagree with the model. Comes in with the camera, like a label.
 */
export function Dimension(props: DimensionProps) {
  const runtime = useSceneRuntime()
  const step = useStep()
  const id = useId()
  const on = !props.at || (step.reached(props.at) && !(props.until && step.reached(props.until)))
  const entering = on
  const alpha = useStepValue({ [step.id]: on ? 1 : 0 }, { duration: entering ? 0.6 : 0.16, get delay() { return entering ? runtime.followDelay : 0 } })
  const text = props.children ?? dimensionText(props.from, props.to, props.unit, props.digits)
  useEffect(() => {
    return runtime.dims.add({ id, from: props.from, to: props.to, part: props.part, text, alpha, rig: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, id, props.part, text, props.from.join(','), props.to.join(',')])
  return null
}
