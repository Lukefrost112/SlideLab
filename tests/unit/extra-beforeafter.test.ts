import { describe, expect, it } from 'vitest'
import { labelFade, splitFromKey, splitFromPointer } from '../../src/components/extra/beforeafter.ts'

describe('splitFromPointer', () => {
  it('is the fraction of the box the pointer is across, clamped', () => {
    expect(splitFromPointer(300, { left: 100, width: 400 })).toBeCloseTo(0.5)
    expect(splitFromPointer(50, { left: 100, width: 400 })).toBe(0)
    expect(splitFromPointer(900, { left: 100, width: 400 })).toBe(1)
  })
  it('gives the same answer when the stage is scaled by CSS (screen pixels shrink together)', () => {
    // a 1920 px box shown at 0.5: left edge at 40, 960 wide on screen; pointer 40 + 0.3 * 960
    const full = splitFromPointer(0.3 * 1920, { left: 0, width: 1920 })
    const half = splitFromPointer(40 + 0.3 * 960, { left: 40, width: 960 })
    expect(half).toBeCloseTo(full, 10)
  })
  it('keeps the grab offset, so the divider does not jump to the pointer', () => {
    // divider at 0.5, pointer pressed at 0.55: grab = 0.05; moving to 0.65 gives 0.6
    expect(splitFromPointer(0.65 * 1000, { left: 0, width: 1000 }, 0.05)).toBeCloseTo(0.6)
  })
  it('does not divide by zero for a box with no width', () => {
    expect(splitFromPointer(5, { left: 0, width: 0 })).toBe(0.5)
  })
})

describe('splitFromKey', () => {
  it('moves by steps and stops at the ends', () => {
    expect(splitFromKey(0.5, 'ArrowRight')).toBeCloseTo(0.55)
    expect(splitFromKey(0.5, 'ArrowLeft')).toBeCloseTo(0.45)
    expect(splitFromKey(0.98, 'ArrowRight')).toBe(1)
    expect(splitFromKey(0.1, 'PageDown')).toBe(0)
    expect(splitFromKey(0.5, 'PageUp')).toBeCloseTo(0.7)
    expect(splitFromKey(0.5, 'Home')).toBe(0)
    expect(splitFromKey(0.5, 'End')).toBe(1)
  })
  it('leaves other keys alone, so Space and Enter still step the deck', () => {
    expect(splitFromKey(0.5, ' ')).toBeNull()
    expect(splitFromKey(0.5, 'Enter')).toBeNull()
    expect(splitFromKey(0.5, 'f')).toBeNull()
  })
})

describe('labelFade', () => {
  it('is 1 with room, 0 when squeezed, and soft in between', () => {
    expect(labelFade(500, 200)).toBe(1)
    expect(labelFade(150, 200)).toBe(0)
    expect(labelFade(245, 200)).toBeCloseTo(0.5)
  })
})
