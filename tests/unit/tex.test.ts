import { describe, expect, it } from 'vitest'
import { texSource, wrapLine } from '../../src/components/Tex.tsx'

describe('tex lines', () => {
  it('wraps each aligned cell so a whole line can be hidden', () => {
    expect(wrapLine('a &= b + c', 'ln-0')).toBe('\\htmlClass{ln-0}{a }&\\htmlClass{ln-0}{= b + c}')
    expect(wrapLine('&= d', 'ln-1')).toBe('&\\htmlClass{ln-1}{= d}')
  })
  it('builds an aligned block from lines', () => {
    expect(texSource({ lines: [{ tex: 'a &= b' }, { tex: '&= c' }] })).toMatch(/^\\begin\{aligned\}.*\\\\.*\\end\{aligned\}$/)
  })
  it('refuses both tex and lines, and neither', () => {
    expect(() => texSource({ tex: 'x', lines: [{ tex: 'y' }] })).toThrow(/either/)
    expect(() => texSource({})).toThrow(/needs/)
  })
})
