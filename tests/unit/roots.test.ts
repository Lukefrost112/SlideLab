import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { explain } from '../../lab/browser.ts'
import { LabError } from '../../lab/errors.ts'
import { displayPath, scanDecks } from '../../lab/roots.ts'
import { parseSpec, resolveSlide } from '../../lab/spec.ts'

function makeRoot(deck: string, slides: string[]) {
  const root = mkdtempSync(join(tmpdir(), 'slidelab-root-'))
  mkdirSync(join(root, deck, 'slides'), { recursive: true })
  writeFileSync(join(root, deck, 'deck.ts'), '')
  for (const s of slides) writeFileSync(join(root, deck, 'slides', s), '')
  return { path: root, name: root.split('/').pop()! }
}

describe('deck roots', () => {
  it('finds decks and orders slides by file name', () => {
    const root = makeRoot('d', ['100-c.tsx', '010-a.tsx', '020-b.tsx', 'notes.md'])
    const [deck] = scanDecks([root])
    expect(deck!.slides.map((s) => s.split('/').pop())).toEqual(['010-a.tsx', '020-b.tsx', '100-c.tsx'])
  })

  it('refuses the same deck name in two roots', () => {
    expect(() => scanDecks([makeRoot('same', []), makeRoot('same', [])])).toThrow(/"same" exists in two roots/)
  })

  it('shows root-folder-relative paths for external decks', () => {
    const root = makeRoot('d', ['010-a.tsx'])
    expect(displayPath(join(root.path, 'd/slides/010-a.tsx'), [root])).toBe(`${root.name}/d/slides/010-a.tsx`)
  })
})

describe('slide specs', () => {
  it('parses [deck/]slide[@step]', () => {
    expect(parseSpec('a/b@c')).toEqual({ deck: 'a', slide: 'b', step: 'c' })
    expect(parseSpec('b', 'x')).toEqual({ deck: 'x', slide: 'b', step: undefined })
  })

  it('asks which deck when a slide name is ambiguous', () => {
    const mk = (id: string) => ({ id, title: id, hidden: false, root: 'r', rootPath: '/r', slides: [{ id: 'intro', title: 't', file: 'f', absFile: '/f', steps: ['main'], poster: 1, pdf: 'last' as const }] })
    expect(() => resolveSlide([mk('a'), mk('b')], { slide: 'intro' })).toThrow(/several decks/)
    expect(resolveSlide([mk('a'), mk('b')], { deck: 'b', slide: 'intro' }).deck.id).toBe('b')
  })
})

describe('missing browser libraries', () => {
  it('turns the launch failure into the install line, without a stack trace', () => {
    const e = explain(new Error('browserType.launch: Host system is missing dependencies to run browsers.\n error while loading shared libraries: libatk-1.0.so.0'))
    expect(e).toBeInstanceOf(LabError)
    expect(e.message).toContain('sudo pacman -S --needed at-spi2-core libxcomposite libxdamage poppler')
    expect(e.message).toContain('npx playwright install-deps chromium')
  })
})
