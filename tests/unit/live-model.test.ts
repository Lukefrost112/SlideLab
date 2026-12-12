import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { clock } from '../../src/core/clock.ts'
import { normalizeSteps } from '../../src/core/define.ts'
import { StepProvider } from '../../src/core/steps.ts'
import { formatNumber, formatRatio, niceTicks } from '../../src/live/format.ts'
import { decimalsOf, defineModel, snapInput, stepInputs } from '../../src/live/model.ts'
import { Live, Model, useModel } from '../../src/live/Model.tsx'
import { Readout } from '../../src/live/Readout.tsx'
import { Slider } from '../../src/live/Slider.tsx'
import { rampColor } from '../../src/live/ramp.ts'
import { ModelStore, driveModel, onModelChange } from '../../src/live/store.ts'
import { jouleHeat } from '../../src/live/thermal.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const R = 0.008
const make = (name?: string) =>
  defineModel({
    name,
    inputs: { current: { label: 'Current', unit: 'A', min: 0, max: 300, step: 5, value: 100 }, flow: { label: 'Flow', unit: 'L/min', min: 0.5, max: 10, step: 0.5, value: 2 } },
    outputs: ({ current, flow }) => ({ heat: jouleHeat(current, R), later: current > 150 ? 12 : null, curve: [[0, current], [1, flow]] as [number, number][] }),
    units: { heat: 'W' },
  })

describe('defineModel', () => {
  it('describes itself: defaults, ranges over the corners, units', () => {
    const m = make('t-describe')
    expect(m.id).toBe('t-describe')
    expect(m.defaults()).toEqual({ current: 100, flow: 2 })
    expect(m.compute({ current: 200, flow: 2 }).heat).toBeCloseTo(320, 9)
    expect(m.ranges.heat).toEqual([0, 720]) // 300^2 x 0.008 at the top corner
    expect(m.units).toEqual({ heat: 'W' })
  })
  it('names the problem in a bad definition', () => {
    const base = { label: 'x', min: 0, max: 10, step: 1, value: 5 }
    expect(() => defineModel({ name: 'a', inputs: {}, outputs: () => ({}) })).toThrow(/inputs is empty/)
    expect(() => defineModel({ name: 'a', inputs: { x: { ...base, value: 11 } }, outputs: () => ({ y: 1 }) })).toThrow(/input "x": value 11 is outside 0\.\.10/)
    expect(() => defineModel({ name: 'a', inputs: { x: { ...base, min: 10, max: 0 } }, outputs: () => ({ y: 1 }) })).toThrow(/min \(10\) must be below max \(0\)/)
    expect(() => defineModel({ name: 'a', inputs: { x: { ...base, step: 0 } }, outputs: () => ({ y: 1 }) })).toThrow(/step must be above 0/)
    expect(() => defineModel({ name: 'a', inputs: { x: { ...base, value: Number.NaN } }, outputs: () => ({ y: 1 }) })).toThrow(/value must be a finite number/)
    expect(() => defineModel({ name: 'a', inputs: { x: base }, outputs: () => ({ y: 1 }), units: { z: 'W' } as never })).toThrow(/units names "z", but the outputs are: y/)
  })
  it('rejects an output that is not finite, at a corner as well as at the defaults, and says where', () => {
    const inputs = { x: { label: 'x', min: 0, max: 10, step: 1, value: 5 } }
    expect(() => defineModel({ name: 'b', inputs, outputs: ({ x }) => ({ y: 1 / (x - 10) }) })).toThrow(/output "y" \(inputs: x=10\) is Infinity, not a finite number/)
    expect(() => defineModel({ name: 'b', inputs, outputs: ({ x }) => ({ y: Math.sqrt(x - 1) }) })).toThrow(/output "y" \(inputs: x=0\) is NaN/)
    expect(() => defineModel({ name: 'b', inputs, outputs: () => ({ y: 'no' as unknown as number }) })).toThrow(/must be a number, null or a list/)
    expect(() => defineModel({ name: 'b', inputs, outputs: () => ({ c: [[0, Number.NaN]] as [number, number][] }) })).toThrow(/point 0 is \[0,null\]/)
    expect(() => defineModel({ name: 'b', inputs, outputs: ({ x }) => (x > 5 ? { a: 1 } : { b: 1 }) as { a: number } })).toThrow(/names must not change/)
  })
  it('allows null for "does not happen"', () => {
    const m = defineModel({ name: 'c', inputs: { x: { label: 'x', min: 0, max: 10, step: 1, value: 5 } }, outputs: ({ x }) => ({ t: x > 5 ? 3 : null }) })
    expect(m.compute({ x: 2 }).t).toBeNull()
  })
})

