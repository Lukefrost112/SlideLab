import {
  AlwaysStencilFunc, BackSide, Color, DecrementWrapStencilOp, DoubleSide, FrontSide, IncrementWrapStencilOp, InstancedMesh, Mesh, MeshBasicMaterial, MeshStandardMaterial, NotEqualStencilFunc,
  PlaneGeometry, ReplaceStencilOp, Vector3,
} from 'three'
import type { Object3D, Plane, Scene, StencilOp } from 'three'
import type { CutFrame } from '../rig/types.ts'

// Section cuts with solid caps. The clipping plane removes one side of every cut part; where the plane passes through a closed solid,
// the stencil buffer counts back faces minus front faces, and a flat cap is drawn exactly there. The parts must be closed solids.

export interface CapSource { mesh: Mesh; cap: string }

interface Group { colour: string; clones: { src: Mesh; back: Mesh; front: Mesh }[]; quad: Mesh; hatch: { value: number } }

export class Sections {
  private groups: Group[] = []
  private root: Object3D[] = []
  private scene: Scene

  /** `tint` makes a cap follow the rig's heat colours (the cut face of a hot body shows how hot it is inside). */
  constructor(scene: Scene, sources: CapSource[], plane: Plane, size: number, tint?: (m: MeshStandardMaterial) => void) {
    this.scene = scene
    const byColour = new Map<string, Mesh[]>()
    for (const s of sources) byColour.set(s.cap, [...(byColour.get(s.cap) ?? []), s.mesh])
    let order = 0
    for (const [colour, meshes] of byColour) {
      const base = 1000 + order * 10
      order++
      const mk = (op: StencilOp, side: typeof BackSide | typeof FrontSide) =>
        new MeshBasicMaterial({
          side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: AlwaysStencilFunc,
          stencilFail: op, stencilZFail: op, stencilZPass: op, clippingPlanes: [plane],
        })
      const backMat = mk(IncrementWrapStencilOp, BackSide)
      const frontMat = mk(DecrementWrapStencilOp, FrontSide)
      const clones = meshes.map((src) => {
        const make = (mat: MeshBasicMaterial, ro: number) => {
          const m = src instanceof InstancedMesh ? new InstancedMesh(src.geometry, mat, src.count) : new Mesh(src.geometry, mat)
          if (m instanceof InstancedMesh) m.instanceMatrix = (src as InstancedMesh).instanceMatrix
          m.renderOrder = ro
          m.visible = false
          m.name = ''
          m.frustumCulled = false
          src.add(m)
          return m
        }
        return { src, back: make(backMat, base), front: make(frontMat, base + 1) }
      })
      const hatch = { value: 0 }
      const mat = new MeshStandardMaterial({
        color: new Color(colour), roughness: 0.6, metalness: 0, side: DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: NotEqualStencilFunc,
        stencilFail: ReplaceStencilOp, stencilZFail: ReplaceStencilOp, stencilZPass: ReplaceStencilOp,
      })
      tint?.(mat)
      const tinted = mat.onBeforeCompile
      if (tint) { mat.transparent = false; mat.customProgramCacheKey = () => 'rig-cap' }
      mat.onBeforeCompile = (s, r) => {
        tinted(s, r)
        s.uniforms.uHatch = hatch
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCapPos;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCapPos = (modelMatrix * vec4(position, 1.0)).xyz;')
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vCapPos; uniform float uHatch;')
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            float capLine = abs(fract((vCapPos.x + vCapPos.y + vCapPos.z) / ${(size * 0.012).toFixed(5)}) - 0.5);
            diffuseColor.rgb *= 1.0 - uHatch * 0.38 * (1.0 - smoothstep(0.1, 0.16, capLine));`,
          )
      }
      const quad = new Mesh(new PlaneGeometry(size, size), mat)
      quad.renderOrder = base + 2
      quad.visible = false
      quad.frustumCulled = false
      scene.add(quad)
      this.root.push(quad)
      this.groups.push({ colour, clones, quad, hatch })
    }
  }

  /** `on(mesh)` says whether that mesh is whole, solid, and cut (not hidden, ghost or exempt). */
  update(cut: CutFrame, on: (m: Mesh) => boolean): void {
    for (const g of this.groups) {
      let any = false
      for (const c of g.clones) {
        const v = cut.active && on(c.src)
        c.back.visible = v
        c.front.visible = v
        any ||= v
      }
      g.quad.visible = any
      g.hatch.value = cut.cap === 'hatch' ? 1 : 0
      if (any) {
        const n = new Vector3(...cut.normal)
        g.quad.position.copy(n).multiplyScalar(cut.at)
        g.quad.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), n)
      }
    }
  }

  dispose(): void {
    for (const q of this.root) this.scene.remove(q)
    for (const g of this.groups) for (const c of g.clones) { c.src.remove(c.back, c.front) }
  }
}
