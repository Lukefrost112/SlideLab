import { describe, expect, it } from 'vitest'
import { PointerTrail } from '../../src/effects/show/pointer.ts'
import { bakeFlight, dotOrder, dotProgress, fitModel, formulaPoints, inkPixels, NO_SPIN, pushAt, sampleInk, samplePicture, sampleObject3D, sampleTriangles, yawAt } from '../../src/effects/show/sample.ts'
import { random } from '../../src/core/random.ts'
import type { Cloud } from '../../src/effects/show/sample.ts'

// A unit cube as a triangle soup (12 triangles), side 2, centred.
function cube(): Float32Array {
  const v = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]
  const f = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 6, 2], [3, 7, 6], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]]
  return new Float32Array(f.flatMap((t) => t.flatMap((i) => v[i]!)))
}

describe('sampleTriangles', () => {
  it('is the same for the same seed and different for another', () => {
    const a = sampleTriangles({ pos: cube() }, 500, 3)
    const b = sampleTriangles({ pos: cube() }, 500, 3)
    const c = sampleTriangles({ pos: cube() }, 500, 4)
    expect([...a.points]).toEqual([...b.points])
    expect([...a.points]).not.toEqual([...c.points])
  })
  it('puts every point on the surface of the cube, with a unit normal', () => {
    const m = sampleTriangles({ pos: cube() }, 2000, 1)
    for (let i = 0; i < 2000; i++) {
      const [x, y, z] = [m.points[i * 3]!, m.points[i * 3 + 1]!, m.points[i * 3 + 2]!]
      expect(Math.max(Math.abs(x), Math.abs(y), Math.abs(z))).toBeCloseTo(1, 4)
      expect(Math.hypot(m.normals[i * 3]!, m.normals[i * 3 + 1]!, m.normals[i * 3 + 2]!)).toBeCloseTo(1, 4)
    }
  })
  it('spreads over the six faces in proportion to area, also for a short run (the first N are an even sample)', () => {
    for (const n of [600, 6000]) {
      const m = sampleTriangles({ pos: cube() }, n, 2)
      const faces = new Array(6).fill(0)
      for (let i = 0; i < n; i++) {
        const p = [m.points[i * 3]!, m.points[i * 3 + 1]!, m.points[i * 3 + 2]!]
        const k = p.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-4)
        faces[k * 2 + (p[k]! > 0 ? 1 : 0)]++
      }
      for (const c of faces) expect(Math.abs(c / n - 1 / 6)).toBeLessThan(0.03)
    }
  })
  it('carries each triangle colour', () => {
    const pos = cube()
    const colors = new Float32Array(12 * 3)
    for (let i = 0; i < 12; i++) colors.set(i < 6 ? [1, 0, 0] : [0, 0, 1], i * 3)
    const m = sampleTriangles({ pos, colors }, 300, 1)
    for (let i = 0; i < 300; i++) expect(m.colors[i * 3]! + m.colors[i * 3 + 2]!).toBeCloseTo(1, 5)
  })
  it('explains an empty input', () => {
    expect(() => sampleTriangles({ pos: new Float32Array(0) }, 10)).toThrow(/no triangles/)
  })
})

describe('sampleObject3D', () => {
  it('reads meshes with their transforms and material colours, and rejects anything else', () => {
    const geo = { attributes: { position: { count: 3, getX: (i: number) => [0, 1, 0][i]!, getY: (i: number) => [0, 0, 1][i]!, getZ: () => 0 } }, index: null }
    const mesh = { isMesh: true, visible: true, geometry: geo, material: { color: { r: 1, g: 0.5, b: 0 } }, matrixWorld: { elements: [2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 5, 0, 0, 1] }, traverse(fn: (o: unknown) => void) { fn(this) } }
    const root = { traverse(fn: (o: unknown) => void) { fn(root); fn(mesh) } }
    const m = sampleObject3D(root, 50, { seed: 1 })
    for (let i = 0; i < 50; i++) {
      expect(m.points[i * 3]!).toBeGreaterThanOrEqual(5 - 1e-5)
      expect(m.points[i * 3]!).toBeLessThanOrEqual(7 + 1e-5)
      expect(m.colors[i * 3 + 1]!).toBeCloseTo(0.5, 5)
    }
    expect(() => sampleObject3D({}, 5)).toThrow(/Object3D/)
  })
})

