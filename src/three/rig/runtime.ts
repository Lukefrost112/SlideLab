import { gsap } from 'gsap'
import {
  Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, EdgesGeometry, Euler, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, MeshStandardMaterial, NearestFilter, PerspectiveCamera, Plane, Quaternion, Raycaster, Vector2, Vector3, WebGLRenderTarget,
} from 'three'
import { LinearSRGBColorSpace } from 'three'
import type { Camera, Material, Object3D, Scene, WebGLRenderer } from 'three'
import { Sections } from '../look/sections.ts'
import type { CapSource } from '../look/sections.ts'
import { applyHeat, applyParams, install, makeGlobals, makeMeshUniforms } from '../look/rigMaterial.ts'
import type { MeshUniforms, RigGlobals } from '../look/rigMaterial.ts'
import { Studio } from '../look/studio.ts'
import type { LightingName } from '../look/lighting.ts'
import { cameraPosition, cameraTarget, resolveState, unionBounds } from './resolve.ts'
import { clock } from '../../core/clock.ts'
import { prefersReducedMotion } from '../../core/motion.ts'
import { blendFrames, cameraDistance, cameraVector, moveSeconds } from './tween.ts'
import { SETTINGS } from '../quality.ts'
import type { Level } from '../quality.ts'
import type { Bounds, CameraFrame, Frame, FrameInsets, PartInfo, RigDef, Vec3 } from './types.ts'

// The live half of a rig: owns the model, applies resolved frames to it, draws the shadows and caps, drives the camera.
// Everything it draws is a function of (frame, clock time): there is no state that depends on how a frame was reached.

export interface RigRuntimeOptions {
  def: RigDef
  root: Object3D
  scene: Scene
  camera: PerspectiveCamera
  gl: WebGLRenderer
  lighting: LightingName | false
  floor: boolean
  shadows: boolean
  driveCamera: boolean
  titles?: Record<string, string>
  frame?: () => FrameInsets | undefined
  /** Live use: the level to start at. Left out, the rig is at `high` and never changes. */
  level?: Level
  /** `still` level: how a step change is shown (fade, then jump). */
  swap?: (apply: () => void) => void
  /** Told how long a move will take (seconds), so that what follows the camera (labels, flow) can wait for it. */
  onMove?: (seconds: number) => void
}

interface PartRT { name: string; nodes: Object3D[]; family?: string; suffix?: string; info: PartInfo }
interface NodeRT { node: Object3D; parts: PartRT[]; pos: Vector3; quat: Quaternion; scale: Vector3 }
interface MeshRT { mesh: Mesh; uniforms: MeshUniforms; contrib: PartRT[]; edges: LineSegments | null; edgesTried: boolean; materials: Material[]; physical: Material[]; lite?: Material[]; highGeometry?: BufferGeometry; edgeMat?: LineBasicMaterial }

