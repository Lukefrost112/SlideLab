import { BufferGeometry, MeshPhysicalMaterial } from 'three'
import { extrude, rectShape, withHoles } from '../blocks.ts'
import { paramUniform } from '../look/rigMaterial.ts'
import type { RigGlobals } from '../look/rigMaterial.ts'

// A layer of phase change material (a wax that melts at about the temperature a cell must not pass) packed between the cells of
// a module. It soaks up heat while it melts, so the cells stay cooler for longer. Here it is a block with a hole for each cell; what
// it shows is the liquid fraction, the rig param `melt` (0 solid, 1 all liquid): the wax next to a cell melts first and the front
// moves out to meet the front of the next cell, and the cells in the middle of the module, which are warmer, start earlier.
// The look is made in the shader from the cell lattice itself, so no geometry changes while it melts.

export interface PcmLattice { pitch: number; rowPitch: number; cellsPerRow: number; rows: number; radius: number; clearance: number; halfW: number; halfD: number }

/** The block of wax: a slab with a hole per cell, from y = 0 to `height`, in the module's own coordinates. */
export function pcmGeometry(centres: [number, number][], w: number, d: number, radius: number, height: number): BufferGeometry {
  return extrude(withHoles(rectShape(w, d, 0.003), centres, radius, 20), height, 0.0004, 8)
}

export const SOLID = '#efe6cf'
export const LIQUID = '#f08a1c'

// ---- the same maths in code, so that the picture can be made to match the number ----
// `u` is how far the fronts have gone (what the shader draws). The param `melt` is the liquid FRACTION: the share of the visible wax
// (the top face, cells excluded) that is liquid. They are not the same: fronts that have gone a third of the way have melted much less
// than a third of the area. `pcmCurve` measures the share on a grid and inverts it, so `melt` 0.3 draws a picture that is 30 % liquid.

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const FRONT = 0.0014 // half the width of the front, m
const rMax = (L: PcmLattice) => (L.pitch / Math.sqrt(3)) * 1.4 // past the farthest point of the wax from a cell, corners included

/** Distance from a point of the module's floor plan to the nearest cell axis (the shader's `pcmDist`). */
export function pcmDistance(L: PcmLattice, x: number, z: number): number {
  const rowF = z / L.rowPitch + (L.rows - 1) / 2
  let best = Infinity
  for (let k = -1; k <= 2; k++) {
    const r = Math.min(L.rows - 1, Math.max(0, Math.floor(rowF) + k))
    const zc = (r - (L.rows - 1) / 2) * L.rowPitch
    const sh = r % 2 > 0.5 ? L.pitch / 4 : -L.pitch / 4
    const c = Math.min(L.cellsPerRow - 1, Math.max(0, Math.floor((x - sh) / L.pitch + (L.cellsPerRow - 1) / 2 + 0.5)))
    const xc = (c - (L.cellsPerRow - 1) / 2) * L.pitch + sh
    best = Math.min(best, Math.hypot(x - xc, z - zc))
  }
  return best
}

/** How liquid the wax is at a point (0..1) when the fronts have gone `u` of the way (the shader's `pcmLiquid`). */
export function pcmLiquidAt(L: PcmLattice, u: number, x: number, z: number): number {
  const cd = Math.min(1, Math.hypot(x / L.halfW, z / L.halfD))
  const ff = Math.min(1, Math.max(0, u * 1.35 - 0.35 * cd))
  const r0 = L.radius + L.clearance
  const e = (r0 - FRONT) + ((rMax(L) + FRONT) - (r0 - FRONT)) * ff
  return 1 - smoothstep(e - FRONT, e, pcmDistance(L, x, z))
}

/** The share of the wax area that is liquid, for fronts at `u` (the top face, a point counts where it is outside every cell). */
export function pcmShare(L: PcmLattice, u: number, step = 0.0015): number {
  const hw = L.halfW - 0.001, hd = L.halfD - 0.001
  let sum = 0, n = 0
  for (let x = -hw + step / 2; x < hw; x += step) {
    for (let z = -hd + step / 2; z < hd; z += step) {
      if (pcmDistance(L, x, z) < L.radius + L.clearance) continue
      sum += pcmLiquidAt(L, u, x, z)
      n++
    }
  }
  return n ? sum / n : 0
}

