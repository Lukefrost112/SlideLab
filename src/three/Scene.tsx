import type { FrameInsets } from './rig/types.ts'
import { Canvas, useThree } from '@react-three/fiber'
import type { RootState } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Box3, Vector2, Vector3 } from 'three'
import type { Object3D, PerspectiveCamera } from 'three'
import { trackAsset } from '../core/assets.ts'
import { clock } from '../core/clock.ts'
import { usePreview, useStageScale } from '../core/preview.ts'
import { registerScene } from '../core/scenes.ts'
import { describeRig } from './describe.ts'
import { Overlay } from './Overlay.tsx'
import { debugOn, forcedLevel, Governor, guessLevel, SETTINGS } from './quality.ts'
import { Progressive } from './progressive.ts'
import { CanvasBoundary, StandIn, StandInPicture } from './StandIn.tsx'
import { sceneView } from '../core/stills.ts'
import { webglAvailable } from './webgl.ts'
import type { Level } from './quality.ts'
import { SceneRuntime, SceneRuntimeContext, setLatestScene } from './runtime.ts'
import type { Box, SceneInfo } from '../core/types.ts'

const LIVE = () => clock.mode === 'live'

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
  // Live use may start cheaper and step down; every manual-clock path (inspect, export, tests) is `high` and never changes.
  const [level, setLevel] = useState<Level>(() => (LIVE() ? (forcedLevel() ?? guessLevel('', navigator.userAgent, navigator.hardwareConcurrency || 4, navigator.maxTouchPoints)) : 'high'))
  const antialias = useRef(level === 'high' || level === 'medium')
  runtime.current.level = level
  // Live use without a working WebGL: the picture of the step stands in for the model (docs/three.md). The lab's own clock never does this.
  const [failed, setFailed] = useState(false) // the canvas could not be made although the probe said it could
  const [lost, setLost] = useState(false) // the browser has taken the graphics context away; it may give it back
  const view = sceneView({ manual: !LIVE(), webgl: LIVE() ? webglAvailable() : true, failed, lost })
  const ready = useRef<Promise<void>>(null)
  useEffect(() => { if (failed) created.current?.() }, [failed]) // nothing is going to be drawn: nobody waits for the canvas
  // ready() must wait for the canvas to exist: it measures its container first, so it appears a frame or two late.
  if (!preview && !ready.current && view.canvas) {
    ready.current = new Promise<void>((r) => (created.current = r))
    trackAsset('3d scene', ready.current)
  }
  if (preview) return <div style={{ ...props.style, background: 'rgba(255,255,255,0.06)' }} />
  if (!view.canvas) return <StandIn style={props.style} />
  // The lab's own clock (inspect, export, video, stills) is for the real picture: with no WebGL it says so at once, and no still picture takes its place.
  if (!LIVE() && !webglAvailable()) throw new Error('This slide has a 3D scene and this browser has no WebGL. inspect, export, video and stills need it (a graphics card, or software drawing with --gpu off).')
  const camera = { position: props.camera?.position ?? [0, 0, 6], fov: props.camera?.fov ?? 45 }
  return (
    <SceneRuntimeContext.Provider value={runtime.current}>
    <div data-lab3d-scene="" data-lab3d-lost={lost ? '' : undefined} style={{ position: 'absolute', inset: 0, ...props.style }}>
      <CanvasBoundary live={LIVE()} onNoWebgl={() => setFailed(true)}>
      <Canvas
        frameloop="never"
        camera={camera}
        // The drawing buffer is kept (inspect and export read it, and a cross-fade starts from it). Smoothing of edges is chosen at the start: it cannot change later.
        gl={{ antialias: antialias.current, preserveDrawingBuffer: true, stencil: true, powerPreference: 'high-performance' }}
        // The canvas is laid out at stage size and R3F reads that size from the layout (offsetWidth), not from getBoundingClientRect,
        // which the stage's CSS scale changes (and which lags a resize behind). What follows the real screen is the number of pixels
        // drawn: sharp when the stage is shown larger or on a dense screen, at most 2x the stage.
        resize={{ offsetSize: true }}
        dpr={Math.min(SETTINGS[level].dpr, scale * (window.devicePixelRatio || 1))}
        onCreated={() => created.current?.()}
      >
        <Bridge src={props.labsrc ?? ''} runtime={runtime.current} onLevel={setLevel} onLost={setLost} />
        {props.children}
      </Canvas>
      </CanvasBoundary>
      <Overlay runtime={runtime.current} />
      {view.picture ? <StandInPicture /> : null}
      {debugOn() && LIVE() ? <pre data-lab3d-debug style={{ position: 'absolute', left: 8, bottom: 8, margin: 0, padding: '6px 10px', font: '14px/1.3 monospace', color: '#cfe', background: 'rgba(0,0,0,0.7)', pointerEvents: 'none', whiteSpace: 'pre' }} /> : null}
    </div>
    </SceneRuntimeContext.Provider>
  )
}

