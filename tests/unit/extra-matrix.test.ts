import { describe, expect, it } from 'vitest'
import { tally, validateMatrix, winners } from '../../src/components/extra/matrix.ts'
import type { MatrixRow } from '../../src/components/extra/matrix.ts'

const c = (text: string, score: number) => ({ text, score })
const rows: MatrixRow[] = [
  { label: 'Cooling', values: [c('Air', 1), c('Plate', 3), c('Immersion', 5)] },
  { label: 'Cost', values: [c('Low', 10), c('Medium', 40), c('High', 90)], better: 'lower' },
  { label: 'Weight', values: [c('Light', 2), c('Medium', 5), c('Heavy', 9)], better: 'lower' },
  { label: 'Safety', values: [c('Fair', 3), c('Good', 8), c('Good', 8)] },
]

describe('matrix', () => {
  it('the winner of a row is the highest score, or the lowest when lower is better', () => {
    expect(winners(rows[0]!)).toEqual([2])
    expect(winners(rows[1]!)).toEqual([0])
    expect(winners(rows[2]!)).toEqual([0])
  })
  it('a tie is won by every tied option', () => expect(winners(rows[3]!)).toEqual([1, 2]))
  it('tallies the rows each option wins: air 2, plate 1, immersion 2', () => {
    const t = tally(['Air', 'Plate', 'Immersion'], rows)
    expect(t.wins).toEqual([2, 1, 2])
    expect(t.best).toEqual([0, 2])
  })
  it('refuses wrong sizes, wrong value counts, non-finite scores and an unknown direction', () => {
    const o = ['Air', 'Plate', 'Immersion']
    expect(() => validateMatrix(['Air'], rows)).toThrow(/2 to 5 options/)
    expect(() => validateMatrix(o, [])).toThrow(/1 to 8 criteria/)
    expect(() => validateMatrix(o, [{ label: 'X', values: [c('a', 1)] }])).toThrow(/"X" has 1 values for 3 options/)
    expect(() => validateMatrix(o, [{ label: 'X', values: [c('a', 1), c('b', NaN), c('c', 3)] }])).toThrow(/option "Plate".*not a finite/)
    expect(() => validateMatrix(o, [{ label: 'X', better: 'best' as never, values: [c('a', 1), c('b', 2), c('c', 3)] }])).toThrow(/higher.*lower/)
    expect(() => validateMatrix(o, rows)).not.toThrow()
  })
})
