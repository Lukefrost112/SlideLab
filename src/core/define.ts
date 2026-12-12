import type { DeckDef, SlideDef, Step, StepDef, TransitionName } from './types.ts'

export const TRANSITION_NAMES = ['none', 'fade', 'push', 'cover', 'wipe', 'iris', 'zoom-through', 'dissolve', 'morph', 'shader:halftone', 'shader:blinds'] as const

function checkTransition(t: TransitionName | undefined, where: string): void {
  if (t !== undefined && !(TRANSITION_NAMES as readonly string[]).includes(t)) {
    throw new Error(`${where}: unknown transition "${t}". Allowed: ${TRANSITION_NAMES.join(', ')}`)
  }
}

export function normalizeSteps(defs: StepDef[] | undefined): Step[] {
  if (!defs || defs.length === 0) return [{ id: 'main' }]
  const steps = defs.map((d) => (typeof d === 'string' ? { id: d } : d))
  const seen = new Set<string>()
  for (const s of steps) {
    if (!s.id || /[\s/@]/.test(s.id)) throw new Error(`Bad step id "${s.id}": no spaces, "/" or "@"`)
    if (seen.has(s.id)) throw new Error(`Duplicate step id "${s.id}"`)
    seen.add(s.id)
  }
  return steps
}

export function defineDeck(def: DeckDef): DeckDef {
  checkTransition(def.defaults?.transition, 'defineDeck defaults.transition')
  return def
}

export function defineSlide(def: SlideDef): SlideDef {
  normalizeSteps(def.steps) // fail at import time, not at the first click
  checkTransition(def.transition, `defineSlide "${def.title}"`)
  return def
}