/** `curve[i]` is the `u` whose liquid share is i / n, n + 1 numbers, found by bisection (the share only grows with u). */
export function pcmCurve(L: PcmLattice, n = 16): number[] {
  const out = [0]
  for (let i = 1; i <= n; i++) {
    const want = i / n
    if (i === n) { out.push(1); continue }
    let lo = 0, hi = 1
    for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (pcmShare(L, mid, 0.003) < want) lo = mid; else hi = mid }
    out.push((lo + hi) / 2)
  }
  return out
}

/** The shader of the wax. Goes in `material.userData.rigShader`; the rig calls it with its globals when it builds the program. */
export function meltHook(L: PcmLattice, param = 'melt') {
  const f = (n: number) => n.toFixed(6)
  const rmax = rMax(L)
  const r0 = L.radius + L.clearance
  const W = FRONT
  const map = pcmCurve(L)
  return (shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }, g: RigGlobals): void => {
    shader.uniforms.uMelt = paramUniform(g, param)
    shader.uniforms.uMap = { value: map }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vPcm;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPcm = position;')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vPcm; uniform float uMelt; uniform float uMap[17];
        float pcmU(float m) { float x = clamp(m, 0.0, 1.0) * 16.0; int i = min(int(floor(x)), 15); return mix(uMap[i], uMap[i + 1], x - float(i)); }
        float pcmDist(vec2 p) {
          float rowF = p.y / ${f(L.rowPitch)} + ${f((L.rows - 1) / 2)};
          float best = 1e9;
          for (int k = -1; k <= 2; k++) {
            float r = clamp(floor(rowF) + float(k), 0.0, ${f(L.rows - 1)});
            float zc = (r - ${f((L.rows - 1) / 2)}) * ${f(L.rowPitch)};
            float sh = mod(r, 2.0) > 0.5 ? ${f(L.pitch / 4)} : ${f(-L.pitch / 4)};
            float c = clamp(floor((p.x - sh) / ${f(L.pitch)} + ${f((L.cellsPerRow - 1) / 2)} + 0.5), 0.0, ${f(L.cellsPerRow - 1)});
            float xc = (c - ${f((L.cellsPerRow - 1) / 2)}) * ${f(L.pitch)} + sh;
            best = min(best, length(p - vec2(xc, zc)));
          }
          return best;
        }
        float pcmLiquid = 0.0; float pcmFront = 0.0;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float cd = clamp(length(vec2(vPcm.x / ${f(L.halfW)}, vPcm.z / ${f(L.halfD)})), 0.0, 1.0);
          float ff = clamp(pcmU(uMelt) * 1.35 - 0.35 * cd, 0.0, 1.0);
          float dist = pcmDist(vPcm.xz);
          float w = ${f(W)};
          float e = mix(${f(r0 - W)}, ${f(rmax + W)}, ff);
          pcmLiquid = 1.0 - smoothstep(e - w, e, dist);
          float melting = smoothstep(0.0, 0.03, ff) * (1.0 - smoothstep(0.97, 1.0, ff));
          pcmFront = exp(-pow((dist - (e - w * 0.5)) / (w * 0.55), 2.0)) * melting;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${hex(LIQUID)}), pcmLiquid * 0.82);
        }`,
      )
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.07, pcmLiquid);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vec3(1.0, 0.42, 0.06) * (pcmFront * 1.5 + pcmLiquid * 0.1);')
  }
}

function hex(c: string): string {
  const n = parseInt(c.slice(1), 16)
  // colours in the shader are linear
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4))
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => lin(v / 255).toFixed(4)).join(', ')
}

export function pcmMaterial(L: PcmLattice, param = 'melt'): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({ color: SOLID, roughness: 0.82, metalness: 0 })
  m.name = 'pcm'
  m.userData.cap = '#e6d9b8'
  m.userData.solid = true
  m.userData.rigShader = meltHook(L, param)
  m.userData.rigKey = `-pcm-${param}`
  return m
}