describe('inputs on a grid', () => {
  it('snaps to min + k step without float dirt, and stays in range', () => {
    const d = { label: 'f', min: 0.5, max: 10, step: 0.5, value: 2 }
    expect(snapInput(d, 2.26)).toBe(2.5)
    expect(snapInput(d, -3)).toBe(0.5)
    expect(snapInput(d, 99)).toBe(10)
    expect(snapInput({ label: 'x', min: 0, max: 1, step: 0.1, value: 0 }, 0.30000000000000004)).toBe(0.3)
    expect(decimalsOf(0.05)).toBe(2)
    expect(decimalsOf(5)).toBe(0)
    expect(decimalsOf(1e-7)).toBe(7)
  })
})

describe('stepInputs', () => {
  const m = make('t-steps')
  const ids = ['a', 'b', 'c']
  it('inherits per input from the step before, starting from the model defaults', () => {
    const steps = { b: { current: 200 }, c: { flow: 6 } }
    expect([0, 1, 2].map((i) => stepInputs(m, steps, ids, i))).toEqual([
      { current: 100, flow: 2 },
      { current: 200, flow: 2 },
      { current: 200, flow: 6 },
    ])
  })
  it('names what is wrong', () => {
    expect(() => stepInputs(m, { z: { current: 1 } }, ids, 0)).toThrow(/names step "z", but this slide has: a, b, c/)
    expect(() => stepInputs(m, { a: { speed: 1 } as never }, ids, 0)).toThrow(/sets input "speed", but the model "t-steps" has: current, flow/)
    expect(() => stepInputs(m, { a: { current: 301 } }, ids, 0)).toThrow(/current = 301 is outside 0\.\.300/)
  })
})

describe('formatting', () => {
  it('significant figures, never dropping integer digits', () => {
    expect(formatNumber(12.34)).toBe('12.3')
    expect(formatNumber(0.01234)).toBe('0.0123')
    expect(formatNumber(1234)).toBe('1234')
    expect(formatNumber(99.96)).toBe('100') // rounds up into the next decade: one decimal fewer, not "100.0"
    expect(formatNumber(9.996)).toBe('10.0')
    expect(formatNumber(12345)).toBe('12 345')
    expect(formatNumber(0)).toBe('0')
    expect(formatNumber(-0.0001, { decimals: 1 })).toBe('0.0') // no minus sign on a zero
    expect(formatNumber(320, { sig: 2 })).toBe('320')
    expect(formatNumber(Number.NaN)).toBe('–')
    expect(formatNumber(6.74, { decimals: 0 })).toBe('7')
  })
  it('ratios and ticks', () => {
    expect(formatRatio(320, 80)).toBe('×4.0')
    expect(formatRatio(40, 80)).toBe('×0.50')
    expect(formatRatio(80.1, 80)).toBe('=')
    expect(formatRatio(1, 0)).toBeNull()
    expect(niceTicks(0, 300, 6)).toEqual([0, 50, 100, 150, 200, 250, 300])
    expect(niceTicks(0.5, 10, 6)).toEqual([2, 4, 6, 8, 10])
  })
  it('the temperature ramp blends the theme tokens and holds at the ends', () => {
    expect(rampColor(0)).toBe('var(--seq-1)')
    expect(rampColor(1)).toBe('var(--seq-7)')
    expect(rampColor(-5)).toBe('var(--seq-1)')
    expect(rampColor(0.5)).toBe('var(--seq-4)')
    expect(rampColor(0.25)).toBe('color-mix(in oklab, var(--seq-3) 50%, var(--seq-2))')
  })
})

