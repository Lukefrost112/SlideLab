import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'
import { clock } from '../../src/core/clock.ts'
import { defineDeck, defineSlide, normalizeSteps } from '../../src/core/define.ts'
import { StepProvider } from '../../src/core/steps.ts'
import { CountUp, Highlight, SplitText, Stagger } from '../../src/effects/index.ts'
import { format } from '../../src/effects/CountUp.tsx'
import { MAX_LAYERS, destination, navigateLayers, presence } from '../../src/effects/layers.ts'
import { boxTransform, lerpColor, lerpBox, parseColor, sameBox, stretches } from '../../src/effects/morphMath.ts'
import { SPECS, layerStyle, specOf } from '../../src/effects/transitions.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let key = 0
const keys = () => ++key
const t = (slideId: string, index: number, stepIndex = 0, epoch = index + 1) => ({ slideId, index, stepIndex, epoch })

describe('layers', () => {
  it('starts with one layer in place', () => {
    const r = navigateLayers([], null, t('a', 0), keys)
    expect(r.kind).toBe('initial')
    expect(r.layers).toHaveLength(1)
    expect(r.layers[0]!.pos).toBe(0)
  })

  it('another step of the same slide changes nothing but the step', () => {
    const a = navigateLayers([], null, t('a', 0), keys)
    const b = navigateLayers(a.layers, a.targetKey, t('a', 0, 1), keys)
    expect(b.kind).toBe('step')
    expect(b.layers).toHaveLength(1)
    expect(b.layers[0]!.stepIndex).toBe(1)
  })

  it('forward: the new slide enters from the later side and the old one heads to the earlier side', () => {
    const a = navigateLayers([], null, t('a', 0), keys)
    const b = navigateLayers(a.layers, a.targetKey, t('b', 1), keys)
    const target = b.layers.find((l) => l.key === b.targetKey)!
    expect(b.kind).toBe('transition')
    expect(target.pos).toBe(1)
    expect(destination(target, target)).toBe(0)
    expect(destination(b.layers.find((l) => l.slideId === 'a')!, target)).toBe(-1)
  })

  it('back: the earlier slide enters from the earlier side', () => {
    const a = navigateLayers([], null, t('b', 1), keys)
    const b = navigateLayers(a.layers, a.targetKey, t('a', 0), keys)
    expect(b.layers.find((l) => l.key === b.targetKey)!.pos).toBe(-1)
  })

  it('reversing half way brings the old slide back instead of mounting another copy', () => {
    const a = navigateLayers([], null, t('a', 0), keys)
    const b = navigateLayers(a.layers, a.targetKey, t('b', 1), keys)
    const moving = b.layers.map((l) => ({ ...l, pos: l.slideId === 'a' ? -0.4 : 0.6 })) // half way through
    const c = navigateLayers(moving, b.targetKey, t('a', 0, 0, 9), keys)
    expect(c.layers).toHaveLength(2)
    expect(c.targetKey).toBe(a.targetKey)
    const back = c.layers.find((l) => l.slideId === 'a')!
    expect(back.pos).toBe(-0.4) // continues from where it is
    expect(back.epoch).toBe(9)
    expect(destination(c.layers.find((l) => l.slideId === 'b')!, back)).toBe(1)
  })

  it('never keeps more than the allowed number of slides', () => {
    let r = navigateLayers([], null, t('s0', 0), keys)
    for (let i = 1; i < 10; i++) r = navigateLayers(r.layers.map((l) => ({ ...l, pos: l.key === r.targetKey ? 0 : l.pos * 0.5 })), r.targetKey, t(`s${i}`, i), keys)
    expect(r.layers.length).toBeLessThanOrEqual(MAX_LAYERS)
    expect(r.layers.some((l) => l.key === r.targetKey)).toBe(true)
  })

  it('a fresh mount of the same slide replaces everything', () => {
    const a = navigateLayers([], null, t('a', 0), keys)
    const b = navigateLayers(a.layers, a.targetKey, t('a', 0, 0, 77), keys)
    expect(b.kind).toBe('replace')
    expect(b.layers).toHaveLength(1)
  })

  it('presence runs from 0 (away) to 1 (shown)', () => {
    expect([presence(-1), presence(-0.25), presence(0), presence(1)]).toEqual([0, 0.75, 1, 0])
  })
})

