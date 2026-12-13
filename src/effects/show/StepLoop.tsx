import { useEffect, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { clock } from '../../core/clock.ts'
import { StepProvider } from '../../core/steps.ts'
import { prefersReducedMotion } from '../layerContext.ts'

// Run any effect that follows steps (Particles, Melt, Parallax, Stagger, SplitText, ...) on its own, round and round, inside a
// small box such as a gallery tile. It gives its children a private list of steps and moves through them with the lab clock.
// In a still (inspect, export, video) and under reduced motion it holds one step, the most telling one, so the picture is the same every time.

export interface StepLoopProps {
  /** The step ids the children use, in order. */
  steps: string[]
  /** Seconds to stay on each step: one number for all, or one per step. Default 3. */
  hold?: number | number[]
  /** The step shown in stills, and when `playing` is false. Default the last. */
  still?: string
  /** Start the loop this many seconds in, so that neighbours do not move in step. Default 0. */
  offset?: number
  /** False holds the `still` step. Default true. */
  playing?: boolean
  children?: ReactNode
}

/** Which step a loop is on `t` seconds in, and the time left in it. */
export function loopIndex(holds: number[], t: number): { index: number; left: number } {
  const total = holds.reduce((a, b) => a + b, 0)
  let r = ((t % total) + total) % total
  for (let i = 0; i < holds.length; i++) {
    if (r < holds[i]!) return { index: i, left: holds[i]! - r }
    r -= holds[i]!
  }
  return { index: holds.length - 1, left: 0 }
}

export function StepLoop(props: StepLoopProps): ReactElement {
  const { steps, hold = 3, offset = 0, playing = true, children } = props
  if (steps.length === 0) throw new Error('<StepLoop steps> needs at least one step id')
  const holds = steps.map((_, i) => (Array.isArray(hold) ? (hold[i] ?? hold[hold.length - 1] ?? 3) : hold))
  const stillIdx = props.still === undefined ? steps.length - 1 : steps.indexOf(props.still)
  if (stillIdx < 0) throw new Error(`<StepLoop still> "${props.still}" is not one of ${steps.join(', ')}`)
  const frozen = clock.mode === 'manual' || prefersReducedMotion() || !playing
  const [index, setIndex] = useState(frozen ? stillIdx : loopIndex(holds, offset + clock.seconds).index)
  const key = holds.join(',')
  useEffect(() => {
    if (frozen) {
      setIndex(stillIdx)
      return
    }
    const h = key.split(',').map(Number)
    const tick = () => setIndex(loopIndex(h, offset + clock.seconds).index)
    tick()
    return clock.subscribe(tick)
  }, [frozen, stillIdx, offset, key])
  return <StepProvider steps={steps.map((id) => ({ id }))} index={index}>{children}</StepProvider>
}
