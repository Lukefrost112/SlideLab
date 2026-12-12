import { gsap } from 'gsap'
import { describe, expect, it } from 'vitest'
import { Clock } from '../../src/core/clock.ts'
import { random } from '../../src/core/random.ts'

describe('manual clock', () => {
  it('only moves when told to, and drives GSAP', () => {
    const clock = new Clock('manual')
    clock.reset()
    const v = { x: 0 }
    gsap.to(v, { x: 100, duration: 2, ease: 'none' })
    clock.seek(1000)
    expect(v.x).toBeCloseTo(50)
    clock.advance(500)
    expect(clock.ms).toBe(1500)
    expect(v.x).toBeCloseTo(75)
    clock.seek(500) // going backwards works
    expect(v.x).toBeCloseTo(25)
  })

  it('refuses to be moved by hand in live mode', () => {
    expect(() => new Clock('live').seek(1)).toThrow(/manual mode/)
  })

  it('settle finishes finite tweens and puts loops at the poster time', () => {
    const clock = new Clock('manual')
    clock.reset()
    const finite = { x: 0 }
    const loop = { r: 0 }
    gsap.to(finite, { x: 10, duration: 5, ease: 'none' }) // longer than the poster
    gsap.to(loop, { r: 360, duration: 4, ease: 'none', repeat: -1 })
    clock.settle(1000)
    expect(finite.x).toBe(10)
    expect(loop.r).toBeCloseTo(90) // 1 s into a 4 s loop, not 5 s
    expect(clock.ms).toBe(1000)
  })

  it('settle gives the same result whatever happened before', () => {
    const clock = new Clock('manual')
    const run = () => {
      clock.reset()
      const loop = { r: 0 }
      gsap.to(loop, { r: 360, duration: 4, ease: 'none', repeat: -1 })
      clock.settle(1500)
      return loop.r
    }
    const first = run()
    clock.seek(777)
    expect(run()).toBe(first)
  })

  it('notifies subscribers and renderers', () => {
    const clock = new Clock('manual')
    let calls = 0
    const drawn: number[] = []
    clock.subscribe(() => calls++)
    clock.addRenderer({ draw: (ms) => drawn.push(ms) })
    clock.seek(40)
    clock.draw()
    expect(calls).toBe(1)
    expect(drawn).toEqual([40])
  })
})

describe('random(seed)', () => {
  it('repeats for the same seed and differs for another', () => {
    const a = random('slide')
    const b = random('slide')
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
    expect(random(1)()).not.toBe(random(2)())
  })

  it('stays inside [0, 1)', () => {
    const r = random(42)
    for (let i = 0; i < 1000; i++) {
      const v = r()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })
})