describe('transition styles', () => {
  const kinds = ['fade', 'push', 'cover', 'wipe', 'iris', 'zoom-through', 'dissolve', 'morph', 'shader:halftone', 'shader:blinds'] as const
  it('a slide in place has no styling at all', () => {
    for (const k of kinds) expect(layerStyle(k, 0)).toEqual({})
  })
  it('every kind has a spec and unknown names say what is allowed', () => {
    for (const k of kinds) expect(specOf(k).duration).toBeGreaterThan(0)
    expect(() => specOf('spin' as never)).toThrow(/Allowed: .*push/)
    expect(Object.keys(SPECS)).toContain('none')
  })
  it('push moves by the whole slide, either way', () => {
    expect(layerStyle('push', 1).transform).toContain('100%')
    expect(layerStyle('push', -1).transform).toContain('-100%')
  })
  it('iris opens as the later slide arrives', () => {
    const r = (pos: number) => Number(/circle\(([\d.]+)px/.exec(layerStyle('iris', pos).clipPath!)![1])
    expect(r(1)).toBe(0)
    expect(r(0.5)).toBeGreaterThan(r(0.9))
    expect(r(0.01)).toBeGreaterThan(1000)
  })
  it('the earlier slide stays opaque under a fade, the later one fades in', () => {
    expect(layerStyle('fade', -0.5).opacity).toBe(1)
    expect(layerStyle('fade', 0.5).opacity).toBe(0.5)
  })
  it('reduced motion turns every kind into a fade', () => {
    expect(layerStyle('push', 0.5, true)).toEqual({ opacity: 0.5 })
  })
})

describe('morph maths', () => {
  it('moves and scales one box onto another', () => {
    expect(boxTransform({ x: 10, y: 20, w: 100, h: 50 }, { x: 110, y: 20, w: 200, h: 25 })).toBe('translate(100px, 0px) scale(2, 0.5)')
  })
  it('interpolates boxes and colours', () => {
    expect(lerpBox({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 20, w: 30, h: 50 }, 0.5)).toEqual({ x: 5, y: 10, w: 20, h: 30 })
    expect(parseColor('rgb(255, 0, 0)')).toEqual([255, 0, 0, 1])
    expect(parseColor('rgba(0, 0, 0, 0)')).toEqual([0, 0, 0, 0])
    expect(lerpColor([0, 0, 0, 1], [100, 200, 50, 1], 0.5)).toEqual([50, 100, 25, 1])
    // from nothing to a colour stays that colour, only its opacity changes
    expect(lerpColor([0, 0, 0, 0], [200, 100, 0, 1], 0.5)).toEqual([100, 50, 0, 0.5].map((v, i) => (i < 3 ? [200, 100, 0][i]! : v)))
  })
  it('knows when two boxes would stretch their contents', () => {
    expect(stretches({ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 200, h: 205 })).toBe(false)
    expect(stretches({ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 400, h: 100 })).toBe(true)
    expect(sameBox({ x: 0, y: 0, w: 1, h: 1 }, { x: 0.5, y: 0, w: 1, h: 1 })).toBe(true)
  })
})

describe('transition names', () => {
  it('are checked when the slide is defined', () => {
    expect(() => defineSlide({ title: 'x', transition: 'spin' as never, component: () => null as never })).toThrow(/Allowed: none, fade/)
    expect(() => defineDeck({ title: 'x', defaults: { transition: 'nope' as never } })).toThrow(/unknown transition/)
    expect(defineSlide({ title: 'x', transition: 'iris', component: () => null as never }).transition).toBe('iris')
  })
})

describe('effects settle into the plain picture', () => {
  const steps = normalizeSteps(['a', 'b'])
  function mount(ui: () => ReturnType<typeof createElement>, index = 1) {
    clock.reset()
    const el = document.createElement('div')
    document.body.append(el)
    const root = createRoot(el)
    act(() => root.render(createElement(StepProvider, { steps, index }, ui())))
    return { el, done: () => act(() => root.unmount()) }
  }
  const settle = () => act(() => clock.settle(2000))

  it('CountUp ends on its value, formatted', () => {
    const m = mount(() => createElement(CountUp, { to: 1280, separator: ',', suffix: ' fps' }))
    expect(m.el.textContent).toBe('0 fps')
    settle()
    expect(m.el.textContent).toBe('1,280 fps')
    m.done()
  })

  it('CountUp waits for its step and counts back down when the step is left', () => {
    const m = mount(() => createElement(CountUp, { to: 10, at: 'b' }), 0)
    settle()
    expect(m.el.textContent).toBe('0')
    m.done()
    const n = mount(() => createElement(CountUp, { to: 10, at: 'b' }), 1)
    settle()
    expect(n.el.textContent).toBe('10')
    n.done()
  })

  it('SplitText keeps the text whole, labelled, and without transforms once settled', () => {
    const m = mount(() => createElement(SplitText, { by: 'chars', effect: 'rise', children: 'Hello there' }))
    settle()
    const host = m.el.firstElementChild as HTMLElement
    expect(host.getAttribute('aria-label')).toBe('Hello there')
    expect(host.textContent).toBe('Hello there')
    for (const u of host.querySelectorAll<HTMLElement>('span[aria-hidden]')) {
      expect(u.style.transform).toBe('')
      expect(u.style.visibility).toBe('')
    }
    m.done()
  })

  it('SplitText scramble ends on the real letters', () => {
    const m = mount(() => createElement(SplitText, { by: 'chars', effect: 'scramble', children: 'Ready' }))
    settle()
    expect((m.el.firstElementChild as HTMLElement).textContent).toBe('Ready')
    m.done()
  })

  it('SplitText names the allowed values', () => {
    expect(() => mount(() => createElement(SplitText, { by: 'letters' as never, children: 'x' }))).toThrow(/chars, words, lines/)
  })

  it('Stagger leaves its children untouched when settled', () => {
    const m = mount(() => createElement(Stagger, { effect: 'rise', children: [createElement('p', { key: 1 }, 'one'), createElement('p', { key: 2 }, 'two')] }))
    settle()
    for (const c of (m.el.firstElementChild as HTMLElement).children) {
      expect((c as HTMLElement).style.cssText).toBe('')
    }
    m.done()
  })

  it('Highlight shows the marker fully when settled', () => {
    const m = mount(() => createElement(Highlight, null, 'words'))
    settle()
    expect((m.el.firstElementChild as HTMLElement).style.backgroundSize).toMatch(/^100% /)
    m.done()
  })
})

describe('format', () => {
  it('groups digits and keeps decimals', () => {
    expect(format(1234567.891, 2, ',')).toBe('1,234,567.89')
    expect(format(-5, 0, '')).toBe('-5')
    expect(format(0.5, 1, ',')).toBe('0.5')
  })
})
