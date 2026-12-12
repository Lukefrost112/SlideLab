import { describe, expect, it } from 'vitest'
import { blendFrames, defineRig, resolveState } from '../../src/three/rig/index.ts'
import type { PartInfo } from '../../src/three/rig/index.ts'
import { applyParams, makeGlobals, paramUniform } from '../../src/three/look/rigMaterial.ts'
import { Plane } from 'three'

const parts: PartInfo[] = [{ name: 'wax', bounds: { min: [0, 0, 0], max: [1, 1, 1] }, parent: null }]
const rig = defineRig({
  parts: {},
  cameras: { hero: { position: [3, 2, 3], target: [0.5, 0.5, 0.5] } },
  states: { solid: { params: { melt: 0 } }, half: { params: { melt: 0.5 } }, liquid: { params: { melt: 1 } }, plain: {}, other: { params: { charge: 0.8 } } },
})
const at = (...states: string[]) => resolveState({ rig, states, parts, aspect: 16 / 9 })
const bounds = { min: [0, 0, 0] as [number, number, number], max: [1, 1, 1] as [number, number, number] }

describe('state params', () => {
  it('are named numbers that later states replace', () => {
    expect(at('solid').params).toEqual({ melt: 0 })
    expect(at('solid', 'liquid').params).toEqual({ melt: 1 })
    expect(at('liquid', 'other').params).toEqual({ melt: 1, charge: 0.8 })
    expect(at('plain').params).toBeUndefined()
  })

  it('move in a straight line and are exact at both ends', () => {
    const a = at('solid'), b = at('liquid')
    expect(blendFrames(a, b, 0, { bounds }).params).toEqual({ melt: 0 })
    expect(blendFrames(a, b, 1, { bounds }).params).toEqual({ melt: 1 })
    const mid = blendFrames(a, b, 0.55, { bounds }).params!.melt!
    const early = blendFrames(a, b, 0.3, { bounds }).params!.melt!
    expect(mid).toBeGreaterThan(early)
    expect(mid).toBeGreaterThan(0)
    expect(mid).toBeLessThan(1)
  })

  it('count a name the other side lacks as 0', () => {
    const f = blendFrames(at('liquid'), at('plain'), 0.99, { bounds })
    expect(f.params!.melt!).toBeLessThan(0.1)
    expect(blendFrames(at('plain'), at('other'), 0.99, { bounds }).params!.charge!).toBeGreaterThan(0.7)
  })

  it('reach the shader uniforms, and a name a frame drops goes back to 0', () => {
    const g = makeGlobals({ cut: new Plane(), far: new Plane() }, '#888888', '#444444')
    applyParams(g, at('half').params)
    expect(paramUniform(g, 'melt').value).toBe(0.5)
    applyParams(g, at('plain').params)
    expect(paramUniform(g, 'melt').value).toBe(0)
  })
})
