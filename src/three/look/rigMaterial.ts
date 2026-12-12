import { Color, Vector3, Vector4 } from 'three'
import type { Material, Plane } from 'three'
import { RAMP_STOPS, resolveRamp } from './ramps.ts'
import type { RampSpec } from './ramps.ts'
import type { Frame } from '../rig/types.ts'
import { MAX_SPOTS } from '../rig/types.ts'

// Everything a rig adds to a material: fade, ghost, heat colour, clipping for the section. One shader patch, shared by every material.

export interface Uniform<T> { value: T }

/** Shared by every material of one rig. */
export interface RigGlobals {
  uHeatAmt: Uniform<number>
  uHeatRange: Uniform<[number, number]>
  uRamp: Uniform<Vector3[]>
  uHeatBase: Uniform<number>
  uAxisDir: Uniform<Vector3>
  uAxisP: Uniform<Vector4>
  uSpot: Uniform<Vector4[]>
  uSpotV: Uniform<number[]>
  uGhostTint: Uniform<Color>
  uGhostRim: Uniform<Color>
  /** Named numbers from the frame (`StateDef.params`), one uniform each, made when first asked for. */
  params: Record<string, Uniform<number>>
  cutPlane: Plane // keeps what is on its positive side
  farPlane: Plane // cuts nothing: for parts that stay whole
}
/** One per mesh. */
export interface MeshUniforms {
  uShow: Uniform<number>
  uGhost: Uniform<number>
  uPartHeat: Uniform<number>
  uHeatMix: Uniform<number>
}

export function makeGlobals(planes: { cut: Plane; far: Plane }, ghostTint: string, ghostRim: string): RigGlobals {
  return {
    uHeatAmt: { value: 0 },
    uHeatRange: { value: [0, 1] },
    uRamp: { value: resolveRamp('thermal').map((c) => { const k = new Color(c); return new Vector3(k.r, k.g, k.b) }) },
    uHeatBase: { value: 0 },
    uAxisDir: { value: new Vector3(0, 1, 0) },
    uAxisP: { value: new Vector4(0, 1, 0, 0) },
    uSpot: { value: Array.from({ length: MAX_SPOTS }, () => new Vector4(0, 0, 0, 1)) },
    uSpotV: { value: new Array<number>(MAX_SPOTS).fill(0) },
    uGhostTint: { value: new Color(ghostTint) },
    uGhostRim: { value: new Color(ghostRim) },
    params: {},
    cutPlane: planes.cut,
    farPlane: planes.far,
  }
}

export function makeMeshUniforms(): MeshUniforms {
  return { uShow: { value: 1 }, uGhost: { value: 0 }, uPartHeat: { value: -1e4 }, uHeatMix: { value: 1 } }
}

/** Write the frame's heat field and ramp into the shared uniforms. */
export function applyHeat(g: RigGlobals, heat: Frame['heat'], ramp: RampSpec, cssVar?: (n: string) => string): void {
  g.uHeatAmt.value = heat.amount
  g.uHeatRange.value = heat.range
  const key = JSON.stringify(ramp)
  if (key !== lastRamp.get(g)) {
    lastRamp.set(g, key)
    const stops = resolveRamp(ramp, cssVar)
    stops.forEach((c, i) => { const k = new Color(c); g.uRamp.value[i]!.set(k.r, k.g, k.b) })
  }
  const f = heat.field
  g.uHeatBase.value = f.base
  g.uAxisDir.value.set(...f.axis.dir)
  g.uAxisP.value.set(f.axis.from, f.axis.to, f.axis.low, f.axis.high)
  for (let i = 0; i < MAX_SPOTS; i++) {
    const s = f.spots[i]
    g.uSpot.value[i]!.set(...(s?.at ?? [0, 0, 0]), s?.radius ?? 1)
    g.uSpotV.value[i] = s?.value ?? 0
  }
}
/** The uniform of a named number (see `StateDef.params`); a material's `userData.rigShader` hook reads these. */
export function paramUniform(g: RigGlobals, name: string): Uniform<number> {
  return (g.params[name] ??= { value: 0 })
}
/** Write the frame's named numbers (names the frame lacks go back to 0). */
export function applyParams(g: RigGlobals, params: Record<string, number> | undefined): void {
  for (const [k, u] of Object.entries(g.params)) u.value = params?.[k] ?? 0
  for (const [k, v] of Object.entries(params ?? {})) paramUniform(g, k).value = v
}
const lastRamp = new WeakMap<RigGlobals, string>()