const reported = new Set<string>()

/**
 * Live use only: drag to turn the model, wheel to move in and out, hover for a part's name, Shift+click on a part to keep it and ghost the rest, `[` and `]` to scrub the last move back and forth, `0` to go back to the step's view.
 * Touch (decided so that the model never traps the page): one finger that starts ON the model turns it; one finger that starts anywhere
 * else is the deck's, so a sideways swipe steps the slide (sent as the arrow keys, which is what the deck listens to); two fingers
 * are left to the browser (pinch zooms the page). A tap steps like a click does. The mouse keeps drag-anywhere to turn the model.
 */
function attachPointer(canvas: HTMLCanvasElement, runtime: SceneRuntime): () => void {
  let drag: { x: number; y: number } | null = null
  let lastPick = 0
  const ndc = (e: PointerEvent | MouseEvent) => {
    const r = canvas.getBoundingClientRect()
    return new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))
  }
  let moved = 0
  let swipe: { x: number; y: number } | null = null
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return
    moved = 0
    swipe = null
    if (e.pointerType === 'touch') {
      const rig = runtime.rig
      const onModel = !!(rig && runtime.camera && rig.pick(ndc(e), runtime.camera))
      if (!onModel) { swipe = { x: e.clientX, y: e.clientY }; return }
    }
    drag = { x: e.clientX, y: e.clientY }
    try { canvas.setPointerCapture(e.pointerId) } catch { /* a pointer that is already gone */ }
    canvas.style.cursor = 'grabbing'
  }
  const move = (e: PointerEvent) => {
    const rig = runtime.rig
    if (!rig) return
    if (swipe) { moved = Math.abs(e.clientX - swipe.x) + Math.abs(e.clientY - swipe.y); return }
    if (e.pointerType === 'touch' && !drag) return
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
    if (swipe) {
      const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y
      swipe = null
      // The same size as the deck's own swipe (48 px, clearly more sideways than up or down).
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        moved = 99 // the click that follows must not step a second time
        dispatchEvent(new KeyboardEvent('keydown', { key: dx < 0 ? 'ArrowRight' : 'ArrowLeft', bubbles: true, cancelable: true }))
      }
    }
    drag = null
    canvas.releasePointerCapture?.(e.pointerId)
    canvas.style.cursor = 'grab'
  }
  const leave = () => { runtime.hover = null }
  // A drag ends with a click, which would advance the slide: swallow it.
  const click = (e: MouseEvent) => {
    if (moved > 4) { e.stopPropagation(); e.preventDefault(); moved = 0; return }
    // Shift + click on a part keeps that part and moves in on it; Shift + click on the same part, or on nothing, lets it go. A plain click steps the slide as always.
    const rig = runtime.rig
    if (e.shiftKey && rig && runtime.camera) {
      e.stopPropagation(); e.preventDefault()
      rig.focusPart(rig.pick(ndc(e), runtime.camera))
    }
  }
  const wheel = (e: WheelEvent) => {
    const rig = runtime.rig
    if (!rig) return
    e.preventDefault()
    rig.orbit.zoom = Math.min(1.8, Math.max(0.45, rig.orbit.zoom * Math.exp(e.deltaY * 0.001)))
  }
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '0') runtime.rig?.resetView()
    else if (e.key === '[') runtime.rig?.scrub(-0.04)
    else if (e.key === ']') runtime.rig?.scrub(0.04)
  }
  canvas.style.cursor = 'grab'
  canvas.style.touchAction = 'pinch-zoom' // one finger comes to us (to turn the model or to swipe), two fingers stay with the browser
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', leave)
  canvas.addEventListener('click', click, true)
  canvas.addEventListener('wheel', wheel, { passive: false })
  addEventListener('keydown', key)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', up)
    canvas.removeEventListener('pointerleave', leave)
    canvas.removeEventListener('click', click, true)
    canvas.removeEventListener('wheel', wheel)
    removeEventListener('keydown', key)
  }
}

