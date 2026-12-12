import { Color, DoubleSide, MeshPhysicalMaterial } from 'three'

// Materials by name. All are physically based and rely on the scene's environment light (lighting.ts) for their reflections.

export const MATERIAL_NAMES = ['metal', 'brushed', 'painted', 'plastic', 'rubber', 'glass', 'copper', 'ceramic', 'emissive'] as const
export type MaterialName = (typeof MATERIAL_NAMES)[number]

export interface MaterialOptions {
  color?: string | number
  roughness?: number
  /** Colour of the flat face a section cut shows. Default: derived from the material. */
  cap?: string
}

interface Recipe { color: string; cap: string; make: (m: MeshPhysicalMaterial) => void }

const RECIPES: Record<MaterialName, Recipe> = {
  metal: { color: '#c9cdd4', cap: '#e1e4e9', make: (m) => { m.metalness = 1; m.roughness = 0.32 } },
  brushed: { color: '#c0c5cd', cap: '#dfe2e7', make: (m) => { m.metalness = 1; m.roughness = 0.34; m.anisotropy = 0.8; m.anisotropyRotation = 0 } },
  painted: { color: '#2d3440', cap: '#9aa3b2', make: (m) => { m.metalness = 0.15; m.roughness = 0.42; m.clearcoat = 1; m.clearcoatRoughness = 0.1 } },
  plastic: { color: '#262a31', cap: '#8b929e', make: (m) => { m.metalness = 0; m.roughness = 0.46; m.clearcoat = 0.25; m.clearcoatRoughness = 0.3 } },
  rubber: { color: '#17181b', cap: '#4a4d54', make: (m) => { m.metalness = 0; m.roughness = 0.9 } },
  glass: { color: '#d8e8f0', cap: '#cfe0ea', make: (m) => { m.metalness = 0; m.roughness = 0.04; m.opacity = 0.28; m.ior = 1.5; m.clearcoat = 1; m.side = DoubleSide } },
  copper: { color: '#e3956d', cap: '#f0b08a', make: (m) => { m.metalness = 1; m.roughness = 0.27 } },
  ceramic: { color: '#eeece6', cap: '#f6f4ef', make: (m) => { m.metalness = 0; m.roughness = 0.2; m.clearcoat = 0.6; m.clearcoatRoughness = 0.12 } },
  emissive: { color: '#ffb347', cap: '#ffd08a', make: (m) => { m.metalness = 0; m.roughness = 0.5; m.emissiveIntensity = 2.2 } },
}

export function makeMaterial(name: MaterialName, opts: MaterialOptions = {}): MeshPhysicalMaterial {
  const r = RECIPES[name]
  if (!r) throw new Error(`Unknown material "${name}". Materials: ${MATERIAL_NAMES.join(', ')}`)
  const m = new MeshPhysicalMaterial({ color: new Color(opts.color ?? r.color) })
  r.make(m)
  if (name === 'emissive') m.emissive = new Color(opts.color ?? r.color)
  if (opts.roughness !== undefined) m.roughness = opts.roughness
  m.name = name
  m.userData.cap = opts.cap ?? (opts.color !== undefined ? lighten(String(opts.color)) : r.cap)
  m.userData.solid = name !== 'glass'
  return m
}

function lighten(c: string | number): string {
  const k = new Color(c)
  const hsl = { h: 0, s: 0, l: 0 }
  k.getHSL(hsl)
  return `#${k.setHSL(hsl.h, hsl.s * 0.7, Math.min(0.85, hsl.l + 0.22)).getHexString()}`
}
