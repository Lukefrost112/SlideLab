import type { SceneInfo } from './types.ts'

// 3D scenes describe themselves here so the probe can report cameras and parts.

type Describe = () => Omit<SceneInfo, 'ref'>
const scenes = new Set<Describe>()

export function registerScene(describe: Describe): () => void {
  scenes.add(describe)
  return () => scenes.delete(describe)
}

export function describeScenes(): SceneInfo[] {
  return [...scenes].map((d, i) => ({ ref: `s${i + 1}`, ...d() }))
}
