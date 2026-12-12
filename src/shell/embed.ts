// A deck shown inside another page (an iframe, for example the demo website) can be stepped by that page and tells it where it is.
// Messages are plain objects. The page may only ask for "one step forward or back"; it cannot make the deck go anywhere else.

/** Parent -> deck. */
export interface StepMessage { type: 'slidelab:step'; dir: 1 | -1 }

/** Deck -> parent, after every change of slide or step. `at` and `of` count steps across the whole deck, from 1. */
export interface StateMessage { type: 'slidelab:state'; deck: string; slide: string; step: string; at: number; of: number }

export function isStepMessage(data: unknown): data is StepMessage {
  if (typeof data !== 'object' || data === null) return false
  const m = data as Record<string, unknown>
  return m.type === 'slidelab:step' && (m.dir === 1 || m.dir === -1)
}

export function isStateMessage(data: unknown): data is StateMessage {
  if (typeof data !== 'object' || data === null) return false
  const m = data as Record<string, unknown>
  return m.type === 'slidelab:state' && typeof m.deck === 'string' && typeof m.slide === 'string' && typeof m.step === 'string' && typeof m.at === 'number' && typeof m.of === 'number'
}

/** Where a slide step is among all the steps of the deck: `at` of `of`, counting from 1. */
export function deckPosition(slides: { id: string; steps: { id: string }[] }[], slide: string, stepIndex: number): { at: number; of: number } {
  let before = 0
  let found = -1
  slides.forEach((s, i) => {
    if (s.id === slide) found = i
    if (found < 0) before += s.steps.length
  })
  const total = slides.reduce((n, s) => n + s.steps.length, 0)
  return { at: found < 0 ? 0 : before + stepIndex + 1, of: total }
}

export const inFrame = (): boolean => typeof window !== 'undefined' && window.parent !== window
