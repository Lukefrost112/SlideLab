import { useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { clock } from '../core/clock.ts'
import { random } from '../core/random.ts'
import { useStep, useStepValue } from '../core/steps.ts'
import { roundedPath } from './blocks.ts'
import { rampColor } from './look/ramps.ts'
import type { Vec3 } from './rig/types.ts'
import type { RampSpec } from './look/ramps.ts'
import { useSceneRuntime } from './runtime.ts'
import { SETTINGS } from './quality.ts'
import type { Updater } from './runtime.ts'

export interface FlowPathProps {
  /** Corner points of the route, in the model's own coordinates. Bends are rounded. */
  path: Vec3[]
  /** Bend radius (default 0.03). */
  bend?: number
  /** The part the flow rides with when it moves (explode, move), and hides with. */
  follow?: string
  /** What is shown: moving particles, a coloured ribbon along the route, or both (default). */
  kind?: 'particles' | 'ribbon' | 'both'
  /** The value at each point of the route, from 0 (start) to 1 (end), turned into colour by `ramp` and `range`. Default: the position itself. */
  value?: (u: number) => number
  ramp?: RampSpec
  range?: [number, number]
  /** Speed at each point, relative (1 = the base speed). Narrow channels run faster: pass `(u) => 1 + u`. */
  speed?: (u: number) => number
  /** Particles per route (default 90). */
  count?: number
  /** Metres per second at speed 1 (default: the whole route in 5 s). */
  rate?: number
  /** Radius of a particle and half the width of the ribbon (default 0.006). */
  radius?: number
  /** Squash the flow up and down (1 = round, 0.2 = a flat band). For a channel that is wide and shallow. */
  flat?: number
  seed?: number
  at?: string
  until?: string
}

const SAMPLES = 240

/** Particles and a ribbon along a route, coloured by a value along it. A particle's place is a formula of the lab clock and its seed. */
export function FlowPath(props: FlowPathProps) {
  const runtime = useSceneRuntime()
  const scene = useThree((s) => s.scene)
  const get = useThree((s) => s.get)
  const step = useStep()
  const want = !props.at || (step.reached(props.at) && !(props.until && step.reached(props.until))) ? 1 : 0
  // Flow comes in late, when the camera is nearly there, and goes quickly.
  const alpha = useStepValue({ [step.id]: want }, { duration: want ? 0.6 : 0.16, get delay() { return want ? runtime.followDelay : 0 } })
  const geo = useMemo(() => buildRoute(props.path, props.bend ?? 0.03, props.speed ?? (() => 1)), [props.path, props.bend, props.speed])
  useEffect(() => {
    const r = props.radius ?? 0.006
    const ramp = props.ramp ?? 'coolant'
    const range = props.range ?? [0, 1]
    const value = props.value ?? ((u: number) => range[0] + u * (range[1] - range[0]))
    const colourAt = (u: number): Color => {
      const [R, G, B] = rampColor(ramp, (value(u) - range[0]) / (range[1] - range[0]))
      return new Color().setRGB(R / 255, G / 255, B / 255, 'srgb')
    }
    const group = new Group()
    group.userData.noShadow = true
    const kind = props.kind ?? 'both'
    const mats: MeshBasicMaterial[] = []
    if (kind !== 'particles') {
      const ribbon = ribbonMesh(geo, r * 0.55, colourAt, props.flat ?? 1)
      ribbon.renderOrder = 5 // after the parts it runs inside (they are transparent too, and would paint over it)
      mats.push(ribbon.material as MeshBasicMaterial)
      group.add(ribbon)
    }
    const count = kind === 'ribbon' ? 0 : (props.count ?? 90)
    const particles = new InstancedMesh(new SphereGeometry(r * 0.38, 16, 12), new MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false }), Math.max(1, count))
    particles.count = count
    particles.frustumCulled = false
    particles.renderOrder = 6
    mats.push(particles.material as MeshBasicMaterial)
    group.add(particles)
    const seed = props.seed ?? 1
    const rnd = random(seed)
    const phase = Array.from({ length: count }, (_, i) => (i + rnd()) / count)
    const lateral = Array.from({ length: count }, () => [rnd() * 2 - 1, rnd() * 2 - 1] as const)
    const rate = props.rate ?? geo.length / 5
    const period = geo.timeTotal(1) * (geo.length / rate) // seconds for one lap at the base speed
    scene.add(group)
    // Live use: the driver compiles the flow's shaders now, in its own threads, not in the middle of the first move that shows it.
    if (clock.mode === 'live' && !new URLSearchParams(location.search).has('nowarm')) {
      const { gl, camera } = get()
      void (gl as unknown as { compileAsync(s: unknown, c: unknown): Promise<unknown> }).compileAsync(scene, camera).catch(() => {})
    }
    const m = new Matrix4()
    const flatV = new Vector3(1, props.flat ?? 1, 1)
    const v = new Vector3()
    const update: Updater = (ms: number) => {
      const rig = props.follow ? runtime.rig : null
      const part = props.follow ? rig?.values(props.follow) : undefined
      // Still pictures have no fade: the flow is there or it is not, and what is drawn is the settled state.
      const raw = Math.min(1, alpha.current)
      const a = (SETTINGS[runtime.level].still ? (raw > 0.5 ? 1 : 0) : raw) * (props.follow && part ? part.show : 1)
      shownOn = raw > 0.5
      group.visible = a > 0.01
      if (!group.visible) return
      if (rig && part) group.position.set(...part.offset)
      for (const mt of mats) mt.opacity = a * (mt === mats[0] && kind !== 'particles' ? 0.55 : 1)
      for (let i = 0; i < count; i++) {
        const tau = (phase[i]! + ms / 1000 / period) % 1
        const u = geo.uAtTime(tau)
        geo.pointAt(u, v)
        v.x += lateral[i]![0] * r * 0.9
        v.z += lateral[i]![1] * r * 0.9
        particles.setMatrixAt(i, m.makeTranslation(v.x, v.y, v.z).scale(flatV))
        particles.setColorAt(i, colourAt(u))
      }
      particles.instanceMatrix.needsUpdate = true
      if (particles.instanceColor) particles.instanceColor.needsUpdate = true
    }
    let shownOn = false
    update.active = () => SETTINGS[runtime.level].still ? (alpha.current > 0.5) !== shownOn : alpha.current > 0.01 || group.visible
    runtime.forceDraw()
    runtime.updaters.add(update)
    return () => {
      runtime.updaters.delete(update)
      scene.remove(group)
      group.traverse((o) => { const me = o as Mesh; if (me.geometry) me.geometry.dispose() })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runtime, scene, get, geo, props.follow, props.kind, props.ramp, props.range?.join(','), props.count, props.rate, props.radius, props.flat, props.seed, props.value])
  return null
}

