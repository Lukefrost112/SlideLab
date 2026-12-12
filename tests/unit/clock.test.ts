import { gsap } from 'gsap'
import { afterEach, describe, expect, it } from 'vitest'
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

// jsdom has no document.getAnimations(), so CSS animations are stood in for by this much of the Animation interface.
class FakeAnimation {
  playState = 'running'
  currentTime: number | null = 0
  effect: { getComputedTiming: () => { endTime: number } }
  constructor(endTime: number) {
    this.effect = { getComputedTiming: () => ({ endTime }) }
  }
  pause() {
    this.playState = 'paused'
  }
}

describe('manual clock and CSS animations', () => {
  let live: FakeAnimation[] = []
  const doc = document as unknown as { getAnimations?: () => FakeAnimation[] }
  doc.getAnimations = () => live
  afterEach(() => {
    live = []
  })

  it('a fresh mount at 0 follows the clock', () => {
    const clock = new Clock('manual')
    clock.reset()
    const a = new FakeAnimation(1000)
    live = [a]
    clock.seek(400)
    expect(a.playState).toBe('paused')
    expect(a.currentTime).toBe(400)
    clock.seek(250) // backwards
    expect(a.currentTime).toBe(250)
  })

  it('an animation created while the clock is at 5000 starts there, not at 0', () => {
    const clock = new Clock('manual')
    clock.reset()
    clock.seek(5000)
    const t = new FakeAnimation(600) // a transition started by a step change
    live = [t]
    clock.seek(5200)
    expect(t.currentTime).toBe(200)
    clock.seek(5600)
    expect(t.currentTime).toBe(600)
    clock.seek(5100) // and back
    expect(t.currentTime).toBe(100)
  })

  it('keeps each animation on its own start', () => {
    const clock = new Clock('manual')
    clock.reset()
    const old = new FakeAnimation(Infinity)
    live = [old]
    clock.seek(3000)
    const fresh = new FakeAnimation(500)
    live = [old, fresh]
    clock.seek(3300)
    expect([old.currentTime, fresh.currentTime]).toEqual([3300, 300])
  })

  it('reset forgets the old starts', () => {
    const clock = new Clock('manual')
    clock.reset()
    clock.seek(5000)
    const a = new FakeAnimation(600)
    live = [a]
    clock.seek(5100)
    clock.reset() // a new mount: everything starts at 0 again
    const b = new FakeAnimation(600)
    live = [b]
    clock.seek(400)
    expect(b.currentTime).toBe(400)
  })

  it('settle finishes finite animations (from their own start) and puts infinite ones at the poster', () => {
    const clock = new Clock('manual')
    clock.reset()
    const finite = new FakeAnimation(3000)
    const loop = new FakeAnimation(Infinity)
    live = [finite, loop]
    clock.settle(1000)
    expect(finite.currentTime).toBe(3000)
    expect(loop.currentTime).toBe(1000)
    expect(clock.ms).toBe(1000)

    clock.seek(5000) // already running at 5000; a new transition appears
    const t = new FakeAnimation(600)
    live = [t]
    clock.settle(1000)
    expect(t.currentTime).toBeGreaterThanOrEqual(600)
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
