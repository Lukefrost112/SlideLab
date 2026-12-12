import { BackSide, Color, DoubleSide, Mesh, MeshBasicMaterial, PMREMGenerator, PlaneGeometry, Scene as ThreeScene, ShaderMaterial, SphereGeometry } from 'three'
import type { Texture, WebGLRenderer } from 'three'

// Lighting made in code: a small studio built from soft boxes is turned into an environment map, so metals have something to reflect
// and edges catch a highlight. No HDR file, nothing to download, identical on every machine.

export const LIGHTING_NAMES = ['studio', 'workshop', 'dark-rim', 'blueprint'] as const
export type LightingName = (typeof LIGHTING_NAMES)[number]

interface Box { at: [number, number, number]; size: [number, number]; color: [number, number, number]; power: number }
interface Preset {
  sky: [number, number, number] // zenith, horizon, floor brightness of the room
  tint: [number, number, number]
  boxes: Box[]
  key: { dir: [number, number, number]; intensity: number; color: string }
  exposure: number
  envIntensity: number
}

const PRESETS: Record<LightingName, Preset> = {
  studio: {
    sky: [0.55, 0.32, 0.12],
    tint: [1, 1, 1],
    boxes: [
      { at: [-4.5, 6, 4], size: [6, 4], color: [1, 0.97, 0.92], power: 9 },
      { at: [0, 9, 0], size: [9, 9], color: [1, 1, 1], power: 2.6 },
      { at: [8, 2.5, 2], size: [1.6, 7], color: [0.85, 0.92, 1], power: 4.5 },
      { at: [0, 3.5, -8], size: [10, 1.1], color: [1, 1, 1], power: 7 },
      { at: [-8, 1.5, -3], size: [1.2, 5], color: [1, 0.95, 0.9], power: 3 },
    ],
    key: { dir: [-3.5, 6, 4], intensity: 1.9, color: '#fff6ea' },
    exposure: 1,
    envIntensity: 1,
  },
  workshop: {
    sky: [0.5, 0.36, 0.2],
    tint: [1, 0.96, 0.9],
    boxes: [
      { at: [-5, 5, 3], size: [3, 5], color: [1, 0.93, 0.8], power: 8 },
      { at: [5, 5, 3], size: [3, 5], color: [1, 0.93, 0.8], power: 6 },
      { at: [0, 8, 0], size: [5, 14], color: [1, 0.97, 0.9], power: 3 },
      { at: [0, 3, -8], size: [12, 3], color: [0.9, 0.95, 1], power: 2.5 },
    ],
    key: { dir: [4, 6, 3], intensity: 1.7, color: '#ffe9cf' },
    exposure: 1,
    envIntensity: 1,
  },
  'dark-rim': {
    sky: [0.08, 0.05, 0.03],
    tint: [0.9, 0.95, 1],
    boxes: [
      { at: [7, 3, -6], size: [1.2, 9], color: [0.8, 0.9, 1], power: 14 },
      { at: [-7, 3, -6], size: [1.2, 9], color: [1, 0.85, 0.7], power: 12 },
      { at: [0, 8, 2], size: [7, 5], color: [1, 1, 1], power: 3.2 },
      { at: [0, 2, 8], size: [8, 2], color: [1, 1, 1], power: 0.8 },
    ],
    key: { dir: [-2, 7, 4], intensity: 1.1, color: '#e6efff' },
    exposure: 1.1,
    envIntensity: 1,
  },
  blueprint: {
    sky: [0.42, 0.36, 0.3],
    tint: [0.8, 0.9, 1],
    boxes: [
      { at: [-4, 6, 4], size: [7, 5], color: [0.85, 0.93, 1], power: 4 },
      { at: [0, 9, 0], size: [9, 9], color: [0.9, 0.95, 1], power: 2.2 },
      { at: [6, 3, -5], size: [2, 8], color: [0.7, 0.85, 1], power: 3 },
    ],
    key: { dir: [-3, 6, 4], intensity: 1.2, color: '#dcecff' },
    exposure: 1,
    envIntensity: 1,
  },
}

export function lightingSpec(name: LightingName): Preset {
  const p = PRESETS[name]
  if (!p) throw new Error(`Unknown lighting "${name}". Lightings: ${LIGHTING_NAMES.join(', ')}`)
  return p
}

/** The room as a scene: a gradient dome and glowing rectangles. Rendered once into a prefiltered cube map. */
export function buildEnvironment(gl: WebGLRenderer, name: LightingName): Texture {
  const p = lightingSpec(name)
  const room = new ThreeScene()
  const dome = new Mesh(
    new SphereGeometry(30, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      uniforms: { zenith: { value: p.sky[0] }, horizon: { value: p.sky[1] }, floor: { value: p.sky[2] }, tint: { value: new Color(...p.tint) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vP; uniform float zenith; uniform float horizon; uniform float floor; uniform vec3 tint;
        void main(){ float h = vP.y; float v = h > 0.0 ? mix(horizon, zenith, pow(h, 0.7)) : mix(horizon, floor, pow(-h, 0.6)); gl_FragColor = vec4(tint * v, 1.0); }`,
    }),
  )
  room.add(dome)
  for (const b of p.boxes) {
    const m = new Mesh(new PlaneGeometry(b.size[0], b.size[1]), new MeshBasicMaterial({ color: new Color(b.color[0] * b.power, b.color[1] * b.power, b.color[2] * b.power), side: DoubleSide }))
    m.position.set(...b.at)
    m.lookAt(0, 0, 0)
    room.add(m)
  }
  const pmrem = new PMREMGenerator(gl)
  const target = pmrem.fromScene(room, 0.035)
  pmrem.dispose()
  dome.geometry.dispose()
  return target.texture
}
