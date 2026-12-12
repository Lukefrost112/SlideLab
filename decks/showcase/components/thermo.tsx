import { useLayoutEffect, useSyncExternalStore } from 'react'
import { useStep } from 'slidelab'
import { SCORE } from './score.ts'
import type { SlideKey } from './score.ts'

// The thermometer lives in the deck's master, which is drawn outside the slide and cannot see steps.
// So each slide plants a <Thermo> beacon: it reads the score for the current step and writes it to this small store,
// and the master (Thermometer.tsx) reads the store and moves the marker. The store is never cleared when a slide goes,
// so during a transition the marker simply carries on from where it was.

export interface ThermoState { title: string; temp: number; band: [number, number] | null }

let state: ThermoState | null = null
const listeners = new Set<() => void>()

export const getThermo = () => state
export const subscribeThermo = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function setThermo(next: ThermoState) {
  if (state && state.title === next.title && state.temp === next.temp) return
  state = next
  for (const fn of listeners) fn()
}

export function useThermoStore(): ThermoState | null {
  return useSyncExternalStore(subscribeThermo, getThermo, () => null)
}

/** Put on every slide: says what temperature this slide is about at the current step. Draws nothing. */
export function Thermo(props: { slide: SlideKey }) {
  const score = SCORE[props.slide]
  const step = useStep()
  let temp = score.temps[0]![1]
  for (const [id, t] of score.temps) if (step.reached(id)) temp = t
  useLayoutEffect(() => {
    setThermo({ title: score.title, temp, band: 'band' in score ? (score.band as [number, number]) : null })
  }, [score, temp])
  return null
}
