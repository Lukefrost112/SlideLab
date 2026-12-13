import { describe, expect, it } from 'vitest'
import { MAX_CHARS, parseKey, pickSize, plainText, SIZES } from '../../src/components/extra/keyidea.ts'

describe('keyidea', () => {
  it('splits key phrases between stars', () => {
    expect(parseKey('Heat is *carried away* by the *plate*.')).toEqual([
      { text: 'Heat is ', key: false }, { text: 'carried away', key: true }, { text: ' by the ', key: false }, { text: 'plate', key: true }, { text: '.', key: false },
    ])
    expect(parseKey('*All key*')).toEqual([{ text: 'All key', key: true }])
    expect(plainText('Heat is *carried away* by the *plate*.')).toBe('Heat is carried away by the plate.')
  })
  it('refuses an odd star and an empty phrase', () => {
    expect(() => parseKey('Heat is *carried away')).toThrow(/odd number/)
    expect(() => parseKey('Heat is ** carried')).toThrow(/empty/)
  })
  it('the longer the sentence, the smaller the size, never below the smallest', () => {
    const sizes = [20, 60, 100, 140, 180].map((n) => pickSize(n, 1728, 640))
    for (let i = 1; i < sizes.length; i++) expect(sizes[i]!).toBeLessThanOrEqual(sizes[i - 1]!)
    expect(sizes[0]!).toBe(SIZES[0])
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(SIZES[SIZES.length - 1]!)
  })
  it('the chosen size really fits by the estimate it is based on', () => {
    for (const n of [30, 80, 120, 170]) {
      const s = pickSize(n, 1728, 640)
      const lines = Math.ceil(n / Math.floor(1728 / (0.52 * s))) + 0.35
      expect(lines * s * 1.04).toBeLessThanOrEqual(640)
    }
  })
  it('refuses a sentence that is too long or has no room', () => {
    expect(() => pickSize(MAX_CHARS + 1, 1728, 640)).toThrow(/at most/)
    expect(() => pickSize(150, 600, 200)).toThrow(/do not fit/)
  })
})
