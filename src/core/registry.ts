import sources from 'virtual:slidelab-decks'
import type { Deck, DeckListing, Slide } from './types.ts'
import { normalizeSteps } from './define.ts'

// The Vite plugin scans every deck root and writes the imports; this only normalises what it gives us.

function build(): Deck[] {
  return sources.map((src) => {
    const deck: Deck = { id: src.id, root: src.root, rootPath: src.rootPath, def: src.def, slides: [] }
    for (const s of src.slides) {
      if (deck.slides.some((o) => o.id === s.id)) throw new Error(`Two slides called "${s.id}" in deck ${deck.id}`)
      const slide: Slide = {
        id: s.id,
        deck: src.id,
        file: s.file,
        absFile: s.absFile,
        title: s.def.title,
        steps: normalizeSteps(s.def.steps),
        notes: s.def.notes,
        poster: s.def.poster ?? src.def.defaults?.poster ?? 2000,
        pdf: s.def.pdf ?? 'last',
        transition: s.def.transition ?? src.def.defaults?.transition,
        component: s.def.component,
      }
      deck.slides.push(slide)
    }
    return deck
  })
}

export const decks: Deck[] = build()

export function findDeck(id: string): Deck | undefined {
  return decks.find((d) => d.id === id)
}

export function findSlide(deckId: string, slideId: string): Slide | undefined {
  return findDeck(deckId)?.slides.find((s) => s.id === slideId)
}

/** Plain data for the CLI and the HTTP API. */
export function listDecks(): DeckListing[] {
  return decks.map((d) => ({
    id: d.id,
    title: d.def.title,
    hidden: d.def.hidden === true,
    pdf: d.def.pdf,
    root: d.root,
    rootPath: d.rootPath,
    slides: d.slides.map((s) => ({
      id: s.id,
      title: s.title,
      file: s.file,
      absFile: s.absFile,
      notes: s.notes,
      steps: s.steps.map((st) => st.id),
      poster: s.poster,
      pdf: s.pdf,
    })),
  }))
}
