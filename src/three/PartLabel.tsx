import { useEffect, useId } from 'react'
import { useStep, useStepValue } from '../core/steps.ts'
import { useSceneRuntime } from './runtime.ts'
import type { Vec3 } from './rig/types.ts'

export interface PartLabelProps {
  /** The part, by its friendly name in the rig. */
  part: string
  /** The words. */
  children: string
  /** Show from this step on (until `until`). Default: always. */
  at?: string
  until?: string
  /** Which side of the model the label goes. Default: the side the part is on. */
  side?: 'left' | 'right'
  /** Where on the part the leader ends: -1 .. 1 on each axis of the part's box. Default [0, 1, 0], the middle of the top. */
  anchor?: Vec3
  /** Or a point in the model's coordinates, at rest. It travels with the part. Use this when the part's box does not touch the thing you mean. */
  point?: Vec3
}

/** Real DOM text with a leader line to a part. Placed beside the model so labels do not cover each other or it; hidden when the part is. */
export function PartLabel(props: PartLabelProps) {
  const runtime = useSceneRuntime()
  const step = useStep()
  const id = useId()
  // Labels come last: they wait until the camera is nearly there. On leaving a step they go first, and quickly.
  const map = visibility(props, step)
  const entering = map[step.id] === 1
  const timing = { duration: entering ? 0.6 : 0.16, get delay() { return entering ? runtime.followDelay : 0 } }
  const alpha = useStepValue(map, timing)
  const text = props.children
  useEffect(() => {
    return runtime.labels.add({ id, part: props.part, text, side: props.side, anchor: props.anchor, point: props.point, alpha, rig: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, id, props.part, text, props.side, props.anchor?.join(','), props.point?.join(',')])
  return null
}

/** A map from every step to 0 or 1, built the way <Reveal> does it. */
function visibility(p: PartLabelProps, step: ReturnType<typeof useStep>): Record<string, number> {
  // Only the current step is needed to build the map's keys, but useStepValue wants every step: ask the step helper for each id it knows by trying `at`/`until`.
  if (!p.at) return { [step.id]: 1 }
  const out: Record<string, number> = {}
  // Steps are not listed by useStep(); the map only has to hold the current one, because the value is tweened toward it on every step change.
  out[step.id] = (step.reached(p.at) && !(p.until && step.reached(p.until))) ? 1 : 0
  return out
}
