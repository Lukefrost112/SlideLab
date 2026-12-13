import { createElement, Fragment } from 'react'
import { normalizeSteps } from './define.ts'
import { describeError } from './problems.ts'
import { stillsForSlide } from './stills.ts'
import type { Deck, DeckDef, DeckSource, FileSource, Slide, SlideDef } from './types.ts'

// Turn what the virtual module lists into decks and slides. Every file is loaded on its own: whatever is wrong with one
// (it does not parse, throws while loading, has no default export, repeats a step id) is kept as that file's `error`,
// and everything else carries on.

/** What a slide that did not load draws; the shell shows its error instead. */
const nothing = () => createElement(Fragment)

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

async function importDefault(src: FileSource): Promise<unknown> {
  if (src.error) throw new Error(src.error)
  const mod = await src.load!()
  return mod.default
}

async function loadDef(src: DeckSource): Promise<{ def: DeckDef; error?: string }> {
  try {
    const def = await importDefault(src)
    if (def === undefined) throw new Error('it has no default export. A deck file must `export default defineDeck({ title })`')
    if (!isObject(def) || typeof def.title !== 'string') throw new Error('its default export is not a deck. Use `export default defineDeck({ title })`')
    return { def: def as unknown as DeckDef }
  } catch (e) {
    return { def: { title: src.id }, error: describeError(e) }
  }
}

function broken(src: FileSource, deck: string, error: string): Slide {
  return { id: src.id, deck, file: src.file, absFile: src.absFile, error, title: src.id, steps: [{ id: 'main' }], poster: 2000, pdf: 'last', component: nothing }
}

async function loadSlide(src: FileSource, deck: DeckSource, deckDef: DeckDef): Promise<Slide> {
  try {
    const def = await importDefault(src)
    if (def === undefined) throw new Error('it has no default export. A slide file must `export default defineSlide({ title, component })`')
    if (!isObject(def) || typeof def.component !== 'function' || typeof def.title !== 'string') {
      throw new Error('its default export is not a slide. Use `export default defineSlide({ title, component })`')
    }
    const s = def as unknown as SlideDef
    const steps = normalizeSteps(s.steps)
    return {
      id: src.id,
      deck: deck.id,
      file: src.file,
      absFile: src.absFile,
      title: s.title,
      steps,
      notes: s.notes,
      poster: s.poster ?? deckDef.defaults?.poster ?? 2000,
      pdf: s.pdf ?? (s.hidden ? false : 'last'),
      hidden: s.hidden === true || undefined,
      transition: s.transition ?? deckDef.defaults?.transition,
      master: s.master,
      stills: stillsForSlide(deck.stills, src.id, steps.map((st) => st.id)),
      component: s.component,
    }
  } catch (e) {
    return broken(src, deck.id, src.error ?? describeError(e))
  }
}

export async function loadDecks(sources: DeckSource[]): Promise<Deck[]> {
  return Promise.all(
    sources.map(async (src): Promise<Deck> => {
      const { def, error } = await loadDef(src)
      const slides = await Promise.all(src.slides.map((s) => loadSlide(s, src, def)))
      // Two files that make the same id: the later one is kept, as a broken slide with an id of its own.
      const seen = new Set<string>()
      for (const s of slides) {
        if (seen.has(s.id)) {
          const dup = `Two slide files make the id "${s.id}". Rename one of them.`
          let n = 2
          while (seen.has(`${s.id}~${n}`)) n++
          Object.assign(s, { id: `${s.id}~${n}`, error: s.error ? `${dup} (also: ${s.error})` : dup, steps: [{ id: 'main' }], component: nothing })
        }
        seen.add(s.id)
      }
      return { id: src.id, root: src.root, rootPath: src.rootPath, file: src.file, absFile: src.absFile, error: error ?? (src.themeError ? (src.themeError.includes('theme.css') ? src.themeError : `theme.css: ${src.themeError}`) : undefined), def, slides }
    }),
  )
}
