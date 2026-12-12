import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { gsap } from 'gsap'
import { afterEach, describe, expect, it } from 'vitest'
import { clock } from '../../src/core/clock.ts'
import { normalizeSteps } from '../../src/core/define.ts'
import { Reveal, StepProvider, interpolate, useMotion, useStep, useStepValue, valueAt } from '../../src/core/steps.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const steps = normalizeSteps(['a', 'b', { id: 'c', notes: 'n' }, 'd'])

describe('step definitions', () => {
  it('defaults to one step called main', () => {
    expect(normalizeSteps(undefined)).toEqual([{ id: 'main' }])
  })
  it('rejects duplicate and badly named steps', () => {
    expect(() => normalizeSteps(['a', 'a'])).toThrow(/Duplicate/)
    expect(() => normalizeSteps(['a b'])).toThrow(/Bad step id/)
  })
})

describe('valueAt', () => {
  it('inherits the previous step when a step is missing', () => {
    const map = { a: 1, c: 3 }
    expect([0, 1, 2, 3].map((i) => valueAt(steps, map, i))).toEqual([1, 1, 3, 3])
  })
  it('explains when the first step has no value', () => {
    expect(() => valueAt(steps, { b: 2 }, 0)).toThrow(/no value for step "a"/)
  })
})

describe('interpolate', () => {
  it('handles numbers, tuples and records, and ends exactly on the target', () => {
    expect(interpolate(0, 10, 0.5)).toBe(5)
    expect(interpolate([0, 10], [10, 20], 0.5)).toEqual([5, 15])
    expect(interpolate({ x: 0, y: 4 }, { x: 2, y: 8 }, 0.5)).toEqual({ x: 1, y: 6 })
    expect(interpolate(0.1, 0.7, 1)).toBe(0.7)
  })
  it('switches strings only at the end', () => {
    expect(interpolate('a', 'b', 0.5)).toBe('a')
    expect(interpolate('a', 'b', 1)).toBe('b')
  })
  it('lets numbers overshoot, and only a finished move snaps to the target', () => {
    expect(interpolate(0, 10, 1.2, false)).toBeCloseTo(12)
    expect(interpolate(10, 0, -0.1, false)).toBeCloseTo(11)
    expect(interpolate([0, 10], [10, 20], 1.5, false)).toEqual([15, 25])
    expect(interpolate({ x: 0 }, { x: 2 }, 1.5, false)).toEqual({ x: 3 })
    expect(interpolate('a', 'b', 1.2, false)).toBe('a')
    expect(interpolate(false, true, 1.2, false)).toBe(false)
    expect(interpolate(0, 10, 1.2, true)).toBe(10)
  })
})

let container: HTMLDivElement | null = null
afterEach(() => {
  container?.remove()
  container = null
})

function mount(index: number, ui: () => ReturnType<typeof createElement>) {
  container ??= document.body.appendChild(document.createElement('div'))
  const root = createRoot(container)
  const render = (i: number) => act(() => root.render(createElement(StepProvider, { steps, index: i }, createElement(ui))))
  render(index)
  return { render, text: () => container!.textContent }
}

describe('hooks', () => {
  it('useStep reports id, is(), reached() and direction', () => {
    const view = mount(1, () => {
      const s = useStep()
      return createElement('p', null, `${s.id} ${s.index} ${s.is('b')} ${s.reached('c')} ${s.direction}`)
    })
    expect(view.text()).toBe('b 1 true false 1')
    view.render(0)
    expect(view.text()).toBe('a 0 false false -1')
  })

  it('useStepValue starts at the step value, then follows the clock when the step changes', () => {
    clock.reset()
    const view = mount(0, () => {
      const v = useMotion(useStepValue({ a: 0, c: 100 }, { duration: 1, ease: 'none' }))
      return createElement('p', null, String(Math.round(v)))
    })
    expect(view.text()).toBe('0')
    view.render(2)
    act(() => clock.seek(500))
    expect(view.text()).toBe('50')
    act(() => clock.seek(1000))
    expect(view.text()).toBe('100')
    view.render(1) // b inherits a, so it goes back: backwards works like forwards
    act(() => clock.seek(2000))
    expect(view.text()).toBe('0')
    gsap.globalTimeline.clear()
  })

  it('an overshooting ease passes the target and settles on it; strings switch only when the move ends', () => {
    clock.reset()
    const view = mount(0, () => {
      const n = useMotion(useStepValue({ a: 0, c: 100 }, { duration: 1, ease: 'back.out(4)' }))
      const s = useMotion(useStepValue({ a: 'old', c: 'new' }, { duration: 1, ease: 'back.out(4)' }))
      return createElement('p', null, `${n.toFixed(1)} ${s}`)
    })
    view.render(2)
    let peak = 0
    for (let ms = 100; ms < 1000; ms += 100) {
      act(() => clock.seek(ms))
      const [n, s] = view.text()!.split(' ')
      peak = Math.max(peak, Number(n))
      expect(s).toBe('old') // eased progress passes 1 well before the move ends
    }
    expect(peak).toBeGreaterThan(105)
    act(() => clock.seek(1000))
    expect(view.text()).toBe('100.0 new')
    gsap.globalTimeline.clear()
  })

  it('Reveal hides content before its step and shows it from then on', () => {
    clock.reset()
    const view = mount(0, () => createElement(Reveal, { at: 'b', until: 'd', children: createElement('span', { id: 'x' }, 'hello') }))
    const wrapper = () => document.getElementById('x')!.parentElement!
    expect(wrapper().style.visibility).toBe('hidden')
    view.render(1)
    act(() => clock.seek(1000))
    expect(wrapper().style.opacity).toBe('1')
    view.render(3)
    act(() => clock.seek(2000))
    expect(wrapper().style.visibility).toBe('hidden')
  })

  it('Reveal names unknown steps in its error', () => {
    expect(() => mount(0, () => createElement(Reveal, { at: 'nope', children: null }))).toThrow(/names step "nope"/)
  })
})

