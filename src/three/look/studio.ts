import {
  Box3, DirectionalLight, Group, Mesh, MeshBasicMaterial, MeshDepthMaterial, NeutralToneMapping, OrthographicCamera, PCFShadowMap, PlaneGeometry, ShaderMaterial, Vector3, WebGLRenderTarget,
} from 'three'
import type { Object3D, Scene, Texture, WebGLRenderer } from 'three'
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js'
import { buildEnvironment, lightingSpec } from './lighting.ts'
import type { QualitySettings } from '../quality.ts'
import type { LightingName } from './lighting.ts'

// The studio around a model: environment light, one soft key light that shadows the parts, and a soft contact shadow on the floor.

export interface StudioOptions { lighting: LightingName; floor: boolean; shadows: boolean }

export class Studio {
  private env: Texture
  private light: DirectionalLight
  private contact: ContactShadow | null = null
  private lighting: LightingName
  private shadowsOn: boolean
  private contactEvery = 0
  private lastContact = -Infinity
  private was: { tone: number; exposure: number; shadows: boolean; type: number; auto: boolean }

  private gl: WebGLRenderer
  private scene: Scene

  constructor(gl: WebGLRenderer, scene: Scene, bounds: Box3, opts: StudioOptions) {
    this.gl = gl
    this.scene = scene
    this.lighting = opts.lighting
    this.shadowsOn = opts.shadows
    const spec = lightingSpec(opts.lighting)
    this.was = { tone: gl.toneMapping, exposure: gl.toneMappingExposure, shadows: gl.shadowMap.enabled, type: gl.shadowMap.type, auto: gl.shadowMap.autoUpdate }
    gl.toneMapping = NeutralToneMapping
    gl.toneMappingExposure = spec.exposure
    this.env = buildEnvironment(gl, opts.lighting)
    scene.environment = this.env
    scene.environmentIntensity = spec.envIntensity

    const size = bounds.getSize(new Vector3())
    const centre = bounds.getCenter(new Vector3())
    const radius = size.length() / 2
    this.light = new DirectionalLight(spec.key.color, spec.key.intensity)
    this.light.position.copy(centre).addScaledVector(new Vector3(...spec.key.dir).normalize(), radius * 4)
    this.light.target.position.copy(centre)
    if (opts.shadows) {
      gl.shadowMap.enabled = true
      gl.shadowMap.type = PCFShadowMap
      gl.shadowMap.autoUpdate = false
      const s = this.light.shadow
      s.mapSize.set(2048, 2048)
      const r = radius * 1.5
      Object.assign(s.camera, { left: -r, right: r, top: r, bottom: -r, near: radius * 0.5, far: radius * 8 })
      s.camera.updateProjectionMatrix()
      s.bias = -0.0004
      s.normalBias = radius * 0.004
      s.radius = 5
      this.light.castShadow = true
    }
    scene.add(this.light, this.light.target)
    if (opts.floor) this.contact = new ContactShadow(gl, scene, bounds)
    this.dirty = true
  }

  dirty = true

  /** Call after the parts moved: the shadows are drawn again on the next `render`. */
  invalidate(): void {
    this.dirty = true
  }

  /**
   * Draw what has to be drawn before the picture itself. While parts move, a lower quality level draws the soft floor shadow less often
   * (`contactEvery`, ms) and, at the lowest, only when the move has ended: the shadow follows a little late instead of costing a pass per frame.
   */
  prepare(moving: boolean, now: number, hidden: () => Object3D[]): void {
    if (!this.dirty) return
    if (moving && this.contactEvery > 0 && now - this.lastContact < this.contactEvery) {
      if (this.light.castShadow && this.contactEvery < Infinity) this.gl.shadowMap.needsUpdate = true
      return // stays dirty: drawn on a later frame
    }
    this.dirty = false
    this.lastContact = now
    if (this.light.castShadow) this.gl.shadowMap.needsUpdate = true
    this.contact?.render(this.scene, hidden())
  }

  /** Live use: shadow size (0 = none) and how often the floor shadow is redrawn. */
  setQuality(q: QualitySettings): void {
    this.contactEvery = q.contactEvery
    if (this.shadowsOn) {
      const on = q.shadowMap > 0
      this.light.castShadow = on
      if (on && this.light.shadow.mapSize.x !== q.shadowMap) {
        this.light.shadow.mapSize.set(q.shadowMap, q.shadowMap)
        this.light.shadow.map?.dispose()
        this.light.shadow.map = null
      }
    }
    this.dirty = true
  }

  /** After a lost context: the environment lived on the GPU only. */
  rebuild(): void {
    this.env = buildEnvironment(this.gl, this.lighting)
    this.scene.environment = this.env
    this.contact?.resetTargets()
    this.dirty = true
  }

