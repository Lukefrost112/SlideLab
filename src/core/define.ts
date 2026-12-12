import type { DeckDef, SlideDef, Step, StepDef } from './types.ts'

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
  return def
}

export function defineSlide(def: SlideDef): SlideDef {
  normalizeSteps(def.steps) // fail at import time, not at the first click
  return def
}