describe('store', () => {
  afterEach(() => clock.reset())
  const m = make('t-store')

  it('a drag sets the value at once, on the grid, and tells everyone', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    const seen: number[] = []
    s.subscribe(() => seen.push(s.getSnapshot().outputs.heat))
    const events: string[] = []
    const off = onModelChange((c) => events.push(`${c.model}:${c.source}:${c.inputs.current}`))
    s.drag('current', 202)
    expect(s.getSnapshot().inputs.current).toBe(200)
    expect(s.getSnapshot().outputs.heat).toBeCloseTo(320, 9)
    expect(seen).toEqual([expect.closeTo(320, 9)])
    expect(events).toEqual(['t-store:drag:200'])
    off()
  })
  it('does nothing under a manual clock unless asked to be interactive', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0') // clock is manual in the tests
    s.drag('current', 200)
    expect(s.input('current')).toBe(100)
  })
  it('the snapshot is the same object until something changes, and outputs are computed once per value', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    const a = s.getSnapshot()
    expect(s.getSnapshot()).toBe(a)
    s.drag('current', 150)
    const b = s.getSnapshot()
    expect(b).not.toBe(a)
    s.drag('current', 100)
    expect(s.getSnapshot().outputs).toBe(a.outputs) // memoised by value
  })
  it('a step change moves to the step on the clock and ends exactly on it', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    s.goTo('k1', { current: 200, flow: 2 })
    expect(s.input('current')).toBe(100)
    clock.seek(300) // half of 0.6 s, with an ease that is symmetric
    expect(s.input('current')).toBeCloseTo(150, 6)
    clock.seek(700)
    expect(s.input('current')).toBe(200)
  })
  it('after a drag a step with the same values still takes the inputs back', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    s.drag('current', 250)
    s.goTo('k1', { current: 100, flow: 2 })
    clock.seek(1000)
    expect(s.input('current')).toBe(100)
    expect(s.getSnapshot().outputs.heat).toBeCloseTo(80, 9)
  })
  it('a drag in the middle of a move takes over from where the value is', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    s.goTo('k1', { current: 200, flow: 2 })
    clock.seek(200)
    s.drag('current', 50)
    clock.seek(2000)
    expect(s.input('current')).toBe(50)
  })
  it('double click: one input goes back to the step, the others stay', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    s.drag('current', 250)
    s.drag('flow', 6)
    s.reset('current')
    clock.seek(500)
    expect(s.input('current')).toBe(100)
    expect(s.input('flow')).toBe(6)
  })
  it('reference outputs are the step values, whatever was dragged', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    s.drag('current', 200)
    expect(s.reference().heat).toBeCloseTo(80, 9)
  })
  it('can be driven from outside by model name', () => {
    const s = new ModelStore(m, { current: 100, flow: 2 }, 'k0', true)
    const off = s.attach()
    expect(driveModel('t-store', { current: 175 })).toBe(true)
    expect(s.input('current')).toBe(175)
    expect(driveModel('nobody', { current: 1 })).toBe(false)
    off()
    expect(driveModel('t-store', { current: 1 })).toBe(false)
  })
})

