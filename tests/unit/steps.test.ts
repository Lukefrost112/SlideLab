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
