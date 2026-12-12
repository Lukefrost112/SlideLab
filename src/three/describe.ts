import { Box3, Vector3 } from 'three'
import type { PerspectiveCamera } from 'three'
import { stateNames } from './rig/resolve.ts'
import type { SceneRuntime } from './runtime.ts'
import type { Box, SceneInfo } from '../core/types.ts'

// What the probe reports about a scene that has a rig: each named part with its state in the picture, and the labels.

const round = (n: number) => Math.round(n * 100) / 100

export function describeRig(runtime: SceneRuntime, camera: PerspectiveCamera, canvas: DOMRect, stage: DOMRect): Pick<SceneInfo, 'parts' | 'rig' | 'labels'> | null {
  const rig = runtime.rig
  if (!rig) return null
  const k = stage.width / 1920
  const toStage = (x: number, y: number) => ({ x: (x - stage.left) / k, y: (y - stage.top) / k })
  const project = (v: Vector3) => {
    const p = v.clone().project(camera)
    return { ...toStage(canvas.left + ((p.x + 1) / 2) * canvas.width, canvas.top + ((1 - p.y) / 2) * canvas.height), z: p.z }
  }
  const frame = rig.frame
  const parts: SceneInfo['parts'] = []
  for (const p of rig.parts) {
    const v = frame.parts[p.name]!
    const b = new Box3(new Vector3(...p.info.bounds.min), new Vector3(...p.info.bounds.max)).translate(new Vector3(...v.offset))
    const corners: Vector3[] = []
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new Vector3(x, y, z))
    const pts = corners.map(project)
    let box: Box | null = null
    let onScreen = 0
    if (pts.every((q) => q.z < 1)) {
      const x0 = Math.min(...pts.map((q) => q.x)), x1 = Math.max(...pts.map((q) => q.x))
      const y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y))
      box = { x: round(x0), y: round(y0), w: round(x1 - x0), h: round(y1 - y0) }
      const ox = Math.max(0, Math.min(x1, canvas.width / k) - Math.max(x0, 0))
      const oy = Math.max(0, Math.min(y1, canvas.height / k) - Math.max(y0, 0))
      onScreen = (x1 - x0) * (y1 - y0) > 0 ? round((ox * oy) / ((x1 - x0) * (y1 - y0))) : 0
    }
    parts.push({
      name: p.name,
      visible: v.show > 0.01,
      position: b.getCenter(new Vector3()).toArray().map(round),
      box, show: round(v.show), ghost: round(v.ghost), heat: Number.isNaN(v.heat) ? null : round(v.heat), offset: v.offset.map(round), onScreen,
    })
  }
  const labels: NonNullable<SceneInfo['labels']> = []
  for (const spec of runtime.labels.snapshot()) {
    const el = document.querySelector<HTMLElement>(`[data-lab3d-overlay] .lab3d-label[data-part="${CSS.escape(spec.part)}"]`)
    const r = el?.getBoundingClientRect()
    const shown = el && el.style.visibility !== 'hidden' && r
    labels.push({
      part: spec.part,
      text: spec.text,
      known: (spec.rig ?? rig).hasPart(spec.part),
      box: shown ? (() => { const o = toStage(r.left, r.top); return { x: round(o.x), y: round(o.y), w: round(r.width / k), h: round(r.height / k) } })() : null,
    })
  }
  return { parts, rig: { states: stateNames(rig.def), state: rig.state, partNames: rig.parts.map((p) => p.name) }, labels }
}