/** Inside the canvas: hook the scene up to the clock and to the probe. */
function Bridge(props: { src: string; runtime: SceneRuntime; onLevel: (l: Level) => void; onLost: (lost: boolean) => void }) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { runtime } = props
    const live = LIVE()
    const state = get()
    const canvas = state.gl.domElement
    const debug = debugOn() && live
    const measureGpu = debugOn() && new URLSearchParams(location.search).get('gpu') === '1'
    const probe = new Uint8Array(4)
    // One counter for the whole frame, however many passes it has (shadows, caps, the id picture).
    state.gl.info.autoReset = false

    const forced = live ? forcedLevel() : null
    const setLevel = (l: Level) => {
      if (runtime.level === l) return
      runtime.level = l
      props.onLevel(l)
      for (const r of runtime.rigs) r.setQuality(l)
      runtime.forceDraw()
    }
    const governor = new Governor(runtime.level, forced !== null, setLevel)
    if (live && !forced) {
      const ext = state.gl.getContext().getExtension('WEBGL_debug_renderer_info')
      const name = ext ? String(state.gl.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL)) : ''
      const guess = guessLevel(name, navigator.userAgent, navigator.hardwareConcurrency || 4, navigator.maxTouchPoints)
      if (guess !== 'high' && runtime.level === 'high') { governor.level = guess; setLevel(guess) }
    }
    // Still pictures are drawn in slices (see progressive.ts) while the canvas is hidden; the old picture is kept on top and fades away.
    const progressive = new Progressive()
    const showCanvas = () => { canvas.style.transition = 'opacity 450ms ease-in-out'; canvas.style.opacity = '1' }
    const hideCanvas = () => { canvas.style.transition = 'none'; canvas.style.opacity = '0' }
    // A step change without a flight: the old picture is kept on top and fades away over the new state, which is drawn at once.
    if (live) runtime.swap = (apply) => {
      const host = canvas.parentElement
      let veil: HTMLCanvasElement | null = null
      if (host && !progressive.busy) { // half a picture is not worth keeping
        veil = document.createElement('canvas')
        veil.width = canvas.width
        veil.height = canvas.height
        veil.getContext('2d')?.drawImage(canvas, 0, 0)
        Object.assign(veil.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', transition: 'opacity 450ms ease-in-out', opacity: '1' })
        host.appendChild(veil)
      }
      apply()
      runtime.forceDraw()
      if (veil && SETTINGS[runtime.level].still) {
        // The answer to a key press comes at once, whatever the new picture costs: the old one fades out now, the new one fades in when it is whole.
        const v = veil
        requestAnimationFrame(() => { v.style.transition = 'opacity 300ms ease-out'; v.style.opacity = '0' })
        setTimeout(() => v.remove(), 450)
      } else pendingVeil = veil // fades once the card has really finished the new picture (see the draw below)
    }
    let pendingVeil: HTMLCanvasElement | null = null
    const fade = (v: HTMLCanvasElement) => {
      requestAnimationFrame(() => { v.style.opacity = '0' })
      setTimeout(() => v.remove(), 650)
    }

    let lastDrawn = -1
    const stats = runtime.stats
    /** `still` level: pose the scene once, then send the picture in slices over the next frames; show it when it is whole. */
    const drawStill = (ms: number, size: string, dom: boolean) => {
      if (runtime.needsDraw(size)) {
        const t0 = performance.now()
        state.gl.info.reset()
        guard(() => {
          runtime.update(ms)
          const real = state.gl.render
          state.gl.render = (() => {}) as typeof state.gl.render // the clock's own render step runs the scene's per-frame code; the drawing is ours
          try { get().advance(ms / 1000) } finally { state.gl.render = real }
          progressive.begin(state.scene, state.gl)
          hideCanvas()
          runtime.after(ms)
        })
        runtime.drawn(size)
        stats.ms = ms
        stats.update = performance.now() - t0
        stats.frames++
      } else if (!progressive.busy) {
        stats.skipped++
        if (dom) guard(() => runtime.after(ms))
        return
      }
      if (progressive.busy) {
        const t0 = performance.now()
        guard(() => {
          if (progressive.advance(state.gl, state.scene, state.camera, t0)) {
            runtime.after(ms)
            showCanvas()
            stats.calls = state.gl.info.render.calls
            stats.triangles = state.gl.info.render.triangles
          }
        })
        stats.main = performance.now() - t0
      }
    }
    // Live: the model comes in when its shaders are ready (the page, its text and its keys work before that) and fades in.
    let revealed = false
    if (live) canvas.style.opacity = '0'
    const draw = (ms: number) => {
      const size = `${canvas.width}x${canvas.height}`
      if (live) {
        if (runtime.hold > 0) return
        const dom = runtime.domChanged()
        if (SETTINGS[runtime.level].still) { drawStill(ms, size, dom); return }
        if (progressive.busy) { progressive.cancel(state.gl); showCanvas() } // the level changed under a picture
        if (!runtime.needsDraw(size)) {
          // A model at rest costs nothing: no update, no render, no id picture. Labels that are fading are DOM only.
          stats.skipped++
          if (dom) guard(() => runtime.after(ms))
          return
        }
      }
      const t0 = performance.now()
      state.gl.info.reset()
      let t1 = t0, t2 = t0
      guard(() => {
        runtime.update(ms) // bring the rigs to their state at this time, then draw, then place the DOM that depends on the picture
        t1 = performance.now()
        get().advance(ms / 1000)
        t2 = performance.now()
        runtime.after(ms)
      })
      if (measureGpu) { // `?debug=3d&gpu=1`: wait for the graphics card to finish, so that the time spent is the true cost of the frame
        const c = state.gl.getContext()
        c.readPixels(0, 0, 1, 1, c.RGBA, c.UNSIGNED_BYTE, probe)
      }
      const t3 = performance.now()
      runtime.drawn(size)
      if (live && !revealed) { revealed = true; showCanvas() }
      if (pendingVeil) { const v = pendingVeil; pendingVeil = null; whenGpuDone(state.gl.getContext(), () => fade(v)) }
      stats.frames++
      stats.ms = ms
      stats.calls = state.gl.info.render.calls
      stats.triangles = state.gl.info.render.triangles
      stats.update = t1 - t0; stats.main = t2 - t1; stats.after = t3 - t2; stats.total = t3 - t0
      stats.id = 0
      for (const r of runtime.rigs) { stats.id += r.idMs; r.idMs = 0 }
      if (lastDrawn >= 0) stats.gap = t0 - lastDrawn
      if (debug) { runtime.trace.push({ t: t0, gap: stats.gap, update: stats.update, main: stats.main, after: stats.after, id: stats.id, calls: stats.calls, tris: stats.triangles }); if (runtime.trace.length > 600) runtime.trace.shift() }
      lastDrawn = t0
      if (live) governor.tick(t0, runtime.moving())
      if (debug) {
        const el = canvas.parentElement?.querySelector('[data-lab3d-debug]')
        if (el) el.textContent = `level ${runtime.level}${forced ? ' (forced)' : ''}  dpr ${state.gl.getPixelRatio().toFixed(2)}\nframe ${stats.gap.toFixed(1)} ms  cpu ${stats.total.toFixed(1)} (update ${stats.update.toFixed(1)}, draw ${stats.main.toFixed(1)}, labels ${stats.after.toFixed(1)}, id ${stats.id.toFixed(1)})\n${stats.calls} calls  ${(stats.triangles / 1000).toFixed(0)}k triangles  drawn ${stats.frames}  skipped ${stats.skipped}`
      }
    }
    const off = clock.addRenderer({ draw })
    const unregister = registerScene(() => describe(get(), props.src, runtime))
    const detach = live ? attachPointer(canvas, runtime) : () => {}

    // The page can be covered, hidden or have its graphics context taken away: show the picture again when it comes back.
    // Live use: while it is away the still picture of the step covers the empty canvas (and the labels, which are placed with the live camera, are hidden).
    const lost = (e: Event) => { e.preventDefault(); if (live) props.onLost(true) }
    const restored = () => { if (live) props.onLost(false); for (const r of runtime.rigs) r.contextRestored(); runtime.forceDraw() }
    const visible = () => { if (document.visibilityState === 'visible') runtime.forceDraw() }
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    document.addEventListener('visibilitychange', visible)
    if (debugOn() || live) (window as unknown as { __lab3d?: SceneRuntime }).__lab3d = runtime
    setLatestScene(runtime)
    return () => {
      off()
      setLatestScene(null)
      unregister()
      detach()
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [get, props.src, props.runtime])
  return null
}

