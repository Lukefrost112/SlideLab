import { Box3 } from 'three'
import type { Object3D } from 'three'
import { basis, cameraPosition, resolveState } from './rig/resolve.ts'
import type { FrameInsets, PartInfo, RigDef, Vec3 } from './rig/types.ts'

/**
 * Where points of the model (rest coordinates) land on the stage in one state, in stage pixels (1920 x 1080 by default): the same camera
 * maths the rig uses, so a chart or a ruler drawn beside the picture can be lined up with the model exactly. Pass the `frame` the Scene
 * (and the state) use. Points on the model's axis keep their spacing as seen only when the camera looks straight at them; this returns
 * the true perspective position either way.
 */
export function stagePoints(
  rig: RigDef, root: Object3D, state: string, points: Vec3[], o: { frame?: FrameInsets; width?: number; height?: number } = {},
): [number, number][] {
  const width = o.width ?? 1920, height = o.height ?? 1080
  root.updateMatrixWorld(true)
  const named = new Map<string, Object3D[]>()
  root.traverse((n) => { if (n.name) named.set(n.name, [...(named.get(n.name) ?? []), n]) })
  const match = (pattern: string) => {
    const re = new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '(.*)')}$`)
    return [...named.entries()].filter(([k]) => re.test(k)).flatMap(([, v]) => v)
  }
  const infos: PartInfo[] = []
  const add = (name: string, nodes: Object3D[], family?: string) => {
    const b = nodes.map((n) => new Box3().setFromObject(n)).reduce((a, c) => a.union(c), new Box3())
    infos.push({ name, bounds: { min: b.min.toArray() as Vec3, max: b.max.toArray() as Vec3 }, parent: family ?? null, ...(family ? { family } : {}) })
  }
  for (const [name, spec] of Object.entries(rig.parts)) {
    if (typeof spec === 'object' && !Array.isArray(spec)) {
      const nodes = match(spec.each)
      add(name, nodes)
      nodes.forEach((n, i) => add(`${name}.${i + 1}`, [n], name))
    } else add(name, (Array.isArray(spec) ? spec : [spec]).flatMap(match))
  }
  const aspect = width / height
  const frame = resolveState({ rig, states: [state], parts: infos, aspect, ...(o.frame ? { frame: o.frame } : {}) })
  const cam = frame.camera
  const pos = cameraPosition(cam)
  const { right, up, back } = basis(cam)
  const t = Math.tan((cam.fov * Math.PI) / 360)
  return points.map((p) => {
    const d: Vec3 = [p[0] - pos[0], p[1] - pos[1], p[2] - pos[2]]
    const dot = (v: Vec3) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2]
    const depth = -dot(back)
    return [((dot(right) / (depth * t * aspect) + 1) / 2) * width, ((1 - dot(up) / (depth * t)) / 2) * height]
  })
}
