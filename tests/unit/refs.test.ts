import { describe, expect, it } from 'vitest'
import { citeMark, formatApa, formatIeee, listOrder } from '../../src/components/refs.ts'
import type { Reference, Seg } from '../../src/components/refs.ts'

const text = (segs: Seg[]) => segs.map((s) => s.text).join('')
const article: Reference = { id: 'a', type: 'article', authors: ['Example, A. B.', 'Sample, C.'], year: 2021, title: 'Counting energy in small cells', venue: 'Journal of Samples', volume: 12, issue: 3, pages: '45-58' }
const book: Reference = { id: 'b', type: 'book', authors: ['Placeholder, D.'], year: 2019, title: 'Units for engineers', publisher: 'Demo Press' }

describe('references', () => {
  it('formats an article in APA, with the journal and volume in italics', () => {
    const s = formatApa(article)
    expect(text(s)).toBe('Example, A. B., & Sample, C. (2021). Counting energy in small cells. Journal of Samples, 12(3), 45–58.')
    expect(s.filter((x) => x.italic).map((x) => x.text)).toEqual(['Journal of Samples', '12'])
  })
  it('formats a book in APA with the title in italics', () => {
    const s = formatApa(book)
    expect(text(s)).toBe('Placeholder, D. (2019). Units for engineers. Demo Press.')
    expect(s.find((x) => x.italic)?.text).toBe('Units for engineers.')
  })
  it('formats an article in IEEE with initials first', () => {
    expect(text(formatIeee(article))).toBe('A. B. Example and C. Sample, “Counting energy in small cells,” Journal of Samples, vol. 12, no. 3, pp. 45–58, 2021.')
  })
  it('shortens long IEEE author lists', () => {
    const many = { ...article, authors: ['A, A.', 'B, B.', 'C, C.', 'D, D.', 'E, E.', 'F, F.', 'G, G.'] }
    expect(text(formatIeee(many))).toContain('A. A et al.')
  })
  it('makes the in-text mark', () => {
    expect(citeMark(article, 2, 'ieee')).toBe('[3]')
    expect(citeMark(article, 0, 'apa')).toBe('(Example & Sample, 2021)')
    expect(citeMark({ ...article, authors: ['X, Y.', 'Z, Z.', 'W, W.'] }, 0, 'apa')).toBe('(X et al., 2021)')
  })
  it('sorts APA lists by family name and keeps IEEE lists in the order given', () => {
    expect(listOrder([book, article], 'apa').map((r) => r.id)).toEqual(['a', 'b'])
    expect(listOrder([book, article], 'ieee').map((r) => r.id)).toEqual(['b', 'a'])
  })
})