/** Calls `then` once the graphics card has finished what was sent so far, without waiting for it (a slow card must not block the page). */
function whenGpuDone(gl: WebGLRenderingContext | WebGL2RenderingContext, then: () => void): void {
  const g = gl as WebGL2RenderingContext
  if (typeof g.fenceSync !== 'function') { setTimeout(then, 250); return }
  const sync = g.fenceSync(g.SYNC_GPU_COMMANDS_COMPLETE, 0)
  g.flush()
  if (!sync) { setTimeout(then, 250); return }
  const t0 = performance.now()
  const poll = () => {
    const r = g.clientWaitSync(sync, 0, 0)
    if (r === g.ALREADY_SIGNALED || r === g.CONDITION_SATISFIED || r === g.WAIT_FAILED || performance.now() - t0 > 8000) { g.deleteSync(sync); then(); return }
    requestAnimationFrame(poll)
  }
  requestAnimationFrame(poll)
}

/** A fault in one scene is reported (once per message) and must not stop the clock for the whole deck. */
function guard(fn: () => void): void {
  try {
    fn()
  } catch (e) {
    const msg = e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)
    if (!reported.has(msg)) { reported.add(msg); console.error('3D scene draw failed:', msg) }
  }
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
    ...(runtime.rig ? { pick: (x: number, y: number) => pickAt(state, runtime, stage, canvas, x, y) } : {}),
  }
}

/** The part under a stage point (stage pixels, 1920 wide), found by casting a ray through the picture. */
function pickAt(state: RootState, runtime: SceneRuntime, stage: DOMRect, canvas: DOMRect, x: number, y: number): string | null {
  const rig = runtime.rig
  if (!rig) return null
  const k = stage.width / 1920
  const cx = stage.left + x * k, cy = stage.top + y * k
  if (cx < canvas.left || cx > canvas.right || cy < canvas.top || cy > canvas.bottom) return null
  const ndc = new Vector2(((cx - canvas.left) / canvas.width) * 2 - 1, -(((cy - canvas.top) / canvas.height) * 2 - 1))
  return rig.pick(ndc, state.camera as PerspectiveCamera)
}

function cornersOf(b: Box3): Vector3[] {
  const out: Vector3[] = []
  for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) out.push(new Vector3(x, y, z))
  return out
}

const round = (n: number) => Math.round(n * 100) / 100
