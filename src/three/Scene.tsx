import type { FrameInsets } from './rig/types.ts'
import { Canvas, useThree } from '@react-three/fiber'
import type { RootState } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Box3, Vector2, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'
import { trackAsset } from '../core/assets.ts'
import { clock } from '../core/clock.ts'
import { usePreview, useStageScale } from '../core/preview.ts'
import { registerScene } from '../core/scenes.ts'
import { describeRig } from './describe.ts'
import { Overlay } from './Overlay.tsx'
import { SceneRuntime, SceneRuntimeContext } from './runtime.ts'
import type { Box, SceneInfo } from '../core/types.ts'

const MAX_RATIO = 2 // drawing-buffer pixels per stage pixel, at most

// A 3D canvas that draws only when the lab clock says so, which is what makes it seekable.

export interface SceneProps {
  children: ReactNode
  camera?: { position: [number, number, number]; fov?: number }
  /** Parts of the stage kept free for text (fractions of its width/height). The model stays in the rest, so text and model never overlap. Labels may use the right inset (that is where a column of labels goes) but never the left one. e.g. `{ left: 0.36, right: 0.2 }` */
  frame?: FrameInsets
  style?: React.CSSProperties
  labsrc?: string // added by the dev transform: where this scene is used
}

export function Scene(props: SceneProps) {
  const preview = usePreview()
  const scale = useStageScale()
  const created = useRef<(() => void) | null>(null)
  const runtime = useRef<SceneRuntime>(null)
  runtime.current ??= new SceneRuntime()
  runtime.current.frame = props.frame
  const ready = useRef<Promise<void>>(null)
  // ready() must wait for the canvas to exist: it measures its container first, so it appears a frame or two late.
  if (!preview && !ready.current) {
    ready.current = new Promise<void>((r) => (created.current = r))
    trackAsset('3d scene', ready.current)
  }
  if (preview) return <div style={{ ...props.style, background: 'rgba(255,255,255,0.06)' }} />
  const camera = { position: props.camera?.position ?? [0, 0, 6], fov: props.camera?.fov ?? 45 }
  return (
    <SceneRuntimeContext.Provider value={runtime.current}>
    <div style={{ position: 'absolute', inset: 0, ...props.style }}>
      <Canvas
        frameloop="never"
        camera={camera}
        gl={{ antialias: true, preserveDrawingBuffer: true, stencil: true }}
        // The canvas is laid out at stage size and R3F reads that size from the layout (offsetWidth), not from getBoundingClientRect,
        // which the stage's CSS scale changes (and which lags a resize behind). What follows the real screen is the number of pixels
        // drawn: sharp when the stage is shown larger or on a dense screen, at most 2x the stage.
        resize={{ offsetSize: true }}
        dpr={Math.min(MAX_RATIO, scale * (window.devicePixelRatio || 1))}
        onCreated={() => created.current?.()}
      >
        <Bridge src={props.labsrc ?? ''} runtime={runtime.current} />
        {props.children}
      </Canvas>
      <Overlay runtime={runtime.current} />
    </div>
    </SceneRuntimeContext.Provider>
  )
}

const reported = new Set<string>()

/** Live use only: drag to turn the model, wheel to move in and out, hover for a part's name, `0` to go back to the step's view. */
function attachPointer(canvas: HTMLCanvasElement, runtime: SceneRuntime): () => void {
  let drag: { x: number; y: number } | null = null
  let lastPick = 0
  const ndc = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))
  }
  let moved = 0
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    moved = 0
    drag = { x: e.clientX, y: e.clientY }
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
  }
  const move = (e: PointerEvent) => {
    const rig = runtime.rig
    if (!rig) return
    if (drag) {
      moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y)
      const o = rig.orbit
      o.yaw -= ((e.clientX - drag.x) / canvas.clientHeight) * Math.PI
      o.pitch += ((e.clientY - drag.y) / canvas.clientHeight) * Math.PI * 0.8
      drag = { x: e.clientX, y: e.clientY }
      runtime.hover = null
      return
    }
    const now = performance.now()
    if (now - lastPick < 50) return // ray-casting a full pack costs a few milliseconds: not on every pointer event
    lastPick = now
    const part = runtime.camera ? rig.pick(ndc(e), runtime.camera) : null
    runtime.hover = part ? { part, x: e.clientX, y: e.clientY } : null
    canvas.style.cursor = part ? 'pointer' : 'grab'
  }
  const up = (e: PointerEvent) => {
    drag = null
    canvas.releasePointerCapture?.(e.pointerId)
    canvas.style.cursor = 'grab'
  }
  const leave = () => { runtime.hover = null }
  // A drag ends with a click, which would advance the slide: swallow it.
  const click = (e: MouseEvent) => { if (moved > 4) { e.stopPropagation(); e.preventDefault(); moved = 0 } }
  const wheel = (e: WheelEvent) => {
    const rig = runtime.rig
    if (!rig) return
    e.preventDefault()
    rig.orbit.zoom = Math.min(1.8, Math.max(0.45, rig.orbit.zoom * Math.exp(e.deltaY * 0.001)))
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === '0' && !e.metaKey && !e.ctrlKey && !e.altKey) runtime.rig?.resetView()
  }
  canvas.style.cursor = 'grab'
  canvas.style.touchAction = 'none'
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('click', click, true)
  canvas.addEventListener('wheel', wheel, { passive: false })
  addEventListener('keydown', key)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointerleave', leave)
    canvas.removeEventListener('click', click, true)
    canvas.removeEventListener('wheel', wheel)
    removeEventListener('keydown', key)
  }
}

