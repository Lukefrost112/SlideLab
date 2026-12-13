import { describe, expect, it } from 'vitest'
import { connectors, frameHeight, frameRect, insetTransform, magnification, zoomLayout } from '../../src/components/extra/zoom.ts'

describe('zoom', () => {
  const L = zoomLayout(1728, 640, 1.6)
  it('the picture and the inset fit the box and do not touch', () => {
    expect(L.picture.x).toBe(0)
    expect(L.picture.x + L.picture.w).toBeLessThan(L.inset.x)
    expect(L.inset.x + L.inset.w).toBeCloseTo(1728, 6)
    for (const r of [L.picture, L.inset]) { expect(r.y).toBeGreaterThanOrEqual(-1e-9); expect(r.y + r.h).toBeLessThanOrEqual(640 + 1e-9) }
    expect(L.picture.w / L.picture.h).toBeCloseTo(1.6, 9)
    expect(L.inset.w / L.inset.h).toBeCloseTo(L.insetAspect, 9)
  })
  it('the inset is always 6 : 5, whatever the size of the slide', () => {
    for (const [w, h] of [[1728, 640], [1728, 500], [1200, 700]]) { const l = zoomLayout(w!, h!, 1.6); expect(l.inset.w / l.inset.h).toBeCloseTo(1.2, 9); expect(l.insetAspect).toBe(1.2) }
  })
  it('a frame keeps the shape of the inset: its pixel size has the inset aspect', () => {
    const r = frameRect({ x: 0.2, y: 0.2, w: 0.25 }, L, 1.6)
    expect(r.w / r.h).toBeCloseTo(L.insetAspect, 9)
    expect(r.w).toBeCloseTo(0.25 * L.picture.w, 9)
  })
  it('magnification is how much larger the inset draws things than the picture does', () => {
    const f = { x: 0.2, y: 0.2, w: 0.25 }
    const natW = 800
    const t = insetTransform(f, L, natW)
    const pictureScale = L.picture.w / natW
    expect(magnification(f, L)).toBeCloseTo(t.s / pictureScale, 9)
    // a frame as wide as the inset's picture-equivalent shows things at the same size
    const same = { x: 0, y: 0, w: L.inset.w / L.picture.w }
    expect(magnification(same, L)).toBeCloseTo(1, 9)
    // half as wide a frame, twice the magnification
    expect(magnification({ x: 0, y: 0, w: 0.1 }, L) / magnification({ x: 0, y: 0, w: 0.2 }, L)).toBeCloseTo(2, 9)
  })
  it('the inset shows exactly what is inside the frame: the frame corner lands on the inset corner', () => {
    const f = { x: 0.3, y: 0.25, w: 0.2 }
    const natW = 800, natH = natW / 1.6
    const t = insetTransform(f, L, natW)
    expect(f.x * natW * t.s + t.tx).toBeCloseTo(0, 9)
    expect(f.y * natH * t.s + t.ty).toBeCloseTo(0, 9)
    expect((f.x + f.w) * natW * t.s + t.tx).toBeCloseTo(L.inset.w, 9)
    const h = frameHeight(f, 1.6, L.insetAspect)
    expect((f.y + h) * natH * t.s + t.ty).toBeCloseTo(L.inset.h, 6)
  })
  it('refuses a frame that would reach outside the picture, and says how far it may go', () => {
    expect(() => frameHeight({ x: 0.9, y: 0, w: 0.25 }, 1.6, L.insetAspect)).toThrow(/at most 0.75/)
    expect(() => frameHeight({ x: 0, y: 0.95, w: 0.25 }, 1.6, L.insetAspect)).toThrow(/outside the picture/)
    expect(() => frameHeight({ x: 0, y: 0, w: 0 }, 1.6, L.insetAspect)).toThrow(/above 0/)
    expect(() => frameHeight({ x: 0.5, y: 0.1, w: 0.5 }, 1.6, L.insetAspect)).not.toThrow()
  })
  it('connectors join the right edge of the frame to the left edge of the inset', () => {
    const fr = frameRect({ x: 0.2, y: 0.2, w: 0.25 }, L, 1.6)
    const [a, b] = connectors(fr, L.inset)
    expect(a[0]).toBeCloseTo(fr.x + fr.w, 9); expect(a[2]).toBe(L.inset.x)
    expect(b[1]).toBeCloseTo(fr.y + fr.h, 9); expect(b[3]).toBeCloseTo(L.inset.y + L.inset.h, 9)
  })
})
