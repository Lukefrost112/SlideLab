import { describe, expect, it } from 'vitest'
import { pickGrow } from '../../src/components/extra/Grow.tsx'

describe('grow', () => {
  it('takes the largest scale at which the picture still fits', () => {
    // a picture that needs 400 px of height: in a box 600 tall it can grow by 1.5
    expect(pickGrow(1000, 600, 1.5, (_w, h) => h >= 400)).toBe(1.5)
    // in a box 500 tall: the largest k with 500 / k >= 400 is 1.25
    expect(pickGrow(1000, 500, 1.5, (_w, h) => h >= 400)).toBe(1.25)
  })
  it('does not grow when it only just fits, or does not fit at all (then it is laid out at the real size and may refuse itself)', () => {
    expect(pickGrow(1000, 400, 1.5, (_w, h) => h >= 400)).toBe(1)
    expect(pickGrow(1000, 300, 1.5, (_w, h) => h >= 400)).toBe(1)
  })
  it('also looks at the width', () => {
    expect(pickGrow(1000, 1000, 1.5, (w, _h) => w >= 800)).toBe(1.25)
  })
  it('never exceeds its maximum', () => {
    expect(pickGrow(5000, 5000, 1.3, () => true)).toBe(1.3)
  })
})