describe('fitModel', () => {
  it('centres, scales to the height and flips y', () => {
    const f = fitModel({ points: new Float32Array([0, 0, 0, 2, 4, 0, 1, 2, 3]) }, 100)
    expect(f.scale).toBeCloseTo(25)
    expect(f.points[1]).toBeCloseTo(50) // lowest point is at the bottom on screen
    expect(f.points[4]).toBeCloseTo(-50)
  })
  it('respects a maximum width and refuses a flat model', () => {
    const f = fitModel({ points: new Float32Array([0, 0, 0, 10, 1, 0]) }, 100, 20)
    expect(f.scale).toBeCloseTo(2)
    expect(() => fitModel({ points: new Float32Array([0, 1, 0, 1, 1, 0]) }, 10)).toThrow(/height/)
  })
})

describe('ink and pictures', () => {
  const rgba = (w: number, h: number, ink: (x: number, y: number) => boolean) => {
    const d = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (ink(x, y)) d.set([255, 128, 0, 255], (y * w + x) * 4)
    return d
  }
  it('samples only inside the ink', () => {
    const d = rgba(40, 20, (x) => x >= 10 && x < 20)
    const xy = sampleInk(inkPixels(d, 40, 20), 500, random(1))
    for (let i = 0; i < 500; i++) {
      expect(xy[i * 2]!).toBeGreaterThanOrEqual(10)
      expect(xy[i * 2]!).toBeLessThan(20)
    }
    expect(() => sampleInk(inkPixels(rgba(4, 4, () => false), 4, 4), 5, random(1))).toThrow(/nothing/)
  })
  it('gives bright pixels more dots and takes their colour', () => {
    const w = 20, h = 10
    const d = new Uint8ClampedArray(w * h * 4)
    for (let i = 0; i < w * h; i++) d.set(i % w < 10 ? [255, 255, 255, 255] : [20, 20, 20, 255], i * 4)
    const p = samplePicture(d, w, h, 4000, random(2))
    let left = 0
    for (let i = 0; i < 4000; i++) if (p.xy[i * 2]! < 10) left++
    expect(left / 4000).toBeGreaterThan(0.85)
    expect(() => samplePicture(new Uint8ClampedArray(w * h * 4), w, h, 5, random(1))).toThrow(/empty/)
  })
})

