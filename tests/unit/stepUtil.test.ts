import { describe, expect, it } from 'vitest'
import { parseStepList, pickByStep } from '../../src/components/util.ts'

describe('step helpers', () => {
  it('reads the step list out of the unknown-step error', () => {
    expect(parseStepList('Unknown step "x". This slide has: first, second, third')).toEqual(['first', 'second', 'third'])
    expect(parseStepList('something else')).toEqual([])
  })
  it('lets a step inherit from the one before, and the first entry cover earlier steps', () => {
    const ids = ['a', 'b', 'c', 'd']
    expect(pickByStep({ b: 1, d: 2 }, ids, 0)).toBe(1)
    expect(pickByStep({ b: 1, d: 2 }, ids, 2)).toBe(1)
    expect(pickByStep({ b: 1, d: 2 }, ids, 3)).toBe(2)
  })
  it('refuses a map that names no step of the slide', () => {
    expect(() => pickByStep({ z: 1 }, ['a'], 0)).toThrow(/No value/)
  })
})
