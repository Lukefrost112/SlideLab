import { gsap } from 'gsap'
import {
  Box3, BufferAttribute, BufferGeometry, Color, EdgesGeometry, Euler, InstancedMesh, LineBasicMaterial, LineSegments, Mesh, PerspectiveCamera, Plane, Quaternion, Raycaster, Vector2, Vector3,
} from 'three'
import type { Material, Object3D, Scene, WebGLRenderer } from 'three'
import { Sections } from '../look/sections.ts'
import type { CapSource } from '../look/sections.ts'
import { applyHeat, install, makeGlobals, makeMeshUniforms } from '../look/rigMaterial.ts'
import type { MeshUniforms, RigGlobals } from '../look/rigMaterial.ts'
import { Studio } from '../look/studio.ts'
import type { LightingName } from '../look/lighting.ts'
import { cameraPosition, cameraTarget, resolveState, unionBounds } from './resolve.ts'
import { blendFrames, easeInOut } from './tween.ts'
import type { Bounds, CameraFrame, Frame, PartInfo, RigDef, Vec3 } from './types.ts'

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
}

interface PartRT { name: string; nodes: Object3D[]; family?: string; suffix?: string; info: PartInfo }
interface NodeRT { node: Object3D; parts: PartRT[]; pos: Vector3; quat: Quaternion; scale: Vector3 }
interface MeshRT { mesh: Mesh; uniforms: MeshUniforms; contrib: PartRT[]; edges: LineSegments | null; edgesTried: boolean; materials: Material[]; edgeMat?: LineBasicMaterial }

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
  private tween: gsap.core.Tween | null = null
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
    this.sections = new Sections(opts.scene, sources, this.cutPlane, radius * 3)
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
      const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => m.clone())
      for (const m of mats) install(m, this.globals, uniforms)
      mesh.material = Array.isArray(mesh.material) ? mats : mats[0]!
      mesh.castShadow = true
      mesh.receiveShadow = true
      const contrib: PartRT[] = []
      for (let a: Object3D | null = mesh; a; a = a.parent) contrib.push(...(partsOf.get(a) ?? []))
      this.meshes.push({ mesh, uniforms, contrib, edges: null, edgesTried: false, materials: mats })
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

  // ---- states ----

  /** The state names that are showing (or heading to). */
  get state(): string[] {
    return this.names
  }

  private resolve(names: string[]): Frame {
    const fov = this.opts.camera.fov
    return resolveState({ rig: this.def, states: names, parts: this.infos(), aspect: this.aspect(), fov })
  }

  private aspect(): number {
    const d = this.opts.gl.domElement
    return d.width > 0 && d.height > 0 ? d.width / d.height : 16 / 9
  }

  /** Go to a state: at once (`immediate`: how a slide is mounted) or by a move that the lab clock drives. */
  setState(names: string[], immediate = false): void {
    const same = names.length === this.names.length && names.every((n, i) => n === this.names[i])
    if (same && this.lastFrame) return
    this.names = names
    this.lastAspect = this.aspect()
    const target = this.resolve(names)
    this.tween?.kill()
    this.tween = null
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
    this.prog.p = 0
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
    this.tween = gsap.to(this.prog, { p: 1, duration: reduce ? 0.25 : (this.def.duration ?? 1.4), ease: 'none' })
  }

  /** Bring the camera back to where the state puts it. */
  resetView(): void {
    const from = { ...this.current(), camera: { ...this.shown } }
    this.orbit.yaw = this.orbit.pitch = 0
    this.orbit.zoom = 1
    this.from = from
    this.prog.p = 0
    this.tween?.kill()
    this.tween = gsap.to(this.prog, { p: 1, duration: 0.7, ease: 'none' })
  }

  /** The frame for the current progress. */
  private current(): Frame {
    if (this.prog.p >= 1) return this.to
    return blendFrames(this.from, this.to, this.prog.p, { bounds: this.rest, ease: easeInOut })
  }

  // ---- drawing ----

  /** Bring the scene to the state it has at clock time `ms`. Called before every render. */
  update(ms: number): void {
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
    this.studio?.prepare(() => {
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
    for (const r of this.meshes) {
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
      r.mesh.renderOrder = ghosted ? 10 : 0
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
    if (!this.opts.driveCamera) return
    const c = this.opts.camera
    c.position.set(...cameraPosition(cam))
    c.up.set(0, 1, 0)
    c.lookAt(new Vector3(...cameraTarget(cam)))
    if (c.fov !== cam.fov) { c.fov = cam.fov; c.updateProjectionMatrix() }
    c.near = Math.max(0.01, cam.dist * 0.05)
    c.far = cam.dist * 40
    c.updateProjectionMatrix()
    c.updateMatrixWorld(true)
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