describe('the flight of a dot', () => {
  it('has not left at mix 0 and has arrived at mix 1, for every start order', () => {
    for (const o of [0, 0.3, 0.77, 1]) {
      expect(dotProgress(0, o)).toBe(0)
      expect(dotProgress(1, o)).toBe(1)
    }
  })
  it('only goes forward', () => {
    let last = 0
    for (let m = 0; m <= 1.0001; m += 0.02) {
      const e = dotProgress(m, 0.5)
      expect(e).toBeGreaterThanOrEqual(last - 1e-9)
      last = e
    }
  })
  it('starts at once: after 15% of the time the first dots have moved visibly (no dead moment)', () => {
    expect(dotProgress(0.15, 0)).toBeGreaterThan(0.2)
  })
  it('orders by where the dot is going, and reverses going back', () => {
    expect(dotOrder(100, 1920, 0.5, 1)).toBeLessThan(dotOrder(1800, 1920, 0.5, 1))
    expect(dotOrder(100, 1920, 0.5, -1)).toBeGreaterThan(dotOrder(1800, 1920, 0.5, -1))
  })
  const cloud = (xs: number[], spin = NO_SPIN): Cloud => {
    const n = xs.length
    const nrm = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) nrm[i * 3 + 2] = 1
    const pos = new Float32Array(n * 3)
    xs.forEach((x, i) => { pos[i * 3] = x; pos[i * 3 + 1] = x / 3 })
    return { pos, nrm, col: new Uint8Array(n * 4).fill(128), spin }
  }
  it('bakes the ends exactly: mix 0 is the first cloud, mix 1 the second', () => {
    const a = cloud([-300, -100, 50, 400])
    const b = cloud([200, -50, 300, -400])
    const rand = new Float32Array(16)
    for (let i = 0; i < 16; i++) rand[i] = random(5)()
    const o = { w: 1920, h: 1080, time: 1, dir: 1 as const, spread: 1 }
    const z = bakeFlight(a, b, 0, rand, o)
    const one = bakeFlight(a, b, 1, rand, o)
    for (let i = 0; i < a.pos.length; i++) {
      expect(z.pos[i]!).toBeCloseTo(a.pos[i]!, 3)
      expect(one.pos[i]!).toBeCloseTo(b.pos[i]!, 3)
    }
  })
  it('bakes a turning cloud at the angle of that moment', () => {
    const spin = { yaw: 0.3, sway: 0.2, swayRate: 0.6, turn: 0 }
    const a = cloud([100], spin)
    a.pos[2] = 50
    const rand = new Float32Array(4)
    const z = bakeFlight(a, cloud([100]), 0, rand, { w: 1920, h: 1080, time: 2, dir: 1, spread: 1 })
    const y = yawAt(spin, 2)
    expect(z.pos[0]).toBeCloseTo(100 * Math.cos(y) + 50 * Math.sin(y), 3)
  })
})

describe('formula shapes', () => {
  it('are seeded and the right size', () => {
    const a = formulaPoints('ring', 100, 1920, 1080, random(1))
    const b = formulaPoints('ring', 100, 1920, 1080, random(1))
    expect([...a]).toEqual([...b])
    expect(a.length).toBe(300)
  })
  it('keeps a sphere on its shell', () => {
    const p = formulaPoints('sphere', 200, 1920, 1080, random(1))
    const r = Math.hypot(p[0]!, p[1]!, p[2]!)
    for (let i = 0; i < 200; i++) expect(Math.hypot(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!)).toBeCloseTo(r, 3)
  })
})

describe('pointer push', () => {
  const at = (age: number) => new Float32Array([500, 500, age, 1])
  it('pushes away, fades with age, and is gone for dots out of reach', () => {
    const [x] = pushAt(550, 500, at(0.2), 1)
    expect(x).toBeGreaterThan(0)
    const later = pushAt(550, 500, at(1.5), 1)[0]
    expect(later).toBeLessThan(x * 0.1)
    expect(pushAt(900, 500, at(0.2), 1)).toEqual([0, 0, 0])
  })
  it('returns every dot to rest by itself: no push at all after the trail has aged', () => {
    for (const d of [10, 60, 120, 180]) expect(Math.abs(pushAt(500 + d, 500, at(8), 1)[0])).toBeLessThan(0.5)
  })
  it('does not listen on the manual clock (inspect, export and video)', () => {
    const t = new PointerTrail()
    const stop = t.attach(document.body)
    dispatchEvent(new PointerEvent('pointermove', { clientX: 10, clientY: 10 }))
    expect(t.active).toBe(false)
    stop()
  })
})

import { FALL, fallProgress, puddle, puddleSurface, releaseAt, releasedShare } from '../../src/effects/show/meltMath.ts'