// ---- quick reversals ----

/** Small seeded generator (LCG): the same sequences every run. */
function lcg(seed: number): () => number {
  let x = seed
  return () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296
}

const fuzzSteps = normalizeSteps(['a', 'b', 'c', 'd', 'e'])

/** Every kind of value the hooks can follow, an eased one with a delay, and a Reveal; all as one string. */
function Everything() {
  const n = useMotion(useStepValue({ a: 0, c: 100, d: 40 }, { duration: 0.6 }))
  const v = useMotion(useStepValue({ a: [0, 0], b: [10, 5], d: [3, 9] } as Record<string, number[]>, { duration: 0.4, delay: 0.1, ease: 'back.out(2)' }))
  const r = useMotion(useStepValue({ a: { x: 0 }, c: { x: 7 }, e: { x: -2 } } as Record<string, Record<string, number>>, { duration: 1, ease: 'none' }))
  const s = useMotion(useStepValue({ a: 'one', c: 'two', e: 'three' } as Record<string, string>, { duration: 0.3 }))
  const f = useMotion(useStepValue({ a: false, d: true } as Record<string, boolean>, { duration: 0.2 }))
  return createElement(
    'div',
    null,
    createElement('p', { id: 'values' }, JSON.stringify([n, v, r, s, f])),
    createElement(Reveal, { at: 'b', until: 'd', children: createElement('span', null, 'x') }),
    createElement(Reveal, { at: 'c', from: { x: 40, scale: 0.5 }, children: createElement('span', null, 'y') }),
  )
}

function mountAt(index: number) {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const render = (i: number) => act(() => root.render(createElement(StepProvider, { steps: fuzzSteps, index: i }, createElement(Everything))))
  render(index)
  return {
    render,
    html: () => host.innerHTML,
    unmount: () => {
      act(() => root.unmount())
      host.remove()
    },
  }
}

describe('quick reversals', () => {
  it('Right then Left before the clock ticks goes back to where it was (the move to b must not win)', () => {
    clock.reset()
    const view = mountAt(0)
    const start = view.html()
    view.render(1)
    view.render(0)
    act(() => clock.seek(5000))
    expect(view.html()).toBe(start)
    view.unmount()
    gsap.globalTimeline.clear()
  })

  it('200 random key sequences end exactly where a fresh mount at the last step does', () => {
    const rnd = lcg(20260101)
    for (let run = 0; run < 200; run++) {
      clock.reset()
      let step = Math.floor(rnd() * fuzzSteps.length)
      const view = mountAt(step)
      const moves: string[] = []
      const count = 2 + Math.floor(rnd() * 8)
      for (let i = 0; i < count; i++) {
        // mostly one step either way, sometimes a jump; a pause that is often zero (back to back), sometimes mid-move
        const next = rnd() < 0.75 ? Math.min(fuzzSteps.length - 1, Math.max(0, step + (rnd() < 0.5 ? 1 : -1))) : Math.floor(rnd() * fuzzSteps.length)
        const wait = rnd() < 0.4 ? 0 : Math.floor(rnd() * 900)
        moves.push(`${next}+${wait}`)
        step = next
        view.render(step)
        if (wait > 0) act(() => clock.advance(wait))
      }
      act(() => clock.advance(8000))
      const settled = view.html()
      view.unmount()
      gsap.globalTimeline.clear()
      clock.reset()
      const fresh = mountAt(step)
      const expected = fresh.html()
      fresh.unmount()
      expect(settled, `run ${run}: ${moves.join(' ')}`).toBe(expected)
    }
  })
})
