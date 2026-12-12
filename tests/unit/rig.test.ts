import { describe, expect, it } from 'vitest'
import { blendFrames, defineRig, farAlong, resolveState, unionBounds } from '../../src/three/rig/index.ts'
import type { Bounds, PartInfo } from '../../src/three/rig/index.ts'

const box = (min: [number, number, number], max: [number, number, number]): Bounds => ({ min, max })
const parts: PartInfo[] = [
  { name: 'tray', bounds: box([-1, 0, -0.5], [1, 0.2, 0.5]), parent: null },
  { name: 'modules', bounds: box([-0.9, 0.05, -0.4], [0.9, 0.25, 0.4]), parent: null },
  { name: 'electronics', bounds: box([0.95, 0.05, -0.2], [1.0, 0.2, 0.2]), parent: null },
  { name: 'lid', bounds: box([-1, 0.25, -0.5], [1, 0.28, 0.5]), parent: null },
  { name: 'modules.1', bounds: box([-0.9, 0.05, -0.4], [0, 0.25, 0.4]), parent: null, family: 'modules' },
  { name: 'cells', bounds: box([-0.9, 0.05, -0.4], [0.9, 0.2, 0.4]), parent: 'modules' },
]
const rig = defineRig({
  parts: {},
  cameras: { hero: { position: [3, 2, 3], target: [0, 0.1, 0] }, side: { position: [0, 0.2, 4], target: [0, 0.1, 0] } },
  states: {
    assembled: { camera: 'hero' },
    exploded: { explode: { axis: 'y', gap: 0.1 } },
    cut: { cut: { normal: [0, 0, 1], at: 0, except: ['modules'] } },
    hot: { heat: { field: { base: 30 }, range: [20, 60] } },
    hideModules: { hide: 'modules' },
    focusLid: { focus: 'lid' },
  },
})
const at = (states: string[], aspect = 16 / 9) => resolveState({ rig, states, parts, aspect })
const shifted = (b: Bounds, o: number[]): Bounds => ({ min: b.min.map((v, i) => v + o[i]!) as Bounds['min'], max: b.max.map((v, i) => v + o[i]!) as Bounds['max'] })

describe('resolveState', () => {
  it('explodes along an axis so that layers never overlap, keeping side-by-side parts together', () => {
    const f = at(['exploded'])
    const b = (n: string) => shifted(parts.find((p) => p.name === n)!.bounds, f.parts[n]!.offset)
    expect(f.parts.tray!.offset).toEqual([0, 0, 0])
    expect(b('modules').min[1]).toBeCloseTo(b('tray').max[1] + 0.1, 6)
    expect(f.parts.electronics!.offset[1]).toBeCloseTo(f.parts.modules!.offset[1], 6) // same layer, beside the modules
    expect(b('lid').min[1]).toBeGreaterThanOrEqual(b('modules').max[1] + 0.1 - 1e-9)
  })

  it('later states win and combine', () => {
    const f = at(['exploded', 'cut'])
    expect(f.parts.modules!.offset[1]).toBeGreaterThan(0)
    expect(f.parts.modules!.cut).toBe(0)
    expect(f.parts.lid!.cut).toBe(1)
    expect(f.parts.cells!.cut).toBe(0) // nested parts follow their parent's exception
  })

  it('hiding a part hides what is nested in it', () => {
    const f = at(['hideModules'])
    expect(f.parts.modules!.show).toBe(0)
    expect(f.parts.cells!.show).toBe(0)
    expect(f.parts.tray!.show).toBe(1)
  })

  it('focus ghosts the rest and frames the focused part', () => {
    const f = at(['focusLid'])
    expect(f.parts.lid!.ghost).toBe(0)
    expect(f.parts.tray!.ghost).toBe(1)
    const all = at(['assembled'])
    expect(f.camera.dist).toBeLessThan(all.camera.dist * 1.01)
    const lid = [0, 0.265, 0]
    const back = [Math.cos(f.camera.pitch) * Math.sin(f.camera.yaw), Math.sin(f.camera.pitch), Math.cos(f.camera.pitch) * Math.cos(f.camera.yaw)]
    const off = f.camera.target.map((v, i) => v - lid[i]!)
    expect(Math.abs(off[0]! * back[0]! + off[1]! * back[1]! + off[2]! * back[2]!)).toBeLessThan(1e-6) // looking at the lid's centre
  })

  it('names the allowed values when something is wrong', () => {
    expect(() => at(['nope'])).toThrow(/States: assembled, exploded/)
    expect(() => resolveState({ rig: defineRig({ ...rig, states: { a: { hide: 'lidd' } } }), states: ['a'], parts, aspect: 1 })).toThrow(/Parts: tray/)
    expect(() => defineRig({ ...rig, states: { a: { camera: 'top' } } })).toThrow(/Cameras: hero, side/)
  })
})

describe('camera fit', () => {
  it('puts the whole box in the frame with the margin and no more', () => {
    const f = resolveState({ rig: defineRig({ ...rig, states: { a: { camera: { fit: 'all', margin: 1.1 } } } }), states: ['a'], parts, aspect: 16 / 9 })
    expect(f.camera.dist).toBeGreaterThan(1)
    const big = resolveState({ rig: defineRig({ ...rig, states: { a: { camera: { fit: 'all', margin: 1.5 } } } }), states: ['a'], parts, aspect: 16 / 9 })
    expect(big.camera.dist).toBeGreaterThan(f.camera.dist)
  })
})

describe('blendFrames', () => {
  const bounds = unionBounds(parts.map((p) => p.bounds))
  const a = at(['assembled'])
  const b = at(['exploded', 'cut', 'hot', 'side'.length ? 'focusLid' : 'assembled'])
  it('is exact at both ends, whatever path was taken', () => {
    expect(blendFrames(a, b, 1, { bounds })).toBe(b)
    expect(blendFrames(a, b, 0, { bounds })).toBe(a)
    const mid = blendFrames(a, b, 0.5, { bounds })
    expect(blendFrames(mid, b, 1, { bounds })).toEqual(b)
  })
  it('sweeps a section plane in from beyond the model', () => {
    const c = at(['cut'])
    const start = blendFrames(a, c, 0.001, { bounds })
    expect(start.cut.active).toBe(false)
    const mid = blendFrames(a, c, 0.7, { bounds })
    expect(mid.cut.active).toBe(true)
    expect(mid.cut.at).toBeLessThan(farAlong([0, 0, 1], bounds))
    expect(mid.cut.at).toBeGreaterThan(0)
  })
  it('fades heat colour in', () => {
    const h = at(['hot'])
    expect(blendFrames(a, h, 0.8, { bounds }).heat.amount).toBeCloseTo(0.5, 6)
    expect(blendFrames(a, h, 0.5, { bounds }).heat.amount).toBe(0) // the camera leads: colour comes in during the last 40%
  })
  it('turns the camera the short way round', () => {
    const left = at(['assembled'])
    const right = { ...left, camera: { ...left.camera, yaw: left.camera.yaw + 6 } }
    const mid = blendFrames(left, right, 0.5, { bounds })
    expect(Math.abs(mid.camera.yaw - left.camera.yaw)).toBeLessThan(1)
  })
})
