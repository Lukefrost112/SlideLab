import { describe, expect, it } from 'vitest'
import { runningOrder } from '../../src/core/order.ts'
import { pagesOf } from '../../lab/export.ts'

const slides = [{ id: 'a' }, { id: 'x', hidden: true }, { id: 'b' }, { id: 'y', hidden: true }]
const ids = (from: string) => runningOrder(slides, from).map((s) => s.id)

describe('hidden slides', () => {
  it('are not in the way of the talk, and follow each other', () => {
    expect(ids('a')).toEqual(['a', 'b'])
    expect(ids('x')).toEqual(['x', 'y'])
  })
  it('are not in the PDF', () => {
    const deck = { id: 'd', pdf: undefined, slides: slides.map((s) => ({ ...s, title: s.id, file: '', absFile: '', steps: ['main'], poster: 0, pdf: s.hidden ? (false as const) : ('last' as const) })) }
    expect(pagesOf(deck).map((p) => p.slide)).toEqual(['a', 'b'])
  })
})