const wildcard = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '(.*)')}$`)
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true })

export class RigRuntime {
  readonly def: RigDef
  readonly parts: PartRT[] = []
  readonly restBounds: Bounds
  readonly orbit = { yaw: 0, pitch: 0, zoom: 1 }
  readonly globals: RigGlobals
  private nodes: NodeRT[] = []
  private meshes: MeshRT[] = []
  private byName = new Map<string, PartRT>()
  private opts: RigRuntimeOptions
  private from: Frame
  private to: Frame
  private prog = { p: 1 }
  /** Live use: the move is advanced here with a capped time step (a slow frame must not make it jump); manual clocks use a tween instead. */
  private live: { elapsed: number; duration: number } | null = null
  private slope = 0
  private prevCam: { v: number[]; ms: number } | null = null
  private camVel: number[] | null = null
  private camVelAt = 0
  private tween: gsap.core.Tween | null = null
  private liveFocus: string | null = null
  /** A scrubbed move: the progress is where the presenter left it, nothing advances it. */
  private held = false
  private held$ = { p: -1, frame: null as Frame | null }
  private names: string[] = []
  private lastFrame: Frame | null = null
  private lastOrbit = ''
  private lastAspect = 0
  private studio: Studio | null = null
  private sections: Sections | null = null
  private guides: LineSegments
  private cutPlane = new Plane(new Vector3(0, -1, 0), 1e6)
  private farPlane = new Plane(new Vector3(0, -1, 0), 1e6)
  private rest: Bounds
  private shown: CameraFrame
  readonly raycaster = new Raycaster()
  private lastMs = 0
  level: Level = 'high'
  private lodWas = false
  /** Time spent drawing the off-screen id picture since it was last read (ms). */
  idMs = 0
  private idTarget: WebGLRenderTarget | null = null
  private idMats = new Map<number, MeshBasicMaterial>()
  private anchors = new Map<string, Vec3 | null>()
  private outlines = new Map<string, Float32Array>()

  constructor(opts: RigRuntimeOptions) {
    this.opts = opts
    this.def = opts.def
    opts.scene.add(opts.root)
    opts.root.updateMatrixWorld(true)
    this.indexParts(opts.root)
    this.restBounds = unionBounds(this.parts.filter((p) => !p.family).map((p) => p.info.bounds))
    this.rest = this.restBounds
    this.globals = makeGlobals({ cut: this.cutPlane, far: this.farPlane }, '#8ea2bd', '#33496b')
    this.prepareMeshes(opts.root)
    const box = new Box3(new Vector3(...this.rest.min), new Vector3(...this.rest.max))
    if (opts.lighting !== false) this.studio = new Studio(opts.gl, opts.scene, box, { lighting: opts.lighting, floor: opts.floor, shadows: opts.shadows })
    const sources: CapSource[] = []
    for (const r of this.meshes) {
      const solid = r.materials.every((m) => m.userData.solid !== false) && r.mesh.userData.solid !== false
      if (solid) sources.push({ mesh: r.mesh, cap: String(r.materials[0]!.userData.cap ?? '#cfd3da') })
    }
    const radius = new Vector3(...this.rest.max).distanceTo(new Vector3(...this.rest.min))
    this.sections = new Sections(opts.scene, sources, this.cutPlane, radius * 3, (m) => {
      const u = makeMeshUniforms()
      u.uHeatMix.value = 0.62 // the layers still show through the colour
      install(m, this.globals, u)
    })
    opts.gl.localClippingEnabled = true
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.parts.length * 6), 3))
    this.guides = new LineSegments(g, new LineBasicMaterial({ color: new Color('#6f7f96'), transparent: true, opacity: 0, depthWrite: false }))
    this.guides.frustumCulled = false
    this.guides.visible = false
    this.guides.renderOrder = 5
    opts.scene.add(this.guides)
    const first = resolveState({ rig: this.def, states: [Object.keys(this.def.states)[0]!], parts: this.infos(), aspect: 16 / 9 })
    this.from = this.to = first
    this.shown = first.camera
    if (opts.level && opts.level !== 'high') this.setQuality(opts.level)
  }

  private infos(): PartInfo[] {
    return this.parts.map((p) => p.info)
  }

  // ---- finding the parts ----

  private indexParts(root: Object3D): void {
    const named: Object3D[] = []
    root.traverse((o) => { if (o.name) named.push(o) })
    const find = (pattern: string) => {
      const re = wildcard(pattern)
      const hits = named.filter((o) => re.test(o.name))
      return hits.map((o) => ({ node: o, suffix: re.exec(o.name)?.[1] ?? '' }))
    }
    for (const [name, spec] of Object.entries(this.def.parts)) {
      if (typeof spec === 'object' && !Array.isArray(spec)) {
        const hits = find(spec.each).sort((a, b) => natural(a.suffix, b.suffix))
        if (hits.length === 0) throw new Error(`Rig part "${name}": no node matches "${spec.each}". Nodes: ${named.slice(0, 40).map((o) => o.name).join(', ')}`)
        this.addPart(name, hits.map((h) => h.node))
        for (const h of hits) this.addPart(`${name}.${h.suffix}`, [h.node], name, h.suffix)
      } else {
        const patterns = Array.isArray(spec) ? spec : [spec]
        const nodes = patterns.flatMap((p) => find(p).map((h) => h.node))
        if (nodes.length === 0) throw new Error(`Rig part "${name}": no node matches ${patterns.map((p) => `"${p}"`).join(' or ')}. Nodes: ${named.slice(0, 40).map((o) => o.name).join(', ')}`)
        this.addPart(name, [...new Set(nodes)])
      }
    }
    // The nearest ancestor part: for a member of a family, the member of the ancestor family with the same number.
    const partsOf = new Map<Object3D, PartRT[]>()
    for (const p of this.parts) for (const n of p.nodes) partsOf.set(n, [...(partsOf.get(n) ?? []), p])
    for (const p of this.parts) {
      const first = p.nodes[0]!
      let found: PartRT | undefined
      for (let a = first.parent; a && !found; a = a.parent) {
        const cands = partsOf.get(a)
        if (!cands) continue
        found = (p.family ? cands.find((c) => c.family && c.suffix === p.suffix) : undefined) ?? cands.find((c) => !c.family) ?? cands[0]
      }
      p.info.parent = found && found !== p ? found.name : null
    }
    for (const [node, parts] of partsOf) this.nodes.push({ node, parts, pos: node.position.clone(), quat: node.quaternion.clone(), scale: node.scale.clone() })
  }

  private addPart(name: string, nodes: Object3D[], family?: string, suffix?: string): void {
    const boxes = nodes.map((n) => new Box3().setFromObject(n))
    const b = boxes.reduce((a, c) => a.union(c), new Box3())
    const p: PartRT = {
      name, nodes, family, suffix,
      info: { name, bounds: { min: b.min.toArray() as Vec3, max: b.max.toArray() as Vec3 }, parent: null, family },
    }
    this.parts.push(p)
    this.byName.set(name, p)
  }

  // ---- meshes ----

  private prepareMeshes(root: Object3D): void {
    const partsOf = new Map<Object3D, PartRT[]>()
    for (const p of this.parts) for (const n of p.nodes) partsOf.set(n, [...(partsOf.get(n) ?? []), p])
    root.traverse((o) => {
      const mesh = o as Mesh
      if (!mesh.isMesh) return
      const uniforms = makeMeshUniforms()
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
        const c = m.clone()
        if (m.userData.rigShader) c.userData.rigShader = m.userData.rigShader // clone() copies userData through JSON, which drops functions
        return c
      })
      for (const m of mats) install(m, this.globals, uniforms)
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0]!
      mesh.castShadow = true
      mesh.receiveShadow = true
      const contrib: PartRT[] = []
      for (let a: Object3D | null = mesh; a; a = a.parent) contrib.push(...(partsOf.get(a) ?? []))
      this.meshes.push({ mesh, uniforms, contrib, edges: null, edgesTried: false, materials: mats, physical: mats })
    })
  }

  private makeEdges(r: MeshRT): void {
    r.edgesTried = true
    const g = r.mesh.geometry
    if (r.mesh instanceof InstancedMesh || (g.index ? g.index.count : g.attributes.position!.count) > 12000) return
    const mat = new LineBasicMaterial({ color: this.globals.uGhostRim.value.clone(), transparent: true, opacity: 0, depthWrite: false })
    mat.clippingPlanes = [this.farPlane]
    const lines = new LineSegments(new EdgesGeometry(g, 32), mat)
    lines.renderOrder = 6
    lines.visible = false
    r.mesh.add(lines)
    r.edges = lines
    r.edgeMat = mat
  }

  // ---- quality ----

  /** Live use only. Cheaper shadows, materials and geometry for a slower machine; the picture stays the same kind of picture. */
  setQuality(level: Level): void {
    const s = SETTINGS[level]
    this.level = level
    this.studio?.setQuality(s)
    for (const r of this.meshes) {
      const want = s.lite ? this.liteOf(r) : r.physical
      if (r.materials !== want) {
        r.materials = want
        r.mesh.material = Array.isArray(r.mesh.material) ? want : want[0]!
      }
    }
    this.lastFrame = null // every per-mesh value is applied again on the next update
  }

  /** A mesh that has a cheaper geometry for when it is small on screen (`userData.lod = { far, size }`, size in metres). */
  private applyLod(): void {
    const set = SETTINGS[this.level]
    const cam = this.opts.camera
    const focal = this.opts.gl.getSize(sizeOut).y / (2 * Math.tan((cam.fov * Math.PI) / 360))
    for (const r of this.meshes) {
      const lod = r.mesh.userData.lod as { far: BufferGeometry; far2?: BufferGeometry; size: number } | undefined
      if (!lod) continue
      r.highGeometry ??= r.mesh.geometry
      let want = r.highGeometry
      if (set.lodPx > 0) {
        const c = r.mesh.getWorldPosition(worldOut)
        const size = (lod.size * focal) / Math.max(0.01, c.distanceTo(cam.position))
        if (size < set.lodPx2 && lod.far2) want = lod.far2
        else if (size < set.lodPx) want = lod.far
      }
      if (r.mesh.geometry !== want) setGeometry(r.mesh, want)
    }
  }

  private liteOf(r: MeshRT): Material[] {
    r.lite ??= r.physical.map((m) => {
      const l = new MeshStandardMaterial()
      l.copy(m as MeshStandardMaterial)
      l.userData = { ...m.userData }
      install(l, this.globals, r.uniforms)
      return l
    })
    return r.lite
  }

  /** The graphics context came back after being lost: what lived only on the GPU has to be made again. */
  contextRestored(): void {
    this.studio?.rebuild()
    this.idTarget = null
    this.idMats.clear()
    this.lastFrame = null
  }

  // ---- states ----

  /** The state names that are showing (or heading to). */
  get state(): string[] {
    return this.names
  }

  private resolve(names: string[]): Frame {
    const fov = this.opts.camera.fov
    const frame = this.opts.frame?.()
    if (this.liveFocus) {
      // A part the presenter clicked on: one more state on top of the step's, that keeps this part and ghosts the rest and moves in on it.
      const key = '\u0000focus'
      const rig = { ...this.def, states: { ...this.def.states, [key]: { focus: [this.liveFocus], camera: { fit: [this.liveFocus], margin: 1.5 } } } }
      return resolveState({ rig, states: [...names, key], parts: this.infos(), aspect: this.aspect(), fov, frame })
    }
    return resolveState({ rig: this.def, states: names, parts: this.infos(), aspect: this.aspect(), fov, frame })
  }

  private aspect(): number {
    const d = this.opts.gl.domElement
    return d.width > 0 && d.height > 0 ? d.width / d.height : 16 / 9
  }

  /** Go to a state: at once (`immediate`: how a slide is mounted) or by a move that the lab clock drives. */
  setState(names: string[], immediate = false, force = false): void {
    const same = names.length === this.names.length && names.every((n, i) => n === this.names[i])
    if (same && this.lastFrame && !force) return
    if (!same) this.liveFocus = null // a step of the deck is a new picture: the part that was clicked on is let go
    this.held = false
    // Less motion (the viewer asked, or the machine cannot keep up): no flight, the picture cross-fades to the next state in place.
    if (!immediate && this.lastFrame && (prefersReducedMotion() || SETTINGS[this.level].still) && this.opts.swap) {
      this.names = names
      this.opts.onMove?.(0.25)
      this.opts.swap(() => this.setState(names, true, true))
      return
    }
    this.names = names
    this.lastAspect = this.aspect()
    const target = this.resolve(names)
    this.tween?.kill()
    this.tween = null
    this.live = null
    if (immediate || !this.lastFrame) {
      this.from = this.to = target
      this.prog.p = 1
      this.orbit.yaw = this.orbit.pitch = 0
      this.orbit.zoom = 1
      return
    }
    // Start from what is on screen now, including where the presenter has turned the camera.
    const now = this.current()
    const cam = { ...this.shown }
    this.from = { ...now, camera: cam }
    this.orbit.yaw = this.orbit.pitch = 0
    this.orbit.zoom = 1
    this.to = target
    this.startMove(this.def.duration ?? moveSeconds(this.from, target, this.rest), true)
  }

  /** Start the move from `from` to `to`. A camera that is already moving carries its speed into the new move. */
  private startMove(seconds: number, carry: boolean): void {
    const size = this.sizeOf()
    this.slope = 0
    if (carry && this.camVel && this.lastMs - this.camVelAt < 100) {
      const a = cameraVector(this.from.camera, size), b = cameraVector(this.to.camera, size)
      let dot = 0, len = 0
      for (let i = 0; i < a.length; i++) { const d = i === 0 ? wrapPi(b[i]! - a[i]!) : b[i]! - a[i]!; dot += d * this.camVel[i]!; len += d * d }
      if (len > 1e-9) this.slope = Math.max(0, (dot / len) * seconds) // only the part of the speed that points to the new place
    }
    this.camVel = null
    this.prog.p = 0
    this.held = false
    this.tween?.kill()
    this.tween = null
    this.opts.onMove?.(seconds)
    if (clock.mode === 'live') this.live = { elapsed: 0, duration: seconds }
    else this.tween = gsap.to(this.prog, { p: 1, duration: seconds, ease: 'none' })
  }

  /**
   * Live use: the presenter clicked on a part (or on nothing: `null`). The step's picture stays, but this part is kept, the rest ghosted and the
   * camera moves in on it. The next step, a click on nothing or on the same part, and `resetView` let it go.
   */
  focusPart(part: string | null): void {
    const next = part === this.liveFocus ? null : part
    if (next === this.liveFocus || this.names.length === 0) return
    if (next !== null && !this.byName.has(next)) return
    this.liveFocus = next
    this.setState([...this.names], false, true)
  }

  /** The part that was clicked on, if any. */
  get focused(): string | null { return this.liveFocus }

  /**
   * Live use: move the picture a little along the way between the previous step and this one (`delta` of the whole way, negative is back), and
   * hold it there. Only has a way to go after a move, and not after a deck is opened on a step.
   */
  scrub(delta: number): void {
    if (this.from === this.to) return
    this.live = null
    this.tween?.kill()
    this.tween = null
    this.held = true
    this.prog.p = Math.min(1, Math.max(0, this.prog.p + delta))
    if (this.prog.p >= 1) this.held = false
  }

  /** Bring the camera back to where the state puts it (and let go of a clicked part). */
  resetView(): void {
    if (this.liveFocus) { this.liveFocus = null; this.setState([...this.names], false, true); return }
    const from = { ...this.current(), camera: { ...this.shown } }
    this.orbit.yaw = this.orbit.pitch = 0
    this.orbit.zoom = 1
    this.from = from
    this.startMove(Math.min(2.2, Math.max(1.2, 0.6 + cameraDistance(from.camera, this.to.camera).angle)), true)
  }

  /** The part of the picture the model is framed in right now (the target state's, else the Scene's). */
  insets(): FrameInsets | undefined {
    return this.to.frame ?? this.opts.frame?.()
  }

  /** The frame for the current progress. */
  private current(): Frame {
    if (this.prog.p >= 1) return this.to
    if (this.held && this.held$.frame && this.held$.p === this.prog.p) return this.held$.frame
    if (this.held) {
      const frame = blendFrames(this.from, this.to, this.prog.p, { bounds: this.rest, cameraSlope: 0, aspect: this.lastAspect || this.aspect() })
      this.held$ = { p: this.prog.p, frame }
      return frame
    }
    return blendFrames(this.from, this.to, this.prog.p, { bounds: this.rest, cameraSlope: this.slope, aspect: this.lastAspect || this.aspect() })
  }

  // ---- drawing ----

  /** Would `update` change anything? False for a model at rest. */
  needsUpdate(): boolean {
    if (!this.lastFrame || (this.prog.p < 1 && !this.held) || (this.held && (this.held$.p !== this.prog.p || this.held$.frame !== this.lastFrame)) || (!this.held && this.prog.p >= 1 && this.to !== this.lastFrame)) return true
    if (`${this.orbit.yaw},${this.orbit.pitch},${this.orbit.zoom}` !== this.lastOrbit) return true
    if (Math.abs(this.aspect() - this.lastAspect) > 1e-3) return true
    if (this.studio?.dirty) return true
    return Object.values(this.lastFrame.parts).some((p) => p.spin.rpm !== 0)
  }

  /** A move is going on (a tween or a spin), as opposed to a model that is only being redrawn. */
  moving(): boolean {
    return (this.prog.p < 1 && !this.held) || this.live !== null || (!!this.lastFrame && Object.values(this.lastFrame.parts).some((p) => p.spin.rpm !== 0))
  }

  /** Bring the scene to the state it has at clock time `ms`. Called before every render. */
  update(ms: number): void {
    const dt = ms - this.lastMs
    this.lastMs = ms
    if (this.live) {
      // At most 40 ms per frame: after a slow frame the move goes on from where it was instead of jumping ahead.
      this.live.elapsed += Math.min(40, Math.max(0, dt))
      this.prog.p = Math.min(1, this.live.elapsed / (this.live.duration * 1000))
      if (this.prog.p >= 1) this.live = null
    }
    const aspect = this.aspect()
    if (Math.abs(aspect - this.lastAspect) > 1e-3 && this.names.length > 0) {
      // The picture changed shape: framing that came from a fit has to be worked out again.
      this.lastAspect = aspect
      const t = this.resolve(this.names)
      if (this.prog.p >= 1) { this.to = this.from = t } else this.to = t
      this.lastFrame = null
    }
    const frame = this.current()
    const orbitKey = `${this.orbit.yaw},${this.orbit.pitch},${this.orbit.zoom}`
    const spinning = Object.values(frame.parts).some((p) => p.spin.rpm !== 0)
    const changed = frame !== this.lastFrame
    if (changed || spinning) this.applyParts(frame, ms)
    if (changed) this.applyLook(frame)
    if (changed || orbitKey !== this.lastOrbit) this.applyCamera(frame)
    this.lastFrame = frame
    this.lastOrbit = orbitKey
    if (changed || spinning) this.studio?.invalidate()
    this.studio?.prepare(this.moving(), performance.now(), () => {
      const out: Object3D[] = [this.guides, ...this.meshes.flatMap((m) => (m.edges ? [m.edges] : []))]
      this.opts.scene.traverse((o) => { if (o.userData.noShadow) out.push(o) })
      return out
    })
  }

  private applyParts(frame: Frame, ms: number): void {
    const q = new Quaternion(), e = new Euler(), spinQ = new Quaternion()
    for (const n of this.nodes) {
      const pos = n.pos.clone()
      e.set(0, 0, 0)
      let sx = 1
      const spin = new Vector3()
      let spinRpm = 0
      for (const p of n.parts) {
        const v = frame.parts[p.name]
        if (!v) continue
        pos.x += v.offset[0]; pos.y += v.offset[1]; pos.z += v.offset[2]
        e.x += v.turn[0]; e.y += v.turn[1]; e.z += v.turn[2]
        sx *= v.scale
        if (v.spin.rpm) { spinRpm += v.spin.rpm; spin.set(v.spin.axis === 'x' ? 1 : 0, v.spin.axis === 'y' ? 1 : 0, v.spin.axis === 'z' ? 1 : 0) }
      }
      n.node.position.copy(pos)
      n.node.quaternion.copy(n.quat).multiply(q.setFromEuler(e))
      if (spinRpm) n.node.quaternion.multiply(spinQ.setFromAxisAngle(spin, ((spinRpm * 2 * Math.PI) / 60) * (ms / 1000)))
      n.node.scale.copy(n.scale).multiplyScalar(sx)
    }
    // Per-mesh values: what every part that contains the mesh asks for.
    const sectionOn = new Map<Mesh, boolean>()
    let order = 0
    for (const r of this.meshes) {
      order++
      let show = 1, ghost = 0, heat = NaN, cut = 1
      for (const p of r.contrib) {
        const v = frame.parts[p.name]
        if (!v) continue
        show *= v.show
        ghost = Math.max(ghost, v.ghost)
        if (!Number.isNaN(v.heat)) heat = v.heat
        cut = Math.min(cut, v.cut)
      }
      r.uniforms.uShow.value = show
      r.uniforms.uGhost.value = ghost
      r.uniforms.uPartHeat.value = Number.isNaN(heat) ? -1e4 : heat
      const ghosted = ghost > 0.02 || show < 0.99
      r.mesh.visible = show > 0.004
      // A fixed order among the see-through parts (never by distance): they must not swap places as the camera turns.
      r.mesh.renderOrder = ghosted ? 10 + order * 0.001 : 0
      r.mesh.castShadow = ghost < 0.3 && show > 0.9
      for (const m of r.materials) {
        m.depthWrite = !ghosted && m.userData.solid !== false
        m.clippingPlanes = [cut > 0.5 && frame.cut.active ? this.cutPlane : this.farPlane]
      }
      if (ghost > 0.02 && !r.edgesTried) this.makeEdges(r)
      if (r.edges) {
        r.edges.visible = ghost > 0.02 && show > 0.01
        if (r.edgeMat) {
          r.edgeMat.opacity = Math.min(1, ghost * show * 1.1)
          r.edgeMat.clippingPlanes = [cut > 0.5 && frame.cut.active ? this.cutPlane : this.farPlane]
        }
      }
      sectionOn.set(r.mesh, cut > 0.5 && !ghosted && show > 0.99)
    }
    this.sections?.update(frame.cut, (m) => sectionOn.get(m) ?? false)
    this.updateGuides(frame)
  }

  private updateGuides(frame: Frame): void {
    const pos = this.guides.geometry.attributes.position as BufferAttribute
    let n = 0
    for (const p of this.parts) {
      if (p.family) continue
      const v = frame.parts[p.name]!
      if (v.show < 0.5 || Math.hypot(...v.offset) < 1e-4) continue
      const b = p.info.bounds
      const c: Vec3 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2]
      pos.setXYZ(n++, c[0], c[1], c[2])
      pos.setXYZ(n++, c[0] + v.offset[0], c[1] + v.offset[1], c[2] + v.offset[2])
    }
    pos.needsUpdate = true
    this.guides.geometry.setDrawRange(0, n)
    this.guides.visible = n > 0 && frame.guides > 0.01
    ;(this.guides.material as LineBasicMaterial).opacity = Math.min(1, frame.guides) * 0.55
  }

  private applyLook(frame: Frame): void {
    applyHeat(this.globals, frame.heat, frame.heat.ramp, (n) => getComputedStyle(this.opts.gl.domElement).getPropertyValue(n))
    applyParams(this.globals, frame.params)
    if (frame.cut.active) {
      const n = new Vector3(...frame.cut.normal)
      this.cutPlane.normal.copy(n).negate()
      this.cutPlane.constant = frame.cut.at
    }
  }

  private applyCamera(frame: Frame): void {
    const cam = { ...frame.camera }
    const o = this.orbit
    cam.yaw += o.yaw
    cam.pitch = Math.max(-1.35, Math.min(1.45, cam.pitch + o.pitch))
    cam.dist *= o.zoom
    this.shown = cam
    this.trackSpeed(cam)
    if (!this.opts.driveCamera) return
    poseCamera(this.opts.camera, cam)
    this.opts.camera.updateMatrixWorld()
    if (SETTINGS[this.level].lodPx > 0 || this.lodWas) this.applyLod()
    this.lodWas = SETTINGS[this.level].lodPx > 0
  }

  /** The camera's speed from the last two frames, for carrying it over into the next move. */
  private trackSpeed(cam: CameraFrame): void {
    const v = cameraVector(cam, this.sizeOf())
    const prev = this.prevCam
    this.prevCam = { v, ms: this.lastMs }
    const dt = prev ? (this.lastMs - prev.ms) / 1000 : 0
    if (!prev || dt <= 0 || dt > 0.1) { this.camVel = null; return }
    this.camVel = v.map((x, i) => (i === 0 ? wrapPi(x - prev.v[i]!) : x - prev.v[i]!) / dt)
    this.camVelAt = this.lastMs
  }

  private sizeOf(): number {
    return Math.hypot(this.rest.max[0] - this.rest.min[0], this.rest.max[1] - this.rest.min[1], this.rest.max[2] - this.rest.min[2]) || 1
  }

  // ---- reading ----

  /** World-space centre of a part right now (rest centre plus its move). */
  anchor(part: string, at: Vec3 = [0, 1, 0], point?: Vec3): Vector3 | null {
    const p = this.byName.get(part)
    const v = (this.lastFrame ?? this.to).parts[part]
    if (!p || !v) return null
    if (point) return new Vector3(point[0] + v.offset[0], point[1] + v.offset[1], point[2] + v.offset[2])
    const b = p.info.bounds
    return new Vector3(
      (b.min[0] + b.max[0]) / 2 + (at[0] * (b.max[0] - b.min[0])) / 2 + v.offset[0],
      (b.min[1] + b.max[1]) / 2 + (at[1] * (b.max[1] - b.min[1])) / 2 + v.offset[1],
      (b.min[2] + b.max[2]) / 2 + (at[2] * (b.max[2] - b.min[2])) / 2 + v.offset[2],
    )
  }

  values(part: string) {
    return (this.lastFrame ?? this.to).parts[part]
  }
  get frame(): Frame {
    return this.lastFrame ?? this.to
  }
  hasPart(name: string): boolean {
    return this.byName.has(name)
  }

  /** Bounding box of everything that is showing, as seen right now: used to keep labels clear of the model. */
  shownBounds(): Box3 {
    const out = new Box3()
    const f = this.frame
    for (const p of this.parts) {
      if (p.family) continue
      const v = f.parts[p.name]!
      if (v.show < 0.05 || p.info.parent) continue
      const b = new Box3(new Vector3(...p.info.bounds.min), new Vector3(...p.info.bounds.max)).translate(new Vector3(...v.offset))
      out.union(b)
    }
    return out
  }

  /** What is under a point of the picture (normalised device coordinates): the part's friendly name. */
  pick(ndc: Vector2, camera: PerspectiveCamera): string | null {
    this.raycaster.setFromCamera(ndc, camera)
    const hits = this.raycaster.intersectObjects(this.meshes.filter((m) => m.mesh.visible && m.uniforms.uShow.value > 0.5).map((m) => m.mesh), false)
    for (const h of hits) {
      const r = this.meshes.find((m) => m.mesh === h.object)
      if (r && r.uniforms.uGhost.value < 0.5) {
        const p = r.contrib.find((c) => !c.family) ?? r.contrib[0]
        if (p) return p.name
      }
    }
    return null
  }

  // ---- getting ready before the first move ----

  /**
   * Start compiling the shaders every state will need, without stopping the page: each state is posed for an instant, the card is told to
   * compile what that pose uses (`compileAsync` hands the work to the driver's own threads), and the scene goes straight back. The first
   * element is for the state on screen, so a picture can wait for it; the others are for the states the presenter will step to. The programs
   * that the label picture uses are included. Live use only: nothing here changes what a picture looks like.
   */
  warm(): { first: Promise<void>; rest: Promise<void> } {
    const gl = this.opts.gl as unknown as { compileAsync(s: Scene, c: Camera): Promise<unknown> }
    const scene = this.opts.scene, camera = this.opts.camera
    const pose = (frame: Frame, ids = false): Promise<unknown> => {
      this.applyParts(frame, this.lastMs)
      this.applyLook(frame)
      const swap: (() => void)[] = []
      if (ids) {
        this.meshes.forEach((r, i) => {
          const m = this.idMaterial(i, r)
          const material = r.mesh.material
          r.mesh.material = m
          swap.push(() => { r.mesh.material = material })
        })
      }
      const done = gl.compileAsync(scene, camera).catch(() => {})
      for (const f of swap) f()
      return done
    }
    const settle = () => { if (this.lastFrame) { this.applyParts(this.lastFrame, this.lastMs); this.applyLook(this.lastFrame) } }
    const here = this.names.join('+')
    const first = pose(this.to)
    settle()
    // The other states one per task, so that no single task is long (each only issues the compile; the driver does the work).
    const todo: (() => Promise<unknown>)[] = []
    for (const name of Object.keys(this.def.states)) if (name !== here) todo.push(() => pose(this.resolve([name])))
    if (SETTINGS[this.level].idPicture) todo.push(() => pose(this.to, true))
    const done: Promise<unknown>[] = []
    const rest = new Promise<void>((resolve) => {
      const next = () => {
        const job = todo.shift()
        if (!job) { void Promise.all(done).then(() => resolve()); return }
        done.push(job())
        settle()
        setTimeout(next, 20)
      }
      setTimeout(next, 20)
    })
    return { first: first.then(() => {}), rest }
  }

  /** Label anchors and outlines for the other states, one state per call, so that the first move does not pay for the picture. `wait`: busy, ask again later. */
  prefetch(items: { part: string; hint?: Vec3 }[]): 'did' | 'wait' | 'done' {
    if (!SETTINGS[this.level].idPicture) return 'done'
    if (this.moving()) return 'wait'
    const here = this.names.join('+')
    for (const name of Object.keys(this.def.states)) {
      const key = `${name}|${this.lastAspect.toFixed(3)}`
      if (name === here || this.prefetched.has(key)) continue
      this.prefetched.add(key)
      this.prepare(items, [name])
      return 'did'
    }
    return 'done'
  }
  private prefetched = new Set<string>()

  private idMaterial(i: number, r: MeshRT): MeshBasicMaterial {
    let m = this.idMats.get(i)
    if (!m) {
      m = new MeshBasicMaterial({ side: DoubleSide, toneMapped: false })
      m.color.setRGB(Math.floor((i + 1) / 256) / 255, ((i + 1) % 256) / 255, 0, LinearSRGBColorSpace)
      this.idMats.set(i, m)
    }
    m.clippingPlanes = r.materials[0]?.clippingPlanes ?? null
    return m
  }

  // ---- what is actually visible ----

  /**
   * A small flat-colour picture of a state, drawn off screen, in which every pixel holds the mesh drawn there. `use` runs while the scene
   * is posed in that state (so it can ray-cast); afterwards the scene goes back to what is on screen. Ghosted and hidden parts are not drawn.
   */
  private withIdPicture<T>(frame: Frame, use: (ids: Uint16Array, w: number, h: number, cam: PerspectiveCamera) => T, width = 360): T {
    const t0 = performance.now()
    const gl = this.opts.gl
    const scene = this.opts.scene
    const w = width
    const h = Math.max(1, Math.round(width / this.aspect()))
    if (!this.idTarget || this.idTarget.width !== w || this.idTarget.height !== h) {
      this.idTarget?.dispose()
      this.idTarget = new WebGLRenderTarget(w, h, { minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true, samples: 0 })
    }
    this.applyParts(frame, this.lastMs)
    this.applyLook(frame)
    const cam = new PerspectiveCamera()
    cam.aspect = w / h
    poseCamera(cam, frame.camera)
    scene.updateMatrixWorld(true)
    const restore: (() => void)[] = []
    for (const o of scene.children) if (o !== this.opts.root) { const v = o.visible; o.visible = false; restore.push(() => { o.visible = v }) }
    this.meshes.forEach((r, i) => {
      const v = r.mesh.visible
      const material = r.mesh.material
      const solid = v && r.uniforms.uShow.value > 0.5 && r.uniforms.uGhost.value < 0.5
      r.mesh.visible = solid
      if (solid) {
        const m = this.idMaterial(i, r)
        r.mesh.material = m
      }
      const edgeV = r.edges?.visible
      if (r.edges) r.edges.visible = false
      // A flat-coloured 360 px picture does not need the fine geometry of small things: the cheap version is the same silhouette to a pixel or two.
      const lod = r.mesh.userData.lod as { far: BufferGeometry } | undefined
      const geometry = r.mesh.geometry
      if (lod && solid) { r.highGeometry ??= geometry; setGeometry(r.mesh, lod.far) }
      restore.push(() => { setGeometry(r.mesh, geometry); r.mesh.visible = v; r.mesh.material = material; if (r.edges) r.edges.visible = edgeV ?? false })
    })
    const saved = { bg: scene.background, target: gl.getRenderTarget(), clear: gl.getClearColor(new Color()), alpha: gl.getClearAlpha() }
    scene.background = null
    gl.setRenderTarget(this.idTarget)
    gl.setClearColor(0x000000, 0)
    gl.clear(true, true, true)
    gl.render(scene, cam)
    const px = new Uint8Array(w * h * 4)
    gl.readRenderTargetPixels(this.idTarget, 0, 0, w, h, px)
    const ids = new Uint16Array(w * h)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const src = ((h - 1 - y) * w + x) * 4 // the target is bottom-up
      ids[y * w + x] = px[src]! * 256 + px[src + 1]!
    }
    let out: T
    try { out = use(ids, w, h, cam) } finally {
      scene.background = saved.bg
      gl.setRenderTarget(saved.target)
      gl.setClearColor(saved.clear, saved.alpha)
      for (const f of restore) f()
      if (this.lastFrame) { this.applyParts(this.lastFrame, this.lastMs); this.applyLook(this.lastFrame) }
      this.idMs += performance.now() - t0
    }
    return out
  }

  /**
   * Work out, for the state the rig is heading for, where each label can point (a spot on its part that can be seen) and where the model
   * is on screen row by row. One small off-screen picture serves all of them. Results are kept until the state or the shape of the picture changes.
   */
  prepare(items: { part: string; hint?: Vec3 }[], state?: string[]): void {
    if (this.names.length === 0 || !SETTINGS[this.level].idPicture) return
    const names = state ?? this.names
    const base = `${names.join('+')}|${this.lastAspect.toFixed(3)}`
    const todo = items.filter((i) => this.byName.has(i.part) && !this.anchors.has(`${base}|${i.part}|${i.hint?.join(',') ?? ''}`))
    if (todo.length === 0 && this.outlines.has(base)) return
    const frame = state ? this.resolve(state) : this.to
    this.withIdPicture(frame, (ids, w, h, cam) => {
      const rows = new Float32Array(h * 2)
      for (let y = 0; y < h; y++) {
        let lo = w, hi = -1
        for (let x = 0; x < w; x++) if (ids[y * w + x]) { if (x < lo) lo = x; hi = x }
        rows[y * 2] = hi < 0 ? -1 : lo / w
        rows[y * 2 + 1] = hi < 0 ? -1 : (hi + 1) / w
      }
      this.outlines.set(base, rows)
      for (const it of todo) this.anchors.set(`${base}|${it.part}|${it.hint?.join(',') ?? ''}`, this.pointIn(ids, w, h, cam, it.part, it.hint, frame))
    })
  }

  /** The model's left and right edge between two heights (fractions of the picture, 0 at the top), as of the state being shown. */
  outline(y0: number, y1: number): { x0: number; x1: number } | null {
    const rows = this.outlines.get(`${this.names.join('+')}|${this.lastAspect.toFixed(3)}`)
    if (!rows) return null
    const h = rows.length / 2
    let lo = Infinity, hi = -Infinity
    for (let y = Math.max(0, Math.floor(y0 * h)); y <= Math.min(h - 1, Math.floor(y1 * h)); y++) {
      if (rows[y * 2]! < 0) continue
      lo = Math.min(lo, rows[y * 2]!); hi = Math.max(hi, rows[y * 2 + 1]!)
    }
    return hi < 0 ? null : { x0: lo, x1: hi }
  }

  /** A point on the part that can be seen in the state being headed for, as a point at rest (it travels with the part). `null` if none of the part shows or `prepare` has not been run. */
  visiblePoint(part: string, hint?: Vec3): Vec3 | null {
    return this.anchors.get(`${this.names.join('+')}|${this.lastAspect.toFixed(3)}|${part}|${hint?.join(',') ?? ''}`) ?? null
  }

  /** Starts from `hint` when that spot is visible, otherwise picks the middle of the part's visible area. Must run while the scene is posed (inside withIdPicture). */
  private pointIn(ids: Uint16Array, w: number, h: number, cam: PerspectiveCamera, part: string, hint: Vec3 | undefined, frame: Frame): Vec3 | null {
    const p = this.byName.get(part)!
    const v = frame.parts[part]
    if (!v || v.show < 0.5 || v.ghost > 0.5) return null
    const mine = new Set<number>()
    this.meshes.forEach((r, i) => { if (r.contrib.includes(p)) mine.add(i + 1) })
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : ids[y * w + x]!)
    const hit = (x: number, y: number): Vec3 | null => {
      const id = at(x, y)
      if (!mine.has(id)) return null
      this.raycaster.setFromCamera(new Vector2(((x + 0.5) / w) * 2 - 1, 1 - ((y + 0.5) / h) * 2), cam)
      const q = this.raycaster.intersectObject(this.meshes[id - 1]!.mesh, false)[0]?.point
      return q ? [q.x - v.offset[0], q.y - v.offset[1], q.z - v.offset[2]] : null
    }
    if (hint) {
      const s = new Vector3(hint[0] + v.offset[0], hint[1] + v.offset[1], hint[2] + v.offset[2]).project(cam)
      const x = Math.round(((s.x + 1) / 2) * w - 0.5), y = Math.round(((1 - s.y) / 2) * h - 0.5)
      // The hint counts when its spot is the part and the part is the first thing in front of it.
      if (mine.has(at(x, y)) && mine.has(at(x - 2, y)) && mine.has(at(x + 2, y)) && mine.has(at(x, y - 2)) && mine.has(at(x, y + 2))) return hint
      // A thin part (a can wall is a fraction of a millimetre): the nearest pixel of the part within a few pixels of where the hint lands.
      let bx = -1, by = -1, bd = Infinity
      for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
        if (!mine.has(at(x + dx, y + dy))) continue
        const d = dx * dx + dy * dy
        if (d < bd) { bd = d; bx = x + dx; by = y + dy }
      }
      if (bx >= 0) { const q = hit(bx, by); if (q) return q }
    }
    let sx = 0, sy = 0, n = 0
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mine.has(ids[y * w + x]!)) { sx += x; sy += y; n++ }
    if (n === 0) return null
    const cx = sx / n, cy = sy / n
    // The pixel nearest the centre of the visible area that has the most room round it: a point well inside, not on an edge. Thin parts get a smaller clearance.
    let best = -1
    for (const r of [3, 2, 1, 0]) {
      let bd = Infinity
      for (let y = r; y < h - r; y++) for (let x = r; x < w - r; x++) {
        if (!mine.has(ids[y * w + x]!)) continue
        if (r > 0 && !(mine.has(at(x - r, y)) && mine.has(at(x + r, y)) && mine.has(at(x, y - r)) && mine.has(at(x, y + r)))) continue
        const d = (x - cx) ** 2 + (y - cy) ** 2
        if (d < bd) { bd = d; best = y * w + x }
      }
      if (best >= 0) break
    }
    return best < 0 ? null : hit(best % w, Math.floor(best / w))
  }

  /** The share of a part's on-screen box that shows the part itself, from 0 (hidden behind other things) to 1, in the state being shown. */
  visibleShare(part: string): number {
    const p = this.byName.get(part)
    const v = this.frame.parts[part]
    if (!p || !v || v.show < 0.5) return 0
    return this.withIdPicture(this.frame, (ids) => {
      const mine = new Set<number>()
      this.meshes.forEach((r, i) => { if (r.contrib.includes(p)) mine.add(i + 1) })
      let n = 0
      for (const id of ids) if (mine.has(id)) n++
      return n
    })
  }

  title(part: string): string {
    return this.opts.titles?.[part] ?? part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase())
  }

  dispose(): void {
    this.tween?.kill()
    this.sections?.dispose()
    this.studio?.dispose()
    this.opts.scene.remove(this.opts.root, this.guides)
  }
}


/** Put a camera where a camera frame says. */
/** Swap a mesh's geometry, and that of the section-cap clones that ride on it. */
function setGeometry(mesh: Mesh, g: BufferGeometry): void {
  mesh.geometry = g
  for (const c of mesh.children) if ((c as Mesh).isMesh) (c as Mesh).geometry = g
}

const wrapPi = (d: number): number => { const t = (d + Math.PI) % (2 * Math.PI); return (t < 0 ? t + 2 * Math.PI : t) - Math.PI }
const sizeOut = new Vector2()
const worldOut = new Vector3()

function poseCamera(c: PerspectiveCamera, cam: CameraFrame): void {
  c.position.set(...cameraPosition(cam))
  c.up.set(0, 1, 0)
  c.lookAt(new Vector3(...cameraTarget(cam)))
  c.fov = cam.fov
  c.near = Math.max(0.01, cam.dist * 0.05)
  c.far = cam.dist * 40
  c.updateProjectionMatrix()
  c.updateMatrixWorld(true)
}
