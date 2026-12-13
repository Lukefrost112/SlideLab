import sources from 'virtual:slidelab-decks'
import type { Deck, DeckListing, Slide } from './types.ts'
import { loadDecks } from './load.ts'

// The Vite plugin scans every deck root and lists the files; load.ts imports them one by one.

/** Filled by loadRegistry(). Empty before it. */
export const decks: Deck[] = []

let loading: Promise<Deck[]> | null = null

/** Import every deck and slide. Never rejects: a file that fails is kept, with its `error`. Call (and await) it before reading `decks`. */
export function loadRegistry(): Promise<Deck[]> {
  loading ??= loadDecks(sources).then((loaded) => {
    decks.splice(0, decks.length, ...loaded)
    return decks
  })
  return loading
}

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
    file: d.file,
    error: d.error,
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
      hidden: s.hidden,
      error: s.error,
    })),
  }))
}