interface Route {
  length: number
  pointAt(u: number, out: Vector3): Vector3
  /** The share of the whole trip time spent by the time the particle is at u. */
  timeTotal(speedScale: number): number
  uAtTime(tau: number): number
  points: Vector3[]
}

/** A route as an arc-length table, with the time to get to each place worked out from the speed along it. */
function buildRoute(corners: Vec3[], bend: number, speed: (u: number) => number): Route {
  const dense = roundedPath(corners.map((c) => new Vector3(...c)), bend)
  const cum = [0]
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1]! + dense[i]!.distanceTo(dense[i - 1]!))
  const length = cum[cum.length - 1]!
  const pointAt = (u: number, out: Vector3) => {
    const d = Math.min(1, Math.max(0, u)) * length
    let lo = 0, hi = cum.length - 1
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cum[mid]! > d) hi = mid; else lo = mid }
    const f = (d - cum[lo]!) / Math.max(1e-9, cum[hi]! - cum[lo]!)
    return out.lerpVectors(dense[lo]!, dense[hi]!, f)
  }
  // time(u) = integral of 1 / speed
  const time = [0]
  for (let i = 1; i <= SAMPLES; i++) {
    const u0 = (i - 1) / SAMPLES, u1 = i / SAMPLES
    time.push(time[i - 1]! + (1 / Math.max(0.05, speed((u0 + u1) / 2))) / SAMPLES)
  }
  const total = time[SAMPLES]!
  return {
    length, points: dense, pointAt,
    timeTotal: () => total,
    uAtTime: (tau) => {
      const t = tau * total
      let lo = 0, hi = SAMPLES
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (time[mid]! > t) hi = mid; else lo = mid }
      return (lo + (t - time[lo]!) / Math.max(1e-9, time[hi]! - time[lo]!)) / SAMPLES
    },
  }
}

function ribbonMesh(route: Route, radius: number, colourAt: (u: number) => Color, flat: number): Mesh {
  const rings = Math.min(4000, Math.max(160, Math.ceil(route.length / 0.01))), radial = 12
  const pos: number[] = [], col: number[] = [], idx: number[] = []
  const p = new Vector3(), q = new Vector3(), t = new Vector3(), n = new Vector3(), b = new Vector3()
  let prevN = new Vector3(0, 1, 0)
  for (let i = 0; i <= rings; i++) {
    const u = i / rings
    route.pointAt(u, p)
    route.pointAt(Math.min(1, u + 0.002), q)
    t.copy(q).sub(route.pointAt(Math.max(0, u - 0.002), new Vector3())).normalize()
    n.copy(prevN).addScaledVector(t, -prevN.dot(t))
    if (n.lengthSq() < 1e-8) n.set(0, 1, 0)
    n.normalize()
    prevN = n.clone()
    b.crossVectors(t, n)
    const c = colourAt(u)
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2
      pos.push(p.x + (n.x * Math.cos(a) + b.x * Math.sin(a)) * radius, p.y + (n.y * Math.cos(a) + b.y * Math.sin(a)) * radius * flat, p.z + (n.z * Math.cos(a) + b.z * Math.sin(a)) * radius)
      col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < radial; k++) {
    const a = i * radial + k, b2 = i * radial + ((k + 1) % radial), c = (i + 1) * radial + ((k + 1) % radial), d = (i + 1) * radial + k
    idx.push(a, b2, c, a, c, d)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return new Mesh(g, new MeshBasicMaterial({ vertexColors: true, transparent: true, toneMapped: false, depthWrite: false, side: 2 }))
}
