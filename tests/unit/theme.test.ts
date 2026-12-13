import { describe, expect, it } from 'vitest'
import { themeScopeProblems } from '../../lab/theme.ts'

describe('theme.css scoping', () => {
  it('accepts tokens under the deck selector, in either quote style, also inside @media', () => {
    expect(themeScopeProblems(".stage[data-deck='a'] { --color-accent: red; }", 'a')).toEqual([])
    expect(themeScopeProblems('/* c */ .stage[data-deck="a"], .stage[data-deck="a"] h1 { --x: 1 }', 'a')).toEqual([])
    expect(themeScopeProblems('@media print { .stage[data-deck="a"] { --x: 1; &:hover { --y: 2 } } }', 'a')).toEqual([])
    expect(themeScopeProblems('@font-face { font-family: X; src: url(x.woff2) }', 'a')).toEqual([])
  })

  it('refuses selectors that reach other decks', () => {
    expect(themeScopeProblems('.stage { --color-accent: red; }', 'a')).toHaveLength(1)
    expect(themeScopeProblems(':root { --x: 1 }', 'a')).toHaveLength(1)
    expect(themeScopeProblems(".stage[data-deck='b'] { --x: 1 }", 'a')).toHaveLength(1)
    expect(themeScopeProblems(".stage[data-deck='a'], .stage { --x: 1 }", 'a')).toHaveLength(1)
    expect(themeScopeProblems('@media print { .stage { --x: 1 } }', 'a')).toHaveLength(1)
    expect(themeScopeProblems('@keyframes k { from { --x: 1 } }', 'a')).toHaveLength(1)
  })

  it('knows the commas inside :is() from the commas between selectors', () => {
    expect(themeScopeProblems(".stage[data-deck='a'] :is(.x, .y) { --x: 1 }", 'a')).toEqual([])
    expect(themeScopeProblems(".stage[data-deck='a'] :is(.x, .y), .z { --x: 1 }", 'a')).toHaveLength(1)
  })

  it('does not take a deck called a for a deck called ab', () => {
    expect(themeScopeProblems(".stage[data-deck='ab'] { --x: 1 }", 'a')).toHaveLength(1)
  })
})

describe('master layer', () => {
  it('stays transparent when the slide gives it a tone (a [data-tone] box is otherwise painted opaque by the theme)', async () => {
    const { readFileSync } = await import('node:fs')
    const { resolve } = await import('node:path')
    const css = readFileSync(resolve(process.cwd(), 'src/components/components.css'), 'utf8')
    const rule = /^\.sl-master \{([^}]*)\}/m.exec(css)
    expect(rule?.[1]).toMatch(/background:\s*none/)
  })
})
