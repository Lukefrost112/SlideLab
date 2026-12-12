import { describe, expect, it } from 'vitest'
import { qrPath } from '../../src/components/qr.ts'

describe('qr', () => {
  it('draws a square code with a quiet zone as one path', () => {
    const q = qrPath('https://example.org')
    expect(q.size).toBeGreaterThanOrEqual(21 + 8)
    expect(q.d.startsWith('M')).toBe(true)
    const nums = [...q.d.matchAll(/M(\d+) (\d+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const)
    for (const [x, y] of nums) {
      expect(x).toBeGreaterThanOrEqual(4)
      expect(y).toBeGreaterThanOrEqual(4)
      expect(x).toBeLessThan(q.size - 4)
    }
  })
  it('gives a bigger code for longer text', () => {
    expect(qrPath('x'.repeat(200)).size).toBeGreaterThan(qrPath('x').size)
  })
})
