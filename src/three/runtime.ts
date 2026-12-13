import type { FrameInsets } from './rig/types.ts'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import type { PerspectiveCamera } from 'three'
import type { MotionRef } from '../core/steps.ts'
import type { RigRuntime } from './rig/runtime.ts'
import type { Vec3 } from './rig/types.ts'
import { SETTINGS } from './quality.ts'
import type { Level } from './quality.ts'
import { prefersReducedMotion } from '../core/motion.ts'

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

/** Something that is moved by the clock. `active` says whether it needs frames right now. */
export type Updater = ((ms: number) => void) & { active?: () => boolean }

/** A measurement drawn on the picture: a line between two points of the model, with its length written on it. */
export interface DimSpec {
  id: string
  from: Vec3
  to: Vec3
  /** The part the points belong to: they travel with it (an exploded part takes its measurement along) and fade with it. */
  part?: string
  text: string
  alpha: MotionRef<number>
  rig: RigRuntime | null
}

export class SpecStore<T> {
  private specs: T[] = []
  private listeners = new Set<() => void>()
  snapshot = (): T[] => this.specs
  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }
  add(spec: T): () => void {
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

/** What the last frames cost: kept for the debug panel and for tests. Times in ms. */
export interface FrameStats {
  frames: number // frames drawn
  skipped: number // animation frames in which nothing changed, so nothing was drawn
  calls: number // draw calls of the last drawn frame, all passes
  triangles: number
  update: number; main: number; after: number; id: number; total: number
  ms: number // the lab clock at the last drawn frame
  gap: number // time between the last two drawn frames
}

export class SceneRuntime {
  readonly rigs = new Set<RigRuntime>()
  readonly labels = new SpecStore<LabelSpec>()
  readonly dims = new SpecStore<DimSpec>()
  readonly updaters = new Set<Updater>()
  readonly afters = new Set<(ms: number) => void>()
  camera: PerspectiveCamera | null = null
  /** `?debug=3d`: where the time went while the model was getting ready (ms). */
  readonly load: Record<string, number> = {}
  /** How long the move that is under way takes (seconds). Labels and flow wait for the camera: they come in when it is nearly there. */
  moveSeconds = 0
  get followDelay(): number {
    return this.still() ? 0 : this.moveSeconds * 0.8
  }
  /** How long a title waits before it comes in (seconds): while the camera is under way, about a third of the move. No wait without a move. */
  get textDelay(): number {
    return this.still() ? 0 : this.moveSeconds * 0.3
  }
  /** No flight: reduced motion, or the `still` level. Everything follows at once. */
  private still(): boolean {
    return SETTINGS[this.level].still || prefersReducedMotion()
  }
  /** Live use: drawing waits while this is above zero (the shaders for the first picture are being compiled). */
  hold = 0
  /** Live use: the quality level in force. Manual-clock paths (inspect, export) are always `high`. */
  level: Level = 'high'
  readonly stats: FrameStats = { frames: 0, skipped: 0, calls: 0, triangles: 0, update: 0, main: 0, after: 0, id: 0, total: 0, ms: 0, gap: 0 }
  /** `?debug=3d`: the last frames, for measuring. */
  readonly trace: { t: number; gap: number; update: number; main: number; after: number; id: number; calls: number; tris: number }[] = []
  private forced = true
  /** `?always=1`: draw every frame, the way it was before drawing on change (for measuring). */
  private always = typeof location !== 'undefined' && new URLSearchParams(location.search).get('always') === '1'
  private drawnSize = ''
  private labelKey = ''
  /** Something outside the scene's own state changed (size, context, quality, a late asset): draw once more. */
  forceDraw(): void {
    this.forced = true
  }
  /** Live use: does this frame need a draw? A resting model does not. */
  needsDraw(sizeKey: string): boolean {
    if (this.always || this.forced || sizeKey !== this.drawnSize) return true
    for (const r of this.rigs) if (r.needsUpdate()) return true
    for (const u of this.updaters) if ((u as Updater).active?.()) return true
    return false
  }
  /** Called when a draw has been done. */
  drawn(sizeKey: string): void {
    this.forced = false
    this.drawnSize = sizeKey
  }
  /** Did a label fade, or the pointer move over another part, since the last look? (DOM only: needs `after` but no GL draw.) */
  domChanged(): boolean {
    let k = `${this.hover?.part ?? ''}@${Math.round(this.hover?.x ?? 0)},${Math.round(this.hover?.y ?? 0)};`
    for (const s of this.labels.snapshot()) k += `${s.alpha.current.toFixed(3)},`
    for (const s of this.dims.snapshot()) k += `d${s.alpha.current.toFixed(3)},`
    const changed = k !== this.labelKey
    this.labelKey = k
    return changed
  }
  /** Anything is moving right now (a tween, a flow): the frame times of such frames say how the machine copes. */
  moving(): boolean {
    for (const r of this.rigs) if (r.moving()) return true
    for (const u of this.updaters) if ((u as Updater).active?.()) return true
    return false
  }
  /** The part of the stage the model may use (set by <Scene frame>). */
  frame: FrameInsets | undefined = undefined
  /** `still` level: how a step change of the model is shown (set by the Scene). */
  swap: (apply: () => void) => void = (apply) => apply()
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

let latest: SceneRuntime | null = null
/** The scene that was mounted last: what text outside the scene (a title) asks for its timing. */
export function setLatestScene(r: SceneRuntime | null): void { latest = r }
/**
 * Seconds a title should wait before it comes in so that it arrives while the camera is on its way (about a third of the move);
 * zero where nothing flies (reduced motion, the `still` level). 0.9 where there is no scene to ask.
 */
export function titleDelay(): number { return latest ? latest.textDelay : 0.9 }