const COMMON = /* glsl */ `
uniform float uShow; uniform float uGhost; uniform float uPartHeat; uniform float uHeatMix;
uniform float uHeatAmt; uniform vec2 uHeatRange; uniform vec3 uRamp[${RAMP_STOPS}];
uniform float uHeatBase; uniform vec3 uAxisDir; uniform vec4 uAxisP; uniform vec4 uSpot[${MAX_SPOTS}]; uniform float uSpotV[${MAX_SPOTS}];
uniform vec3 uGhostTint; uniform vec3 uGhostRim;
varying vec3 vRigPos;
vec3 rigRamp(float t) {
  float x = clamp(t, 0.0, 1.0) * ${RAMP_STOPS - 1}.0;
  int i = int(floor(x));
  return mix(uRamp[i], uRamp[min(i + 1, ${RAMP_STOPS - 1})], x - float(i));
}
float rigField(vec3 p) {
  float s = clamp((dot(p, uAxisDir) - uAxisP.x) / max(uAxisP.y - uAxisP.x, 1e-5), 0.0, 1.0);
  float v = uHeatBase + mix(uAxisP.z, uAxisP.w, s);
  for (int i = 0; i < ${MAX_SPOTS}; i++) {
    vec3 d = p - uSpot[i].xyz;
    v += uSpotV[i] * exp(-dot(d, d) / (uSpot[i].w * uSpot[i].w));
  }
  return v;
}`

/** Patch `material` so it follows the rig's uniforms. Same patch for every material, so the programs are shared. */
export function install(material: Material, g: RigGlobals, m: MeshUniforms, extraClip = true): void {
  const uniforms = { ...m, uHeatAmt: g.uHeatAmt, uHeatRange: g.uHeatRange, uRamp: g.uRamp, uHeatBase: g.uHeatBase, uAxisDir: g.uAxisDir, uAxisP: g.uAxisP, uSpot: g.uSpot, uSpotV: g.uSpotV, uGhostTint: g.uGhostTint, uGhostRim: g.uGhostRim }
  material.transparent = true
  material.clippingPlanes = [g.farPlane]
  material.clipShadows = extraClip
  const hook = material.userData.rigShader as ((shader: { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string }, g: RigGlobals) => void) | undefined
  const key = typeof material.userData.rigKey === 'string' ? material.userData.rigKey : ''
  material.customProgramCacheKey = () => `rig-1${key}`
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRigPos;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 rigP = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rigP = instanceMatrix * rigP;
        #endif
        vRigPos = (modelMatrix * rigP).xyz;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float rigHeat = uPartHeat > -9000.0 ? uPartHeat : rigField(vRigPos);
        vec3 rigColor = rigRamp((rigHeat - uHeatRange.x) / (uHeatRange.y - uHeatRange.x));
        float rigMix = uHeatAmt * uHeatMix * (1.0 - uGhost);
        diffuseColor.rgb = mix(diffuseColor.rgb, rigColor, rigMix);`,
      )
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor *= 1.0 - 0.55 * rigMix;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += rigColor * 0.22 * rigMix;')
      .replace(
        '#include <opaque_fragment>',
        `float rigNdv = clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0);
        float rigRim = pow(1.0 - rigNdv, 2.2);
        outgoingLight = mix(outgoingLight, mix(uGhostTint, uGhostRim, rigRim), uGhost * 0.85);
        diffuseColor.a *= uShow * mix(1.0, 0.05 + 0.8 * rigRim, uGhost);
        #include <opaque_fragment>`,
      )
    hook?.(shader as never, g)
  }
  material.needsUpdate = true
}
