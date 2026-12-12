import { describe, expect, it } from 'vitest'
import { compareFiles, deckIdFromFile, slideIdFromFile } from '../../src/core/paths.ts'

describe('slide ordering', () => {
  it('derives ids from file names', () => {
    expect(slideIdFromFile('decks/ev/slides/010-title.tsx')).toBe('title')
    expect(slideIdFromFile('/abs/x/slides/5-a-b.tsx')).toBe('a-b')
    expect(deckIdFromFile('/decks/ev/slides/010-title.tsx')).toBe('ev')
  })

  it('sorts by file name with numbers compared as numbers', () => {
    const files = ['s/100-c.tsx', 's/020-b.tsx', 's/010-a.tsx', 's/9-z.tsx', 's/010-0.tsx']
    expect(files.sort(compareFiles)).toEqual(['s/9-z.tsx', 's/010-0.tsx', 's/010-a.tsx', 's/020-b.tsx', 's/100-c.tsx'])
  })

  it('leaves room to insert a slide between two others', () => {
    expect(['s/015-new.tsx', 's/020-b.tsx', 's/010-a.tsx'].sort(compareFiles)).toEqual(['s/010-a.tsx', 's/015-new.tsx', 's/020-b.tsx'])
  })
})