describe('melt', () => {
  it('lets the top go first on average', () => {
    let top = 0, bottom = 0
    for (let x = 0; x < 600; x += 3) {
      top += releaseAt(x, 110, 100, 500)
      bottom += releaseAt(x, 490, 100, 500)
    }
    expect(top).toBeLessThan(bottom)
  })
  it('keeps release times between 0 and 1 and is the same each time', () => {
    for (let i = 0; i < 300; i++) {
      const r = releaseAt(i * 7.3, i * 2.9, 0, 800, 2)
      expect(r).toBeGreaterThanOrEqual(0)
      expect(r).toBeLessThanOrEqual(1)
      expect(r).toBe(releaseAt(i * 7.3, i * 2.9, 0, 800, 2))
    }
  })
  it('has nothing fallen at amount 0 and everything in the puddle at 1, whatever the release time', () => {
    for (const r of [0, 0.01, 0.5, 0.99, 1]) {
      expect(fallProgress(0, r)).toBe(0)
      expect(fallProgress(1, r)).toBe(1)
    }
  })
  it('only goes forward with m, so going back un-melts', () => {
    let last = 0
    for (let m = 0; m <= 1.0001; m += 0.05) {
      const f = fallProgress(m, 0.4)
      expect(f).toBeGreaterThanOrEqual(last)
      last = f
    }
  })
  it('counts released and landed shares: all landed exactly at amount 1', () => {
    const rs = Array.from({ length: 1000 }, (_, i) => i / 1000).sort((a, b) => a - b)
    expect(releasedShare(rs, 0)).toBe(0)
    expect(releasedShare(rs, 1 * (1 + FALL) - FALL)).toBeCloseTo(1, 2)
    expect(releasedShare(rs, 0.5)).toBeCloseTo(0.5, 2)
    expect(releasedShare(rs, 0.4)).toBeLessThan(releasedShare(rs, 0.6))
  })
  it('keeps the volume of the puddle in proportion to what has landed, and a puddle with no drops has no height', () => {
    expect(puddle(0, 90000, 900).height).toBe(0)
    const a = puddle(0.25, 90000, 900), b = puddle(1, 90000, 900)
    // area under the dome = height * 2 * halfWidth * 0.7
    const area = (p: { height: number; halfWidth: number }) => p.height * 2 * p.halfWidth * 0.7
    expect(area(b) / area(a)).toBeCloseTo(4, 3)
    expect(b.halfWidth).toBeGreaterThan(a.halfWidth)
  })
  it('has its surface highest in the middle and zero at the edge', () => {
    const p = puddle(1, 90000, 900)
    expect(puddleSurface(p, 960, 960)).toBeCloseTo(p.height, 5)
    expect(puddleSurface(p, 960, 960 + p.halfWidth)).toBeCloseTo(0, 5)
    expect(puddleSurface(p, 960, 5000)).toBe(0)
  })
})

import { SPECS, inkMask, layerStyle, pixelMask, specOf } from '../../src/effects/transitions.ts'
import { TRANSITION_NAMES } from '../../src/core/define.ts'
import type { TransitionName } from '../../src/core/types.ts'

