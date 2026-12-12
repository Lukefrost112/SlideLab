import { describe, expect, it } from 'vitest'
import { blendFrames, defineRig, resolveState, unionBounds } from '../../src/three/rig/index.ts'
import { project, stackBox } from '../../src/three/rig/tween.ts'
import type { Bounds, Frame, PartInfo } from '../../src/three/rig/index.ts'

// The rule for any rig: along the explode axis, neighbouring layers never change order and their gap never gets smaller than the smaller of
// its start and end value, at any progress, in both directions, and after a move was interrupted half way.

let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296 }

function randomModel(): PartInfo[] {
  const n = 3 + Math.floor(rnd() * 6)
  const out: PartInfo[] = []
  let y = 0
  for (let i = 0; i < n; i++) {
    const h = 0.02 + rnd() * 0.2
    const overlap = rnd() < 0.3 ? -rnd() * h * 0.8 : rnd() < 0.5 ? 0 : rnd() * 0.03 // some parts sit partly inside the one below
    const lo = y + (i === 0 ? 0 : overlap)
    out.push({ name: `p${i}`, bounds: { min: [-1, lo, -0.5], max: [1, lo + h, 0.5] } as Bounds, parent: null })
    y = lo + h
  }
  return out
}

function gaps(frame: Frame): number[] {
  const s = frame.stack!
  const at = (k: number) => frame.parts[s.layers[k]!.members[0]!]!.offset[s.axis]!
  return s.layers.slice(0, -1).map((_, k) => s.layers[k + 1]!.lo + at(k + 1) - (s.layers[k]!.hi + at(k)))
}

describe('explode keeps neighbours apart', () => {
  it('over the whole move, both ways, and after an interruption', () => {
    for (let trial = 0; trial < 40; trial++) {
      const parts = randomModel()
      const rig = defineRig({
        parts: {},
        cameras: { hero: { position: [3, 2, 3], target: [0, 0.1, 0] } },
        states: {
          assembled: { camera: 'hero' },
          a: { explode: { axis: 'y', gap: 0.02 + rnd() * 0.2, stagger: rnd() * 0.8 } },
          b: { explode: { axis: 'y', gap: 0.02 + rnd() * 0.2, stagger: rnd() * 0.8 } },
        },
      })
      const f = (s: string) => resolveState({ rig, states: [s], parts, aspect: 16 / 9 })
      const bounds = unionBounds(parts.map((p) => p.bounds))
      const [rest, a, b] = [f('assembled'), f('a'), f('b')]
      const check = (from: Frame, to: Frame, label: string) => {
        const stack = (to.stack ?? from.stack)!
        const g0 = gaps({ ...from, stack }), g1 = gaps({ ...to, stack })
        for (let i = 0; i <= 100; i++) {
          const m = blendFrames(from, to, i / 100, { bounds })
          const g = gaps({ ...m, stack })
          g.forEach((v, k) => expect(v, `${label} trial ${trial} p ${i / 100} layer ${k}`).toBeGreaterThanOrEqual(Math.min(g0[k]!, g1[k]!) - 1e-9))
        }
      }
      check(rest, a, 'explode')
      check(a, rest, 'collapse')
      check(a, b, 'between')
      const half = blendFrames(rest, a, 0.37, { bounds })
      check(half, rest, 'back from 37 percent')
      check(half, b, 'redirected')
      const late = blendFrames(a, rest, 0.62, { bounds })
      check(late, a, 'back out again')
    }
  })

  it('the part that travels farthest leaves first and comes home last', () => {
    const parts: PartInfo[] = [
      { name: 'tray', bounds: { min: [-1, 0, -1], max: [1, 0.1, 1] }, parent: null },
      { name: 'cells', bounds: { min: [-1, 0.1, -1], max: [1, 0.3, 1] }, parent: null },
      { name: 'lid', bounds: { min: [-1, 0.3, -1], max: [1, 0.35, 1] }, parent: null },
    ]
    const rig = defineRig({ parts: {}, cameras: { hero: { position: [3, 2, 3], target: [0, 0.1, 0] } }, states: { assembled: { camera: 'hero' }, open: { explode: { gap: 0.1, stagger: 0.5 } } } })
    const f = (s: string) => resolveState({ rig, states: [s], parts, aspect: 16 / 9 })
    const bounds = unionBounds(parts.map((p) => p.bounds))
    const early = blendFrames(f('assembled'), f('open'), 0.3, { bounds })
    expect(early.parts.lid!.offset[1]).toBeGreaterThan(early.parts.cells!.offset[1])
    const back = blendFrames(f('open'), f('assembled'), 0.3, { bounds })
    expect(back.parts.lid!.offset[1]).toBeGreaterThan(back.parts.cells!.offset[1])
  })
})

describe('the camera keeps the whole model out of the insets while the move runs', () => {
  it('between two states that show the whole model, in both directions', () => {
    const parts: PartInfo[] = [0, 1, 2, 3].map((i) => ({ name: `p${i}`, bounds: { min: [-1, i * 0.1, -0.6], max: [1, i * 0.1 + 0.08, 0.6] } as Bounds, parent: null }))
    const bounds = unionBounds(parts.map((p) => p.bounds))
    const rig = defineRig({
      parts: {},
      cameras: { hero: { position: [3, 2, 3], target: [0, 0.2, 0] } },
      states: {
        closed: { frame: { top: 0.2, bottom: 0.03 }, camera: { fit: 'all', margin: 1.04 } },
        open: { frame: { left: 0.06, right: 0.24, top: 0.3, bottom: 0.04 }, camera: { fit: 'all', margin: 1.0 }, explode: { axis: 'y', gap: 0.3, stagger: 0.5 } },
      },
    })
    const aspect = 16 / 9
    const f = (s: string) => resolveState({ rig, states: [s], parts, aspect })
    const [closed, open] = [f('closed'), f('open')]
    const region = (fr: Frame) => ({ x0: -1 + 2 * (fr.frame?.left ?? 0), x1: 1 - 2 * (fr.frame?.right ?? 0), y0: -1 + 2 * (fr.frame?.bottom ?? 0), y1: 1 - 2 * (fr.frame?.top ?? 0) })
    for (const [from, to] of [[closed, open], [open, closed]] as const) {
      const a = region(from), b = region(to)
      const free = { x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) }
      for (let i = 0; i <= 100; i++) {
        const p = i / 100
        const m = blendFrames(from, to, p, { bounds, aspect })
        if (p < 0.35 || p > 0.7) continue
        const r = project(m.camera, stackBox(bounds, (to.stack ?? from.stack)!, m.parts), aspect)
        const slack = 0.02
        expect(r.x0, `p ${p} left`).toBeGreaterThanOrEqual(free.x0 - slack)
        expect(r.x1, `p ${p} right`).toBeLessThanOrEqual(free.x1 + slack)
        expect(r.y1, `p ${p} top`).toBeLessThanOrEqual(free.y1 + slack)
        expect(r.y0, `p ${p} bottom`).toBeGreaterThanOrEqual(free.y0 - slack)
      }
    }
  })
})
