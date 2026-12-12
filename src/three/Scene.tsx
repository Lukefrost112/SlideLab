import { Canvas, useThree } from '@react-three/fiber'
import type { RootState } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Box3, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'
import { trackAsset } from '../core/assets.ts'
import { clock } from '../core/clock.ts'
import { usePreview, useStageScale } from '../core/preview.ts'
import { registerScene } from '../core/scenes.ts'
import type { Box, SceneInfo } from '../core/types.ts'

const MAX_RATIO = 2 // drawing-buffer pixels per stage pixel, at most

// A 3D canvas that draws only when the lab clock says so, which is what makes it seekable.

export interface SceneProps {
  children: ReactNode
  camera?: { position: [number, number, number]; fov?: number }
  style?: React.CSSProperties
  labsrc?: string // added by the dev transform: where this scene is used
}

export function Scene(props: SceneProps) {
  const preview = usePreview()
  const scale = useStageScale()
  const created = useRef<(() => void) | null>(null)
  const ready = useRef<Promise<void>>(null)
  // ready() must wait for the canvas to exist: it measures its container first, so it appears a frame or two late.
  if (!preview && !ready.current) {
    ready.current = new Promise<void>((r) => (created.current = r))
    trackAsset('3d scene', ready.current)
  }
  if (preview) return <div style={{ ...props.style, background: 'rgba(255,255,255,0.06)' }} />
  const camera = { position: props.camera?.position ?? [0, 0, 6], fov: props.camera?.fov ?? 45 }
  return (
    <div style={{ position: 'absolute', inset: 0, ...props.style }}>
      <Canvas
        frameloop="never"
        camera={camera}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        // The canvas is laid out at stage size and R3F reads that size from the layout (offsetWidth), not from getBoundingClientRect,
        // which the stage's CSS scale changes (and which lags a resize behind). What follows the real screen is the number of pixels
        // drawn: sharp when the stage is shown larger or on a dense screen, at most 2x the stage.
        resize={{ offsetSize: true }}
        dpr={Math.min(MAX_RATIO, scale * (window.devicePixelRatio || 1))}
        onCreated={() => created.current?.()}
      >
        <Bridge src={props.labsrc ?? ''} />
        {props.children}
      </Canvas>
    </div>
  )
}

/** Inside the canvas: hook the scene up to the clock and to the probe. */
function Bridge(props: { src: string }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const off = clock.addRenderer({ draw: (ms) => get().advance(ms / 1000) })
    const unregister = registerScene(() => describe(get(), props.src))
    return () => {
      off()
      unregister()
    }
  }, [get, props.src])
  return null
}

/** Camera and named objects with their on-screen boxes, in stage pixels. */
function describe(state: RootState, src: string): Omit<SceneInfo, 'ref'> {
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
  return {
    src,
    box: { x: round(origin.x), y: round(origin.y), w: round(canvas.width / k), h: round(canvas.height / k) },
    camera: { position: state.camera.position.toArray().map(round), fov: (state.camera as PerspectiveCamera).fov },
    parts,
  }
}

function cornersOf(b: Box3): Vector3[] {
  const out: Vector3[] = []
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new Vector3(x, y, z))
  return out
}

const round = (n: number) => Math.round(n * 100) / 100
