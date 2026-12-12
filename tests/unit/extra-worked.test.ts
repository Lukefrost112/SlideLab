import { describe, expect, it } from 'vitest'
import { fillTemplate, placeholders, resultTex, texNumber, validateWorked } from '../../src/components/extra/worked.ts'
import type { Quantity } from '../../src/components/extra/worked.ts'

const q: Record<string, Quantity> = {
  m: { symbol: 'm', value: 0.045, unit: '\\text{kg}', at: 'mass' },
  c: { symbol: 'c', value: 900, unit: '\\text{J/(kg K)}', at: 'heat' },
  dT: { symbol: '\\Delta T', value: 30, unit: '\\text{K}', at: 'rise' },
}
const T = 'Q &= {{m}} \\cdot {{c}} \\cdot {{dT}}'

describe('worked example', () => {
  it('Q = m c dT: 0.045 kg x 900 J/(kg K) x 30 K = 1215 J (hand calculation)', () => {
    const r = resultTex({ m: 0.045, c: 900, dT: 30 }, (v) => v.m! * v.c! * v.dT!, '\\text{J}')
    expect(r.value).toBeCloseTo(1215, 9)
    expect(r.tex).toBe('1215\\,\\text{J}')
  })
  it('puts numbers into the symbols that have been reached, and leaves the rest as symbols', () => {
    const at = new Set(['mass'])
    expect(fillTemplate(T, q, (s) => at.has(s))).toBe('Q &= \\term{m}{0.045\\,\\text{kg}} \\cdot \\term{c}{c} \\cdot \\term{dT}{\\Delta T}')
    expect(fillTemplate(T, q, () => true)).toContain('\\term{dT}{30\\,\\text{K}}')
    expect(fillTemplate(T, q, () => false)).toBe('Q &= \\term{m}{m} \\cdot \\term{c}{c} \\cdot \\term{dT}{\\Delta T}')
  })
  it('writes numbers sensibly', () => {
    expect(texNumber(1215)).toBe('1215')
    expect(texNumber(0.045)).toBe('0.045')
    expect(texNumber(3.14159)).toBe('3.14')
    expect(texNumber(1.2e6)).toBe('1.2\\times 10^{6}')
    expect(texNumber(0.00042)).toBe('4.2\\times 10^{-4}')
    expect(texNumber(-7.5)).toBe('-7.5')
    expect(texNumber(0)).toBe('0')
    expect(() => texNumber(NaN)).toThrow(/finite/)
  })
  it('lists the placeholders in order', () => expect(placeholders(T)).toEqual(['m', 'c', 'dT']))
  it('refuses a placeholder without a quantity, a quantity not in the formula, a non-finite value and a non-finite result', () => {
    expect(() => validateWorked('x = {{a}} + {{b}}', { a: q.m! })).toThrow(/uses \{\{b\}\} but there is no quantity "b".*a/)
    expect(() => validateWorked('x = {{m}}', { m: q.m!, c: q.c! })).toThrow(/quantity "c" is not in the formula/)
    expect(() => validateWorked('x = {{m}}', { m: { ...q.m!, value: Infinity } })).toThrow(/finite/)
    expect(() => validateWorked(T, q)).not.toThrow()
    expect(() => resultTex({ a: 1, b: 0 }, (v) => v.a! / v.b!, undefined)).toThrow(/division by zero/)
  })
})
