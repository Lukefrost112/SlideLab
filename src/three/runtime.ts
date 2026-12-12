import type { FrameInsets } from './rig/types.ts'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type { PerspectiveCamera } from 'three'
import type { MotionRef } from '../core/steps.ts'
import type { RigRuntime } from './rig/runtime.ts'
import type { Vec3 } from './rig/types.ts'

// One per <Scene>. Rigs, labels and the interaction layer meet here; the Scene calls `update` before each render and `after` once it has drawn.

export interface LabelSpec {
  id: string
  part: string
  text: string
  side?: 'left' | 'right'
  point?: Vec3 // or a point in the model's own coordinates (at rest); it moves with the part
  anchor?: Vec3 // where on the part the leader ends, in the part's box: -1 .. 1 on each axis (default: top face centre)
  alpha: MotionRef<number>
  rig: RigRuntime | null
}

export class LabelStore {
  private specs: LabelSpec[] = []
  private listeners = new Set<() => void>()
  snapshot = (): LabelSpec[] => this.specs
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  add(spec: LabelSpec): () => void {
    this.specs = [...this.specs, spec]
    this.emit()
    return () => {
      this.specs = this.specs.filter((s) => s !== spec)
      this.emit()
    }
  }
  private emit(): void {
    for (const l of this.listeners) l()
  }
}

export class SceneRuntime {
  readonly rigs = new Set<RigRuntime>()
  readonly labels = new LabelStore()
  readonly updaters = new Set<(ms: number) => void>()
  readonly afters = new Set<(ms: number) => void>()
  camera: PerspectiveCamera | null = null
  /** The part of the stage the model may use (set by <Scene frame>). */
  frame: FrameInsets | undefined = undefined
  /** What the pointer is over (live use only): the part's name and where, in screen pixels. */
  hover: { part: string; x: number; y: number } | null = null
  /** The rig that gets the labels and the camera when a component does not name one. */
  get rig(): RigRuntime | null {
    return [...this.rigs][0] ?? null
  }
  update(ms: number): void {
    for (const r of this.rigs) r.update(ms)
    for (const u of this.updaters) u(ms)
  }
  after(ms: number): void {
    for (const a of this.afters) a(ms)
  }
}

export const SceneRuntimeContext = createContext<SceneRuntime | null>(null)

export function useSceneRuntime(): SceneRuntime {
  const r = useContext(SceneRuntimeContext)
  if (!r) throw new Error('This component belongs inside <Scene>')
  return r
}
export type { ReactNode }