  dispose(): void {
    this.scene.remove(this.light, this.light.target)
    this.contact?.dispose()
    this.scene.environment = null
    this.env.dispose()
    const g = this.gl
    g.toneMapping = this.was.tone as typeof g.toneMapping
    g.toneMappingExposure = this.was.exposure
    g.shadowMap.enabled = this.was.shadows
    g.shadowMap.type = this.was.type as typeof g.shadowMap.type
    g.shadowMap.autoUpdate = this.was.auto
  }
}

/** A soft shadow straight below the model, like a product shot: depth seen from under the floor, then blurred twice. */
class ContactShadow {
  private group = new Group()
  private plane: Mesh
  private blurPlane: Mesh
  private camera: OrthographicCamera
  private target: WebGLRenderTarget
  private targetBlur: WebGLRenderTarget
  private depth: MeshDepthMaterial
  private hBlur: ShaderMaterial
  private vBlur: ShaderMaterial
  private blur: number

  private gl: WebGLRenderer
  private scene: Scene

  constructor(gl: WebGLRenderer, scene: Scene, bounds: Box3) {
    this.gl = gl
    this.scene = scene
    const size = bounds.getSize(new Vector3())
    const centre = bounds.getCenter(new Vector3())
    const w = Math.max(size.x, size.z) * 1.7
    const d = w * (size.z / Math.max(size.x, size.z) + 0.55)
    const range = Math.max(size.y * 5, w * 0.35)
    this.blur = 2.6
    this.group.position.set(centre.x, bounds.min.y - 0.0004, centre.z)
    const rt = () => { const t = new WebGLRenderTarget(1024, 1024); t.texture.generateMipmaps = false; return t }
    this.target = rt()
    this.targetBlur = rt()
    const geometry = new PlaneGeometry(w, d).rotateX(Math.PI / 2)
    this.plane = new Mesh(geometry, new MeshBasicMaterial({ map: this.target.texture, opacity: 0.55, transparent: true, depthWrite: false, toneMapped: false }))
    this.plane.renderOrder = -1
    this.plane.scale.y = -1 // the texture comes out flipped
    this.group.add(this.plane)
    this.blurPlane = new Mesh(geometry)
    this.blurPlane.visible = false
    this.group.add(this.blurPlane)
    this.camera = new OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, range)
    this.camera.rotation.x = Math.PI / 2 // looking up
    this.group.add(this.camera)
    this.depth = new MeshDepthMaterial()
    const darkness = { value: 1.35 }
    this.depth.onBeforeCompile = (s) => {
      s.uniforms.darkness = darkness
      s.fragmentShader = `uniform float darkness;\n${s.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );')}`
    }
    this.depth.depthTest = false
    this.depth.depthWrite = false
    this.hBlur = new ShaderMaterial({ ...HorizontalBlurShader, depthTest: false })
    this.vBlur = new ShaderMaterial({ ...VerticalBlurShader, depthTest: false })
    scene.add(this.group)
  }

  render(scene: Scene, hidden: Object3D[]): void {
    const gl = this.gl
    const wasVisible = hidden.map((o) => o.visible)
    for (const o of hidden) o.visible = false
    this.plane.visible = false
    const prevTarget = gl.getRenderTarget()
    const prevClear = gl.getClearAlpha()
    const prevAuto = gl.shadowMap.autoUpdate
    const prevNeeds = gl.shadowMap.needsUpdate
    const bg = scene.background
    scene.background = null
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = false
    gl.setClearAlpha(0)
    scene.overrideMaterial = this.depth
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(scene, this.camera)
    scene.overrideMaterial = null
    this.blurPass(this.blur)
    this.blurPass(this.blur * 0.4)
    gl.setRenderTarget(prevTarget)
    gl.setClearAlpha(prevClear)
    gl.shadowMap.autoUpdate = prevAuto
    gl.shadowMap.needsUpdate = prevNeeds
    scene.background = bg
    this.plane.visible = true
    hidden.forEach((o, i) => { o.visible = wasVisible[i]! })
  }

  private blurPass(amount: number): void {
    const gl = this.gl
    this.blurPlane.visible = true
    this.blurPlane.material = this.hBlur
    this.hBlur.uniforms.tDiffuse!.value = this.target.texture
    this.hBlur.uniforms.h!.value = (amount * 1) / 256
    gl.setRenderTarget(this.targetBlur)
    gl.clear()
    gl.render(this.blurPlane, this.camera)
    this.blurPlane.material = this.vBlur
    this.vBlur.uniforms.tDiffuse!.value = this.targetBlur.texture
    this.vBlur.uniforms.v!.value = (amount * 1) / 256
    gl.setRenderTarget(this.target)
    gl.clear()
    gl.render(this.blurPlane, this.camera)
    this.blurPlane.visible = false
  }

  /** Render targets are made again by the next render after a lost context; their old contents are gone. */
  resetTargets(): void {}

  dispose(): void {
    this.scene.remove(this.group)
    this.target.dispose()
    this.targetBlur.dispose()
    this.depth.dispose()
  }
}
