import { describe, expect, it } from 'vitest'
import { compare, contrastRatio, downscale, measureContrast } from '../../lab/pixels.ts'
import type { Image } from '../../lab/pixels.ts'
import { evaluate } from '../../lab/rules.ts'
import type { ProbeElement } from '../../src/core/types.ts'

const solid = (w: number, h: number, rgb: [number, number, number]): Image => {
  const data = new Uint8Array(w * h * 4)
  for (let i = 0; i < w * h; i++) data.set([...rgb, 255], i * 4)
  return { w, h, data }
}

function el(over: Partial<ProbeElement>): ProbeElement {
  return {
    ref: 'e1', kind: 'text', box: { x: 100, y: 100, w: 200, h: 40 }, src: 'x.tsx:1:1', via: [], parent: null,
    rects: [{ x: 100, y: 100, w: 200, h: 40 }], allow: [], alpha: 1, gradientText: false,
    font: { family: 'Inter', size: 40, weight: 400, lineHeight: 48 }, ...over,
  }
}

const run = (elements: ProbeElement[]) =>
  evaluate({ probe: { elements, scenes: [], failedAssets: [] }, console: [], failedRequests: [], blockedOutside: [] })

describe('rules', () => {
  it('passes a plain element', () => {
    expect(run([el({})])).toEqual([])
  })
  it('flags off-stage, small fonts and low contrast', () => {
    const rules = run([el({ box: { x: 1800, y: 100, w: 300, h: 40 }, font: { family: 'Inter', size: 12, weight: 400, lineHeight: 16 }, contrast: 1.5 })]).map((i) => i.rule)
    expect(rules).toEqual(expect.arrayContaining(['off-stage', 'font-too-small', 'contrast']))
  })
  it('warns about the safe area but lets a deliberate bleed through', () => {
    expect(run([el({ kind: 'image', box: { x: 10, y: 100, w: 200, h: 40 } })]).map((i) => i.rule)).toEqual(['outside-safe-area'])
    expect(run([el({ kind: 'image', box: { x: 0, y: 0, w: 960, h: 1080 } })])).toEqual([])
  })
  it('ignores overlap between a parent and its child, flags unrelated ones', () => {
    const parent = el({ ref: 'e1' })
    const child = el({ ref: 'e2', parent: 'e1' })
    const other = el({ ref: 'e3', parent: null })
    expect(run([parent, child])).toEqual([])
    expect(run([parent, other]).map((i) => i.rule)).toEqual(['text-overlap'])
  })
  it('honours data-lab-allow and lists the opt-out as info', () => {
    const issues = run([el({ box: { x: 1800, y: 100, w: 300, h: 40 }, allow: ['off-stage'] })])
    expect(issues).toEqual([{ level: 'info', rule: 'off-stage', message: 'opted out with data-lab-allow on e1', refs: ['e1'] }])
  })
})

describe('pixels', () => {
  it('computes WCAG contrast', () => {
    expect(contrastRatio(1, 0)).toBeCloseTo(21)
    const black = solid(10, 10, [0, 0, 0])
    expect(measureContrast(black, [{ x: 0, y: 0, w: 10, h: 10 }], [255, 255, 255], 1)).toBeCloseTo(21)
    expect(measureContrast(black, [{ x: 0, y: 0, w: 10, h: 10 }], [255, 255, 255], 0)).toBeCloseTo(1)
  })
  it('finds a local defect that a page average would hide', () => {
    const a = solid(240, 240, [10, 10, 10])
    const b = solid(240, 240, [10, 10, 10])
    for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) b.data.set([250, 250, 250, 255], (y * 240 + x) * 4)
    expect(compare(a, b).worstTile).toBe(240)
    expect(compare(a, a).worstTile).toBe(0)
  })
  it('averages blocks when downscaling', () => {
    const img = solid(4, 4, [100, 100, 100])
    img.data.set([200, 200, 200, 255], 0)
    expect(downscale(img, 2).data[0]).toBe(125)
  })
})
