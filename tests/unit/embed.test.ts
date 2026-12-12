import { describe, expect, it } from 'vitest'
import { deckPosition, isStateMessage, isStepMessage } from '../../src/shell/embed.ts'

const slides = [
  { id: 'a', steps: [{ id: 'main' }] },
  { id: 'b', steps: [{ id: 'one' }, { id: 'two' }, { id: 'three' }] },
  { id: 'c', steps: [{ id: 'main' }, { id: 'more' }] },
]

describe('embedding a deck in a page', () => {
  it('counts steps across the whole deck', () => {
    expect(deckPosition(slides, 'a', 0)).toEqual({ at: 1, of: 6 })
    expect(deckPosition(slides, 'b', 2)).toEqual({ at: 4, of: 6 })
    expect(deckPosition(slides, 'c', 1)).toEqual({ at: 6, of: 6 })
  })

  it('says 0 for a slide that is not there', () => {
    expect(deckPosition(slides, 'zzz', 0)).toEqual({ at: 0, of: 6 })
  })

  it('accepts only one step forward or back from the parent page', () => {
    expect(isStepMessage({ type: 'slidelab:step', dir: 1 })).toBe(true)
    expect(isStepMessage({ type: 'slidelab:step', dir: -1 })).toBe(true)
    expect(isStepMessage({ type: 'slidelab:step', dir: 5 })).toBe(false)
    expect(isStepMessage({ type: 'slidelab:goto', dir: 1 })).toBe(false)
    expect(isStepMessage(null)).toBe(false)
    expect(isStepMessage('slidelab:step')).toBe(false)
  })

  it('recognises the state a deck reports', () => {
    expect(isStateMessage({ type: 'slidelab:state', deck: 'd', slide: 's', step: 'x', at: 2, of: 9 })).toBe(true)
    expect(isStateMessage({ type: 'slidelab:state', deck: 'd', slide: 's', step: 'x', at: '2', of: 9 })).toBe(false)
    expect(isStateMessage(undefined)).toBe(false)
  })
})
