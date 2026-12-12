import { describe, expect, it } from 'vitest'
import { Governor, guessLevel } from '../../src/three/quality.ts'

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148'
const PIXEL = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'
const ANDROID_TABLET = 'Mozilla/5.0 (Linux; Android 14; SM-X900) AppleWebKit/537.36 Chrome/120 Safari/537.36'
const DESKTOP = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36'

describe('first guess of the quality level', () => {
  it('a software renderer goes straight to still pictures', () => {
    expect(guessLevel('Google SwiftShader', DESKTOP, 16)).toBe('still')
    expect(guessLevel('llvmpipe (LLVM 15)', DESKTOP, 8)).toBe('still')
  })
  it('phones start low, tablets medium, strong desktops high', () => {
    expect(guessLevel('', IPHONE, 6, 5)).toBe('low')
    expect(guessLevel('Adreno (TM) 740', PIXEL, 8, 5)).toBe('low')
    expect(guessLevel('', ANDROID_TABLET, 8, 5)).toBe('medium')
    expect(guessLevel('', DESKTOP.replace('X11; Linux x86_64', 'Macintosh; Intel Mac OS X 10_15_7'), 8, 5)).toBe('medium') // an iPad that says it is a Mac
    expect(guessLevel('NVIDIA GeForce RTX 4070', DESKTOP, 16)).toBe('high')
  })
  it('a weak integrated card on four cores starts medium', () => {
    expect(guessLevel('Intel(R) UHD Graphics', DESKTOP, 4)).toBe('medium')
  })
})

describe('Governor', () => {
  const run = (g: Governor, gaps: number[], start = 1000) => { let t = start; g.tick(t, true); for (const d of gaps) { t += d; g.tick(t, true) } }
  it('steps down one level when a move is slow, and never up', () => {
    const seen: string[] = []
    const g = new Governor('high', false, (l) => seen.push(l))
    run(g, Array(13).fill(30))
    expect(seen).toEqual(['medium'])
    run(g, Array(13).fill(10))
    expect(seen).toEqual(['medium'])
  })
  it('two frames over 250 ms in a row go straight to still, from any level', () => {
    const seen: string[] = []
    const g = new Governor('high', false, (l) => seen.push(l))
    run(g, [300, 400])
    expect(seen).toEqual(['still'])
  })
  it('one slow frame alone is not enough, and a fixed level never changes', () => {
    const seen: string[] = []
    run(new Governor('high', false, (l) => seen.push(l)), [400, 16, 400, 16])
    expect(seen).toEqual([])
    run(new Governor('high', true, (l) => seen.push(l)), [400, 400, 400])
    expect(seen).toEqual([])
  })
})