/** Inside the canvas: hook the scene up to the clock and to the probe. */
function Bridge(props: { src: string; runtime: SceneRuntime }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { runtime } = props
    const off = clock.addRenderer({
      draw: (ms) => {
        // Bring the rigs to their state at this time, then draw, then place the DOM that depends on the picture.
        // A fault in one scene is reported (once per message) and must not stop the clock for the whole deck.
        try {
          runtime.update(ms)
          get().advance(ms / 1000)
          runtime.after(ms)
        } catch (e) {
          const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)
          if (!reported.has(msg)) { reported.add(msg); console.error('3D scene draw failed:', msg) }
        }
      },
    })
    const unregister = registerScene(() => describe(get(), props.src, runtime))
    const live = clock.mode === 'live' ? attachPointer(get().gl.domElement, runtime) : () => {}
    return () => {
      off()
      unregister()
      live()
    }
  }, [get, props.src, props.runtime])
  return null
}

/** Camera and named objects with their on-screen boxes, in stage pixels. */
function describe(state: RootState, src: string, runtime: SceneRuntime): Omit<SceneInfo, 'ref'> {
  const stage = document.querySelector('[data-lab-slide]')!.getBoundingClientRect()
  const k = stage.width / 1920
  const canvas = state.gl.domElement.getBoundingClientRect()
  const toStage = (x: number, y: number) => ({ x: (x - stage.left) / k, y: (y - stage.top) / k })
  state.scene.updateMatrixWorld()
  state.camera.updateMatrixWorld()

  const parts: SceneInfo['parts'] = []
  state.scene.traverse((o: Object3D) => {
    if (!o.name) return
    const corners = cornersOf(new Box3().setFromObject(o)).map((v) => v.project(state.camera))
    const inFront = corners.every((v) => v.z < 1)
    let box: Box | null = null
    if (inFront) {
      const pts = corners.map((v) => toStage(canvas.left + ((v.x + 1) / 2) * canvas.width, canvas.top + ((1 - v.y) / 2) * canvas.height))
      const x0 = Math.min(...pts.map((p) => p.x))
      const y0 = Math.min(...pts.map((p) => p.y))
      box = { x: round(x0), y: round(y0), w: round(Math.max(...pts.map((p) => p.x)) - x0), h: round(Math.max(...pts.map((p) => p.y)) - y0) }
    }
    parts.push({ name: o.name, visible: o.visible, position: o.getWorldPosition(new Vector3()).toArray().map(round), box })
  })
  const origin = toStage(canvas.left, canvas.top)
  const rig = describeRig(runtime, state.camera as PerspectiveCamera, canvas, stage)
  if (rig) parts.length = 0
  return {
    ...(rig ?? {}),
    src,
    box: { x: round(origin.x), y: round(origin.y), w: round(canvas.width / k), h: round(canvas.height / k) },
    camera: { position: state.camera.position.toArray().map(round), fov: (state.camera as PerspectiveCamera).fov },
    parts: rig ? rig.parts : parts,
  }
}

function cornersOf(b: Box3): Vector3[] {
  const out: Vector3[] = []
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new Vector3(x, y, z))
  return out
}

const round = (n: number) => Math.round(n * 100) / 100
