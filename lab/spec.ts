import type { DeckListing, SlideListing } from '../src/core/types.ts'
import { LabError } from './errors.ts'

/** "[deck/]slide[@step]" */
export interface Spec { deck?: string; slide: string; step?: string }

export function parseSpec(arg: string, deckFlag?: string): Spec {
  const [path = '', step] = arg.split('@')
  const parts = path.split('/')
  const slide = parts.pop() ?? ''
  const deck = parts.pop() ?? deckFlag
  if (!slide) throw new LabError(`Bad slide "${arg}". Use [deck/]slide[@step]`)
  return { deck, slide, step }
}

export function resolveSlide(decks: DeckListing[], spec: Spec): { deck: DeckListing; slide: SlideListing } {
  const where = spec.deck ? decks.filter((d) => d.id === spec.deck) : decks
  if (spec.deck && where.length === 0) throw new LabError(`No deck "${spec.deck}". Decks: ${decks.map((d) => d.id).join(', ') || '(none)'}`)
  const found = where.flatMap((deck) => deck.slides.filter((s) => s.id === spec.slide).map((slide) => ({ deck, slide })))
  if (found.length === 0) {
    const all = where.flatMap((d) => d.slides.map((s) => `${d.id}/${s.id}`))
    throw new LabError(`No slide "${spec.slide}". Slides: ${all.join(', ') || '(none)'}`)
  }
  if (found.length > 1) throw new LabError(`"${spec.slide}" is in several decks (${found.map((f) => f.deck.id).join(', ')}). Say which: <deck>/${spec.slide}`)
  const hit = found[0]!
  if (spec.step && spec.step !== 'all' && !hit.slide.steps.includes(spec.step)) {
    throw new LabError(`No step "${spec.step}" in ${hit.deck.id}/${hit.slide.id}. Steps: ${hit.slide.steps.join(', ')}`)
  }
  return hit
}
