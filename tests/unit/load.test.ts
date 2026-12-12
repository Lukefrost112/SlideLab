import { describe, expect, it } from 'vitest'
import { loadDecks } from '../../src/core/load.ts'
import { describeError, oneLine, problemLine } from '../../src/core/problems.ts'
import type { DeckSource, FileSource } from '../../src/core/types.ts'
import { explainTransformError } from '../../lab/vite-plugin.ts'

const component = () => null as never
const slideFile = (id: string, def: unknown, extra: Partial<FileSource> = {}): FileSource => ({
  id,
  file: `decks/d/slides/${id}.tsx`,
  absFile: `/r/decks/d/slides/${id}.tsx`,
  load: () => Promise.resolve({ default: def }),
  ...extra,
})
const deckSource = (slides: FileSource[], extra: Partial<DeckSource> = {}): DeckSource => ({
  id: 'd',
  file: 'decks/d/deck.ts',
  absFile: '/r/decks/d/deck.ts',
  root: 'decks',
  rootPath: '/r/decks',
  load: () => Promise.resolve({ default: { title: 'Deck D' } }),
  slides,
  ...extra,
})

describe('loading decks one file at a time', () => {
  it('keeps every good slide, in order, when others fail in any way', async () => {
    const [deck] = await loadDecks([
      deckSource([
        slideFile('a', { title: 'A', component }),
        slideFile('syntax', undefined, { error: 'Unexpected token (line 2, column 9)', load: undefined }),
        slideFile('throws', undefined, { load: () => Promise.reject(new Error('Duplicate step id "x"')) }),
        slideFile('nodefault', undefined, { load: () => Promise.resolve({}) }),
        slideFile('notaslide', { title: 'x' }),
        slideFile('dupsteps', { title: 'D', steps: ['x', 'x'], component }),
        slideFile('b', { title: 'B', steps: ['one', 'two'], component }),
      ]),
    ])
    expect(deck!.slides.map((s) => s.id)).toEqual(['a', 'syntax', 'throws', 'nodefault', 'notaslide', 'dupsteps', 'b'])
    const errors = Object.fromEntries(deck!.slides.map((s) => [s.id, s.error]))
    expect(errors.a).toBeUndefined()
    expect(errors.b).toBeUndefined()
    expect(errors.syntax).toBe('Unexpected token (line 2, column 9)')
    expect(errors.throws).toBe('Duplicate step id "x"')
    expect(errors.nodefault).toMatch(/no default export/)
    expect(errors.notaslide).toMatch(/not a slide/)
    expect(errors.dupsteps).toMatch(/Duplicate step id "x"/)
    // a broken slide can still be listed, linked to and navigated through: one step, nothing to draw
    const syntax = deck!.slides[1]!
    expect(syntax.steps).toEqual([{ id: 'main' }])
    expect(syntax.file).toBe('decks/d/slides/syntax.tsx')
    expect(deck!.slides[6]!.steps.map((s) => s.id)).toEqual(['one', 'two'])
  })

  it('never calls load() for a file the plugin already knows is broken', async () => {
    let called = false
    const [deck] = await loadDecks([deckSource([slideFile('x', undefined, { error: 'bad', load: () => ((called = true), Promise.resolve({})) })])])
    expect(called).toBe(false)
    expect(deck!.slides[0]!.error).toBe('bad')
  })

  it('a broken deck file leaves the deck standing, titled by its folder, with its slides', async () => {
    const [deck] = await loadDecks([
      deckSource([slideFile('a', { title: 'A', component })], { load: () => Promise.resolve({}) }),
      deckSource([slideFile('a', { title: 'A', component })], { id: 'e', error: 'Expected `}`', load: undefined }),
      deckSource([slideFile('a', { title: 'A', component })], { id: 'f', themeError: 'a deck theme must only touch its own deck' }),
    ])
    expect(deck!.error).toMatch(/no default export/)
    expect(deck!.def.title).toBe('d')
    expect(deck!.slides[0]!.error).toBeUndefined()
    const all = await loadDecks([deckSource([], { id: 'e', error: 'Expected `}`', load: undefined }), deckSource([], { id: 'f', themeError: 'a deck theme must only touch its own deck' })])
    expect(all[0]!.error).toBe('Expected `}`')
    expect(all[1]!.error).toBe('theme.css: a deck theme must only touch its own deck')
    expect(all[1]!.def.title).toBe('Deck D')
  })

  it('a repeated slide id does not stop the registry: the later file becomes a broken slide of its own', async () => {
    const [deck] = await loadDecks([deckSource([slideFile('a', { title: 'First', component }), slideFile('a', { title: 'Second', component })])])
    expect(deck!.slides.map((s) => s.id)).toEqual(['a', 'a~2'])
    expect(deck!.slides[0]!.error).toBeUndefined()
    expect(deck!.slides[1]!.error).toMatch(/Two slide files make the id "a"/)
  })

  it('takes the poster time from the slide, then the deck, then 2000', async () => {
    const [deck] = await loadDecks([
      deckSource([slideFile('a', { title: 'A', component, poster: 500 }), slideFile('b', { title: 'B', component })], { load: () => Promise.resolve({ default: { title: 'D', defaults: { poster: 900 } } }) }),
    ])
    expect(deck!.slides.map((s) => s.poster)).toEqual([500, 900])
  })
})

describe('words for problems', () => {
  it('names the error type, and explains the browser\'s useless module-load message', () => {
    expect(describeError(new TypeError('x is undefined'))).toBe('TypeError: x is undefined')
    expect(describeError(new Error('plain'))).toBe('plain')
    expect(describeError(new TypeError('Failed to fetch dynamically imported module: http://localhost:1/a.tsx'))).toMatch(/could not be loaded/)
    expect(describeError('text')).toBe('text')
  })
  it('puts several lines on one', () => {
    expect(oneLine('a\n  b\n\nc')).toBe('a b c')
    expect(oneLine('x'.repeat(500), 10)).toHaveLength(10)
    expect(problemLine('decks/d/slides/a.tsx', 'one\ntwo')).toBe('decks/d/slides/a.tsx: one two')
  })
  it('reads what the Vite transform says about a syntax error: file, place and reason on one line', () => {
    const oxc = `Transform failed with 1 error:\n\n[PARSE_ERROR] Expected corresponding JSX closing tag for 'p'.\n   ╭─[ ../x/decks/d/slides/a.tsx:2:99 ]\n   │\n 2 │ code\n───╯\n`
    const own = explainTransformError(Object.assign(new Error(oxc), { id: '/r/decks/d/slides/a.tsx' }), '/r/decks/d/slides/a.tsx', [])
    expect(own).toBe("Expected corresponding JSX closing tag for 'p'. (line 2, column 99)")
    const dep = explainTransformError(Object.assign(new Error(oxc), { id: '/r/decks/d/components/N.tsx' }), '/r/decks/d/slides/a.tsx', [{ path: '/r/decks', name: 'decks' }])
    expect(dep).toBe("Expected corresponding JSX closing tag for 'p'. decks/d/components/N.tsx (line 2, column 99)")
    const missing = explainTransformError(
      Object.assign(new Error('Failed to resolve import "../assets/nope.png" from "../../x/a.tsx". Does the file exist?'), { id: '/r/decks/d/slides/a.tsx', loc: { file: '/r/decks/d/slides/a.tsx', line: 2, column: 17 } }),
      '/r/decks/d/slides/a.tsx',
      [],
    )
    expect(missing).toBe('Failed to resolve import "../assets/nope.png". Does the file exist? (line 2, column 17)')
  })
})