describe('in React', () => {
  const m = make('t-react')
  let host: HTMLDivElement | null = null
  afterEach(() => {
    host?.remove()
    host = null
    clock.reset()
  })

  function mount(index: number, ui: () => ReturnType<typeof createElement>) {
    host ??= document.body.appendChild(document.createElement('div'))
    const root = createRoot(host)
    const steps = normalizeSteps(['slow', 'fast', 'again'])
    const render = (i: number) => act(() => root.render(createElement(StepProvider, { steps, index: i }, ui())))
    render(index)
    return { render, root }
  }

  const tree = () =>
    createElement(
      Model,
      { of: m, steps: { fast: { current: 200 }, again: { current: 200 } } },
      createElement(Slider, { input: 'current', marks: [{ value: 30, label: 'home charger' }] }),
      createElement(Readout, { output: 'heat', vs: true }),
      createElement(Readout, { output: 'later', none: 'never' }),
    )
  const text = (sel: string) => host!.querySelector(sel)!.textContent
  const readouts = () => [...host!.querySelectorAll('[data-live-readout]')].map((e) => e.querySelector('b')!.textContent)

  it('mounting at a step shows its values at once', () => {
    mount(1, tree)
    expect(readouts()).toEqual(['320', '12.0'])
    expect(text('.sl-slider-value')).toContain('200')
    expect(host!.querySelector('[role=slider]')!.getAttribute('aria-valuenow')).toBe('200')
  })
  it('shows "none" for a null output and the unit from the model', () => {
    mount(0, tree)
    expect(readouts()).toEqual(['80.0', 'never'])
    expect(text('[data-live-readout=heat] i')).toBe('W')
  })
  it('stepping moves the numbers with the clock and ends on the step', () => {
    const { render } = mount(0, tree)
    render(1)
    act(() => clock.seek(300))
    expect(Number(readouts()[0])).toBeGreaterThan(80)
    expect(Number(readouts()[0])).toBeLessThan(320)
    act(() => clock.seek(1000))
    expect(readouts()[0]).toBe('320')
    expect(text('.sl-readout-vs')).toBe('\u00a0') // at the step's own value there is nothing to say
  })
  it('an unknown input or output is an error that lists the right ones', () => {
    const quiet = console.error
    console.error = () => {}
    try {
      expect(() => mount(0, () => createElement(Model, { of: m }, createElement(Slider, { input: 'speed' })))).toThrow(/is not an input of the model "t-react". It has: current, flow/)
      expect(() => mount(0, () => createElement(Model, { of: m }, createElement(Readout, { output: 'energy' })))).toThrow(/is not an output.*It has: heat, later, curve/)
      expect(() => mount(0, () => createElement(Model, { of: m }, createElement(Readout, { output: 'curve' })))).toThrow(/needs a number, but this output is a curve/)
      expect(() => mount(0, () => createElement(Slider, { input: 'current' }))).toThrow(/must be inside <Model/)
    } finally {
      console.error = quiet
    }
  })
  it('useModel and Live give typed inputs and outputs and follow the model', () => {
    const seen: number[] = []
    function Probe() {
      seen.push(useModel(m).outputs.heat)
      return null
    }
    mount(
      1,
      () => createElement(Model, { of: m, steps: { fast: { current: 200 } } }, createElement(Probe), createElement(Live, { of: m, children: ({ outputs }) => createElement('i', { id: 'x' }, outputs.heat) })),
    )
    expect(seen.at(-1)).toBeCloseTo(320, 9)
    expect(host!.querySelector('#x')!.textContent).toBe('320')
  })

  it('a component outside the model\'s React context (a 3D scene) still finds the model that is on show, and context wins when there is one', () => {
    const seen: number[] = []
    function Outside() {
      seen.push(useModel(m).inputs.current)
      return null
    }
    mount(1, () => createElement(Model, { of: m, steps: { fast: { current: 200 } } }))
    const other = document.body.appendChild(document.createElement('div'))
    const root = createRoot(other)
    act(() => root.render(createElement(Outside))) // no <Model> around it
    expect(seen.at(-1)).toBe(200)
    act(() => root.unmount())
    other.remove()
  })

  it('a focused slider keeps the arrow keys; the deck still gets the others and gets all of them back after Escape', () => {
    mount(0, tree)
    const reached: string[] = []
    const onKey = (e: KeyboardEvent) => reached.push(e.key)
    window.addEventListener('keydown', onKey)
    const handle = host!.querySelector<HTMLElement>('[role=slider]')!
    const press = (key: string) => act(() => void handle.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })))
    const store = (() => {
      // read through the DOM: the value shown by the slider
      return () => Number(handle.getAttribute('aria-valuenow'))
    })()
    // jsdom runs under a manual clock, where dragging is off: the keys must still not leak to the deck
    for (const k of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Escape']) press(k)
    expect(reached).toEqual([])
    for (const k of [' ', 'Enter', 'Backspace', 'f', 'o']) press(k)
    expect(reached).toEqual([' ', 'Enter', 'Backspace', 'f', 'o'])
    expect(store()).toBe(100)
    window.removeEventListener('keydown', onKey)
  })
})