describe('vertical and depth transitions', () => {
  const names = ['rise', 'drop', 'lift', 'dive', 'tower', 'fold', 'pixels', 'ink', 'push:up', 'push:down', 'cover:up', 'cover:down', 'wipe:up', 'wipe:down'] as TransitionName[]
  it('are registered everywhere a transition name is checked', () => {
    for (const n of names) {
      expect(TRANSITION_NAMES as readonly string[]).toContain(n)
      expect(SPECS[n]).toBeDefined()
      expect(specOf(n).duration).toBeGreaterThan(0)
    }
  })
  it('leave a settled layer untouched (pos 0), so the still is the plain slide', () => {
    for (const n of names) expect(layerStyle(n, 0)).toEqual({})
  })
  it('move on the vertical axis: up and down are opposites, rise comes from below and drop from above', () => {
    expect(layerStyle('push:up', 1).transform).toContain('0, 100%')
    expect(layerStyle('push:down', 1).transform).toContain('0, -100%')
    expect(layerStyle('rise', 1).transform).toContain('0, 100%')
    expect(layerStyle('drop', 1).transform).toContain('0, -100%')
  })
  it('push the old slide back in depth (rise, drop) and put a lifted sheet above the one beneath it', () => {
    expect(layerStyle('rise', -1).transform).toMatch(/-520px/)
    expect(layerStyle('drop', -1).transform).toMatch(/-300px/)
    expect(layerStyle('lift', -0.5).z).toBeGreaterThan(1000)
    expect(layerStyle('lift', 0.5).z).toBeUndefined()
  })
  it('fold turns the old slide above the new one on a hinge and hides its back', () => {
    const old = layerStyle('fold', -0.5)
    expect(old.z).toBeGreaterThan(1000)
    expect(old.transform).toMatch(/rotateY\(-49/)
    expect(layerStyle('fold', -0.95).opacity).toBe(0)
    expect(layerStyle('fold', 0.5).z).toBeUndefined()
  })
  it('are a plain fade under reduced motion', () => {
    for (const n of names) expect(layerStyle(n, 0.5, true)).toEqual({ opacity: 0.5 })
  })
  it('end fully hidden or fully shown at pos 1 (nothing left half way)', () => {
    expect(layerStyle('dive', -1).opacity).toBe(0)
    expect(layerStyle('lift', -1).opacity).toBe(0)
    expect(layerStyle('dive', 1).opacity).toBe(0)
  })
})

import { pulseFront, pulseLevel } from '../../src/effects/show/sample.ts'

describe('pulse along a model', () => {
  it('enters before the model, crosses it and leaves after it, then starts again', () => {
    expect(pulseFront(0.5, 0)).toBeCloseTo(-0.35)
    expect(pulseFront(0.5, 1)).toBeCloseTo(0.5)
    expect(pulseFront(0.5, 1.999)).toBeGreaterThan(1.3)
    expect(pulseFront(0.5, 2)).toBeCloseTo(-0.35)
  })
  it('lights dots at the front, with a long tail behind it and a short edge ahead of it', () => {
    expect(pulseLevel(0.5, 0.5, 0.1)).toBe(1)
    expect(pulseLevel(0.3, 0.5, 0.1)).toBeGreaterThan(pulseLevel(0.7, 0.5, 0.1))
    expect(pulseLevel(0.9, 0.5, 0.1)).toBeLessThan(0.01)
  })
})

import { loopIndex } from '../../src/effects/show/StepLoop.tsx'

describe('loop timing', () => {
  it('moves through the steps in order, each for its own time, and starts again', () => {
    const holds = [2, 3, 1]
    expect(loopIndex(holds, 0).index).toBe(0)
    expect(loopIndex(holds, 1.9).index).toBe(0)
    expect(loopIndex(holds, 2).index).toBe(1)
    expect(loopIndex(holds, 5.5).index).toBe(2)
    expect(loopIndex(holds, 6).index).toBe(0)
    expect(loopIndex(holds, 6 * 100 + 2.5).index).toBe(1)
  })
  it('says how long is left in the step, and copes with a start before zero', () => {
    expect(loopIndex([2, 3], 1.5).left).toBeCloseTo(0.5)
    expect(loopIndex([2, 3], -1).index).toBe(1)
  })
})

import { ringPose, stackPose } from '../../src/effects/show/Stack3D.tsx'

describe('Stack3D poses', () => {
  it('the front card sits at the origin, the ones behind go back in depth and fade', () => {
    const f = stackPose(0, 260)
    expect(f.z + 0).toBe(0)
    expect(f.opacity).toBe(1)
    expect(stackPose(2, 260).z).toBe(-520)
    expect(stackPose(3, 260).opacity).toBeLessThan(stackPose(1, 260).opacity)
  })
  it('a card that has passed swings out towards the viewer and is gone one place later', () => {
    expect(stackPose(-0.5, 260).z).toBeGreaterThan(0)
    expect(stackPose(-1, 260).opacity).toBe(0)
  })
  it('on a ring the front card is at the origin and the card half way round is opposite', () => {
    const a = ringPose(0, 6, 900)
    expect(a.x).toBeCloseTo(0)
    expect(a.z).toBeCloseTo(0)
    const b = ringPose(3, 6, 900)
    expect(b.z).toBeCloseTo(-1800)
  })
})

import { fitSize, pieceProgress, reelOffsets, scatterPose, tickerOffset, waveOffset } from '../../src/effects/show/kinetic.ts'

describe('kinetic type maths', () => {
  it('a wave is a function of the clock and has the asked height, and none when the amount is 0', () => {
    expect(waveOffset(3, 1.7, 0.2, 1, 0)).toBeCloseTo(0)
    let hi = 0
    for (let t = 0; t < 6; t += 0.05) hi = Math.max(hi, Math.abs(waveOffset(0, t, 0.2, 1, 1)))
    expect(hi).toBeCloseTo(0.2, 2)
    expect(waveOffset(2, 1.1, 0.2, 0.7, 1)).toBe(waveOffset(2, 1.1, 0.2, 0.7, 1))
  })
  it('an odometer shows whole digits when the number is whole, and only turns the next reel near a roll-over', () => {
    expect(reelOffsets(1234, 4)).toEqual([4, 3, 2, 1])
    const mid = reelOffsets(1234.5, 4)
    expect(mid[0]).toBeCloseTo(4.5)
    expect(mid[1]).toBe(3) // the tens reel waits
    const near = reelOffsets(1239.9, 4)
    expect(near[1]).toBeGreaterThan(3)
    expect(near[1]).toBeLessThan(4)
    expect(reelOffsets(1240, 4)[1]).toBe(4)
  })
  it('a ticker repeats every lap', () => {
    expect(tickerOffset(0, 0.1, 500)).toBe(0)
    expect(tickerOffset(5, 0.1, 500)).toBeCloseTo(250)
    expect(tickerOffset(10, 0.1, 500)).toBeCloseTo(0)
  })
  it('stacked lines are sized to one width', () => {
    expect(fitSize(100, 400, 1200)).toBe(300)
  })
  it('an assembly scatters the same way every time and pieces arrive in order', () => {
    expect(scatterPose(2, 1, 900)).toEqual(scatterPose(2, 1, 900))
    expect(scatterPose(2, 1, 900)).not.toEqual(scatterPose(3, 1, 900))
    expect(pieceProgress(0, 0, 5)).toBe(0)
    expect(pieceProgress(1, 4, 5)).toBe(1)
    expect(pieceProgress(0.5, 0, 5)).toBeGreaterThan(pieceProgress(0.5, 4, 5))
  })
})

import { windowFocus } from '../../src/effects/show/windowMath.ts'

describe('window focus', () => {
  it('finds the middle of the thickest stroke and its half width', () => {
    const w = 40, h = 20
    const ink = new Uint8Array(w * h)
    // a thin bar (3 high) and a thick block (9 high, 9 wide)
    for (let x = 0; x < 20; x++) for (let y = 8; y < 11; y++) ink[y * w + x] = 1
    for (let x = 25; x < 34; x++) for (let y = 5; y < 14; y++) ink[y * w + x] = 1
    const f = windowFocus(ink, w, h)
    expect(f.x).toBeGreaterThanOrEqual(27)
    expect(f.x).toBeLessThanOrEqual(31)
    expect(f.y).toBeGreaterThanOrEqual(8)
    expect(f.y).toBeLessThanOrEqual(10)
    expect(f.r).toBeGreaterThan(3.5)
  })
})

import { blocked, flowFn, indexAt, lifeEnvelope, trace } from '../../src/effects/show/flow.ts'

describe('flow fields', () => {
  it('flow past a cylinder goes round it and is calm inside it', () => {
    const f = flowFn('cylinder')
    expect(f(0, 0)).toEqual([0, 0])
    const [u] = f(-1.5, 0.6)
    expect(u).toBeGreaterThan(0.5)
    // above the cylinder the flow is faster than far away, at the front stagnation point it nearly stops
    expect(Math.hypot(...f(0, 0.4))).toBeGreaterThan(Math.hypot(...f(-1.5, 0.9)))
    expect(Math.hypot(...f(-0.32, 0))).toBeLessThan(0.45)
  })
  it('a narrowing channel speeds the flow up', () => {
    const f = flowFn('channel')
    expect(f(0, 0)[0]).toBeGreaterThan(f(-1.5, 0)[0])
    expect(blocked('channel', 0, 0.9)).toBe(true)
    expect(blocked('channel', 0, 0)).toBe(false)
  })
  it('the plume rises on its axis and is drawn in from the sides', () => {
    const f = flowFn('plume')
    expect(f(0, 0)[1]).toBeGreaterThan(0.1)
    expect(f(1.5, 0)[0]).toBeLessThan(0)
  })
  it('streamlines stay on their stream function and times grow', () => {
    const f = flowFn('cylinder')
    const l = trace('cylinder', f, -1.2, 0.5, 1.78)!
    expect(l.n).toBeGreaterThan(20)
    for (let i = 1; i < l.n; i++) expect(l.time[i]!).toBeGreaterThan(l.time[i - 1]!)
    // never inside the cylinder
    for (let i = 0; i < l.n; i++) expect(Math.hypot(l.pts[i * 3]!, l.pts[i * 3 + 1]!)).toBeGreaterThan(0.29)
    expect(indexAt(l, 0)).toBe(0)
    expect(indexAt(l, l.total + 1)).toBe(l.n - 1)
    expect(lifeEnvelope(0)).toBeLessThan(0.01)
    expect(lifeEnvelope(0.5)).toBeCloseTo(1)
  })
})

import { lensPull } from '../../src/effects/show/lensMath.ts'
import { vhsBand } from '../../src/effects/show/retroMath.ts'

describe('lens and tape', () => {
  it('a lens pulls nothing at the centre and at the rim, and most in between', () => {
    expect(lensPull(0)).toBe(0)
    expect(lensPull(1.2)).toBe(0)
    expect(lensPull(1)).toBe(0)
    expect(lensPull(0.7)).toBeGreaterThan(lensPull(0.1))
    expect(lensPull(0.99)).toBeLessThan(lensPull(0.7))
    for (let k = 0; k <= 100; k++) expect(lensPull(k / 100)).toBeLessThanOrEqual(0.3)
  })
  it('the tracking band stays on the picture and is a function of the clock', () => {
    for (let t = 0; t < 60; t += 0.7) {
      const y = vhsBand(t)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThan(1)
    }
    expect(vhsBand(3.3)).toBe(vhsBand(3.3))
  })
})

describe('pixels and ink masks', () => {
  const squares = (m: string) => (decodeURIComponent(m).match(/M\d+ \d+h1v1h-1z/g) ?? []).length
  it('the squares come in one by one, never go out again, and are the same every time', () => {
    expect(squares(pixelMask(0))).toBe(0)
    expect(squares(pixelMask(1))).toBe(32 * 18)
    let last = 0
    for (let k = 0; k <= 20; k++) {
      const n = squares(pixelMask(k / 20))
      expect(n).toBeGreaterThanOrEqual(last)
      last = n
    }
    expect(pixelMask(0.4)).toBe(pixelMask(0.4))
  })
  it('the ink is a small picture with its cut level moving with progress', () => {
    expect(inkMask(0.2)).not.toBe(inkMask(0.8))
    expect(decodeURIComponent(inkMask(0.5))).toContain('feTurbulence')
  })
})

