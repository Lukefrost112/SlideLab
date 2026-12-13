import type { DeckDef, SlideDef, Step, StepDef, ThemeName, Tone, TransitionName } from './types.ts'

export const TRANSITION_NAMES = ['none', 'fade', 'push', 'cover', 'wipe', 'iris', 'zoom-through', 'dissolve', 'morph', 'shader:halftone', 'shader:blinds', 'rise', 'drop', 'lift', 'dive', 'tower', 'fold', 'pixels', 'ink', 'push:up', 'push:down', 'cover:up', 'cover:down', 'wipe:up', 'wipe:down'] as const

function checkTransition(t: TransitionName | undefined, where: string): void {
  if (t !== undefined && !(TRANSITION_NAMES as readonly string[]).includes(t)) {
    throw new Error(`${where}: unknown transition "${t}". Allowed: ${TRANSITION_NAMES.join(', ')}`)
  }
}

export const THEME_NAMES: ThemeName[] = ['signal', 'instrument', 'poster']
export const TONES: Tone[] = ['light', 'dark', 'accent']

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
  if (def.theme !== undefined && !THEME_NAMES.includes(def.theme)) {
    throw new Error(`defineDeck: theme "${String(def.theme)}" is not one of: ${THEME_NAMES.join(', ')}`)
  }
  return def
}

export function defineSlide(def: SlideDef): SlideDef {
  normalizeSteps(def.steps) // fail at import time, not at the first click
  checkTransition(def.transition, `defineSlide "${def.title}"`)
  const tone = def.master ? def.master.tone : undefined
  if (tone !== undefined && !TONES.includes(tone)) throw new Error(`defineSlide: master tone "${String(tone)}" is not one of: ${TONES.join(', ')}`)
  return def
}
