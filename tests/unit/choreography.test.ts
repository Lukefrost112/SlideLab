import { describe, expect, it } from 'vitest'
import { blendCamera, cameraDistance, cameraEase, easeInOut, moveSeconds, windowed } from '../../src/three/rig/index.ts'
import type { CameraFrame, Frame } from '../../src/three/rig/index.ts'

const cam = (o: Partial<CameraFrame> = {}): CameraFrame => ({ target: [0, 0, 0], yaw: 0, pitch: 0.3, dist: 2, fov: 30, shift: [0, 0], ...o })
const frame = (camera: CameraFrame, offset: [number, number, number] = [0, 0, 0]): Frame => ({
  parts: { a: { offset, turn: [0, 0, 0], scale: 1, show: 1, ghost: 0, heat: NaN, cut: 1, spin: { rpm: 0, axis: 'y' }, rank: 0 } },
  camera, cut: { active: false, normal: [0, 0, 1], at: NaN, cap: 'solid' }, heat: { amount: 0, range: [0, 1], ramp: 'thermal', field: { base: 0, axis: { dir: [1, 0, 0], from: 0, to: 1, low: 0, high: 0 }, spots: [] } }, guides: 0, stagger: 0,
}) as Frame
const bounds = { min: [-1, -0.2, -0.5] as [number, number, number], max: [1, 0.2, 0.5] as [number, number, number] }

const peak = (f: (t: number) => number) => { let m = 0; for (let i = 0; i < 1000; i++) m = Math.max(m, (f((i + 1) / 1000) - f(i / 1000)) * 1000); return m }

describe('move timing and curves', () => {
  it('takes 2.2 to 3.2 s, longer for a longer way', () => {
    const near = moveSeconds(frame(cam()), frame(cam({ yaw: 0.1 })), bounds)
    const far = moveSeconds(frame(cam()), frame(cam({ yaw: 2, pitch: 1, dist: 4 }), [0, 0.5, 0]), bounds)
    expect(near).toBeGreaterThanOrEqual(2.2)
    expect(far).toBeLessThanOrEqual(3.2)
    expect(far).toBeGreaterThan(near + 0.5)
  })
  it('never peaks above 1.6 x the average speed from rest', () => {
    expect(peak(easeInOut)).toBeLessThan(1.6)
    expect(peak((t) => cameraEase(t))).toBeLessThan(1.55)
  })
  it('carries the camera speed over: the new move starts at that speed', () => {
    for (const slope of [0.5, 1, 2]) {
      expect((cameraEase(0.0005, slope) - cameraEase(0, slope)) / 0.0005).toBeCloseTo(slope, 1)
      expect(cameraEase(0, slope)).toBe(0)
      expect(cameraEase(1, slope)).toBe(1)
      let last = 0
      for (let i = 1; i <= 100; i++) { const v = cameraEase(i / 100, slope); expect(v).toBeGreaterThanOrEqual(last - 1e-12); last = v }
    }
  })
  it('zooms by equal ratios in equal time and turns the short way', () => {
    const a = cam({ dist: 1 }), b = cam({ dist: 4, yaw: 6 })
    const m = blendCamera(a, b, 0.5)
    expect(m.dist).toBeCloseTo(2, 9)
    expect(Math.abs(m.yaw)).toBeLessThan(0.5)
    expect(cameraDistance(a, b).zoom).toBeCloseTo(Math.log(4), 9)
  })
  it('windows stay at 0 before and 1 after', () => {
    expect(windowed(0.5, 0.6, 1)).toBe(0)
    expect(windowed(1, 0.6, 1)).toBe(1)
    expect(windowed(0.8, 0.6, 1)).toBeCloseTo(0.5, 9)
  })
})
