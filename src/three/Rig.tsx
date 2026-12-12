import { useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import type { Object3D, PerspectiveCamera } from 'three'
import { trackAsset } from '../core/assets.ts'
import { clock } from '../core/clock.ts'
import { useStep } from '../core/steps.ts'
import type { LightingName } from './look/lighting.ts'
import { LIGHTING_NAMES } from './look/lighting.ts'
import { loadModel } from './loaders.ts'
import { RigRuntime } from './rig/runtime.ts'
import type { RigDef } from './rig/types.ts'
import { useSceneRuntime } from './runtime.ts'

export type StateRef = string | string[]
export interface RigProps {
  rig: RigDef
  /** A GLB file. */
  src?: string
  /** Or a function that builds the model in code. */
  object?: () => Object3D
  /** The state to show: a name, a list that combines (later wins), or one of those per step id. */
  state: StateRef | Record<string, StateRef>
  /** Studio light: studio, workshop, dark-rim or blueprint. false: no lights of its own. Default studio. */
  lighting?: LightingName | false
  /** Soft contact shadow on the floor. Default true. */
  floor?: boolean
  /** Parts shade each other. Default true. */
  shadows?: boolean
  /** Display names for the hover tip, by part. */
  names?: Record<string, string>
}

const asList = (s: StateRef): string[] => (Array.isArray(s) ? s : [s])

/** Which state a step shows: the entry for that step, else the last earlier one listed. */
function pick(map: StateRef | Record<string, StateRef>, step: ReturnType<typeof useStep>): string[] {
  if (typeof map === 'string' || Array.isArray(map)) return asList(map)
  const keys = Object.keys(map)
  if (keys.length === 0) throw new Error('<Rig state={...}> is empty: give it at least one step')
  if (keys.includes(step.id)) return asList(map[step.id]!)
  let chosen = keys[0]!
  for (const k of keys) if (step.reached(k)) chosen = k
  return asList(map[chosen]!)
}

/** A model with named parts and named states. See docs/three.md. */
export function Rig(props: RigProps) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const runtime = useSceneRuntime()
  const step = useStep()
  if (props.lighting !== undefined && props.lighting !== false && !LIGHTING_NAMES.includes(props.lighting)) {
    throw new Error(`<Rig lighting="${props.lighting}">: allowed values are ${LIGHTING_NAMES.join(', ')} or false`)
  }
  const names = pick(props.state, step)
  const namesKey = names.join('+')
  const [root, setRoot] = useState<Object3D | null>(null)
  const current = useRef<RigRuntime | null>(null)
  // The model is built and the rig mounted a render or two after the canvas exists: the lab must wait for that before it takes a picture.
  const mounted = useRef<{ promise: Promise<void>; done: () => void } | null>(null)
  if (!mounted.current) {
    let done = () => {}
    const promise = new Promise<void>((r) => (done = r))
    mounted.current = { promise, done }
    trackAsset('3d model', promise)
  }
  const wanted = useRef(names)
  wanted.current = names

  // The model is built once per mount. A function written inline in the slide is a new function on every render (every step), and
  // building the model again would throw the move in progress away and cost seconds: so only the file counts, not the function's identity.
  const object = useRef(props.object)
  object.current = props.object
  const hasObject = !!props.object
  useEffect(() => {
    let alive = true
    if (object.current) {
      const t = performance.now()
      const built = object.current()
      runtime.load.build = performance.now() - t
      setRoot(built)
    } else if (props.src) {
      const p = loadModel(props.src)
      trackAsset(`model ${props.src}`, p)
      p.then((o) => alive && setRoot(o), () => mounted.current?.done())
    } else throw new Error('<Rig> needs src="model.glb" or object={() => model}')
    return () => { alive = false }
  }, [props.src, hasObject])

  useEffect(() => {
    if (!root) return
    const t0 = performance.now()
    const rt = new RigRuntime({
      def: props.rig, root, scene, camera, gl,
      lighting: props.lighting ?? 'studio', floor: props.floor ?? true, shadows: props.shadows ?? true,
      driveCamera: true, titles: props.names, frame: () => runtime.frame, level: runtime.level, swap: (a) => runtime.swap(a), onMove: (s) => { runtime.moveSeconds = s },
    })
    runtime.load.rig = performance.now() - t0 // studio light (environment map), shadow and floor, parts, caps
    rt.setState(wanted.current, true)
    runtime.camera = camera
    runtime.rigs.add(rt)
    current.current = rt
    runtime.forceDraw()
    mounted.current?.done()
    // Live use: the shaders are compiled by the driver's own threads before the first picture and before the first move, so that neither
    // stops the page (the text is readable and the keys work while the model is getting ready); then the label pictures of the other
    // states are prepared one at a time while nothing moves.
    let alive = true
    if (clock.mode === 'live' && !new URLSearchParams(location.search).has('nowarm')) { // `?nowarm=1` for comparing
      const t = performance.now()
      const w = rt.warm()
      runtime.hold++
      void w.first.then(() => { runtime.load.compile = performance.now() - t; runtime.hold--; runtime.forceDraw() })
      void w.rest.then(() => {
        runtime.load.compileAll = performance.now() - t
        const next = () => {
          if (!alive) return
          const r = rt.prefetch(runtime.labels.snapshot().map((sp) => ({ part: sp.part, hint: sp.point })))
          if (r !== 'done') setTimeout(next, r === 'did' ? 120 : 400)
        }
        setTimeout(next, 300)
      })
    }
    return () => {
      alive = false
      runtime.rigs.delete(rt)
      rt.dispose()
      current.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [root, props.rig, props.lighting, props.floor, props.shadows])

  useEffect(() => {
    current.current?.setState(names)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [namesKey])
  return null
}
