import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { pickMotion } from '../../src/core/motion.ts'

describe('motion setting', () => {
  it('is full unless somebody asks for less', () => {
    expect(pickMotion('', null)).toBe('full')
    expect(pickMotion('?motion=nonsense', 'nonsense')).toBe('full')
  })
  it('takes the address before the remembered choice', () => {
    expect(pickMotion('', 'reduced')).toBe('reduced')
    expect(pickMotion('?motion=full', 'reduced')).toBe('full')
    expect(pickMotion('?mode=x&motion=system', null)).toBe('system')
  })
  it('is asked in one place only', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && f !== 'core/motion.ts')
    expect(files.filter((f) => /matchMedia\([^)]*reduced-motion/.test(readFileSync(`src/${f}`, 'utf8')))).toEqual([])
  })
})
