import { describe, expect, it } from 'vitest'
import { blendCamera, blendFrames, cameraEase, defineRig, moveSeconds, resolveState, viaCamera } from '../../src/three/rig/index.ts'
import type { CameraFrame, PartInfo } from '../../src/three/rig/index.ts'

const parts: PartInfo[] = [{ name: 'a', bounds: { min: [-1, 0, -1], max: [1, 1, 1] }, parent: null }]
const bounds = parts[0]!.bounds
const rig = defineRig({
  parts: {},
  cameras: { low: { position: [3, 1, 3], target: [0, 0.5, 0] }, high: { position: [3.5, 3, 1.5], target: [0, 0.5, 0] } },
  states: {
    start: { camera: 'low' },
    plain: { camera: 'high' },
    lift: { camera: 'high', via: 'lift' },
    dive: { camera: 'high', via: 'dive' },
    under: { camera: { fit: 'all', from: 'low', yaw: 70 }, via: 'under' },
    under2: { camera: 'high', via: { kind: 'under', amount: 40, turn: 180 } },
  },
})
const at = (s: string) => resolveState({ rig, states: [s], parts, aspect: 16 / 9 })
const cam = (f: ReturnType<typeof at>, p: number, slope = 0) => blendFrames(at('start'), f, p, { bounds, cameraSlope: slope }).camera
// up to just before the end: the last frame is the target itself, whose angle is the same as the orbit's but not the same number
const sweep = (s: string, n = 100) => Array.from({ length: n + 1 }, (_, i) => cam(at(s), (i / n) * 0.9999))

describe('camera paths', () => {
  it('are named in the state and checked', () => {
    expect(at('lift').via).toMatchObject({ kind: 'lift' })
    expect(at('plain').via).toBeUndefined()
    expect(at('under2').via!.amount).toBeCloseTo((40 * Math.PI) / 180, 6)
    const bad = defineRig({ parts: {}, cameras: { c: { position: [1, 1, 1], target: [0, 0, 0] } }, states: { s: { camera: 'c', via: 'spiral' as never } } })
    expect(() => resolveState({ rig: bad, states: ['s'], parts, aspect: 1 })).toThrow(/lift, dive or under/)
  })

  it('are exact at both ends: the same pictures as a plain move', () => {
    for (const s of ['lift', 'dive', 'under', 'under2']) {
      const f = at(s)
      expect(blendFrames(at('start'), f, 0, { bounds }).camera).toEqual(at('start').camera)
      expect(blendFrames(at('start'), f, 1, { bounds }).camera).toEqual(f.camera)
      const near = cam(f, 0.999), end = f.camera
      expect(Math.abs(near.pitch - end.pitch)).toBeLessThan(0.01)
      expect(near.dist / end.dist).toBeCloseTo(1, 2)
    }
  })

  it('lift rises above both ends in the middle and comes back', () => {
    const a = at('start').camera, b = at('lift').camera
    const path = sweep('lift')
    const peak = Math.max(...path.map((c) => c.pitch))
    expect(peak).toBeGreaterThan(Math.max(a.pitch, b.pitch) + 0.15)
    expect(path.every((c) => c.pitch <= 1.5 + 1e-9)).toBe(true)
    const plain = sweep('plain')
    expect(Math.max(...plain.map((c) => c.pitch))).toBeLessThanOrEqual(Math.max(a.pitch, b.pitch) + 1e-9)
  })

  it('dive climbs and backs off first, then drops steeply onto the target', () => {
    const path = sweep('dive'), b = at('dive').camera
    const iMax = path.findIndex((c) => c.pitch === Math.max(...path.map((x) => x.pitch)))
    expect(iMax).toBeGreaterThan(10)
    expect(iMax).toBeLessThan(70)
    expect(Math.max(...path.map((c) => c.dist))).toBeGreaterThan(b.dist)
    const plain = sweep('plain')
    expect(path[iMax]!.pitch).toBeGreaterThan(plain[iMax]!.pitch + 0.1) // higher than a straight move is at the same moment
    expect(path[90]!.pitch - b.pitch).toBeLessThan(path[iMax]!.pitch - b.pitch) // and by the end it has come down onto the target
  })

  it('under goes below the horizon, orbits at least the angle asked for, and ends on the target angle', () => {
    const a = at('start').camera, b = at('under').camera
    const path = sweep('under')
    expect(Math.min(...path.map((c) => c.pitch))).toBeLessThan(-0.3)
    let total = 0
    for (let i = 1; i < path.length; i++) total += path[i]!.yaw - path[i - 1]!.yaw
    expect(Math.abs(total)).toBeGreaterThanOrEqual(2 * Math.PI - 1e-6) // default: a full turn
    const end = ((total + a.yaw) - b.yaw) / (2 * Math.PI)
    expect(Math.abs(end - Math.round(end))).toBeLessThan(1e-6) // the same angle as the target, whole turns apart
    const half = sweep('under2').reduce((s, c, i, all) => (i ? s + Math.abs(c.yaw - all[i - 1]!.yaw) : 0), 0)
    expect(half).toBeLessThan(2 * Math.PI)
  })

  it('give a move more time, and each frame is the same however it is reached', () => {
    expect(moveSeconds(at('start'), at('lift'), bounds)).toBeGreaterThan(moveSeconds(at('start'), at('plain'), bounds) + 0.4)
    const f = at('under')
    const x = blendFrames(at('start'), f, 0.37, { bounds }).camera
    const y = blendFrames(at('start'), f, 0.37, { bounds }).camera
    expect(x).toEqual(y)
  })

  it('viaCamera adds nothing at progress 0 or 1', () => {
    const a: CameraFrame = { target: [0, 0, 0], yaw: 0.3, pitch: 0.2, dist: 3, fov: 28, shift: [0, 0] }
    const b: CameraFrame = { ...a, yaw: 1.2, pitch: 0.5 }
    for (const kind of ['lift', 'dive', 'under'] as const) {
      const via = { kind, amount: 0.5, turn: 3 }
      const start = viaCamera(blendCamera(a, b, 0), a, b, via, 0)
      expect(start.pitch).toBeCloseTo(a.pitch, 9)
      expect(start.yaw).toBeCloseTo(a.yaw, 9)
      expect(start.dist).toBeCloseTo(a.dist, 9)
      const end = viaCamera(blendCamera(a, b, 1), a, b, via, 1)
      expect(end.pitch).toBeCloseTo(b.pitch, 9)
      expect(end.dist).toBeCloseTo(b.dist, 9)
      expect((end.yaw - b.yaw) / (2 * Math.PI) % 1).toBeCloseTo(0, 6)
    }
    expect(cameraEase(1)).toBe(1)
  })
})
