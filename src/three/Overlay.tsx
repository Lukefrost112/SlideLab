import { useEffect, useRef, useSyncExternalStore } from 'react'
import { Vector3 } from 'three'
import { layoutLabels } from './labels.ts'
import type { LabelIn } from './labels.ts'
import type { LabelSpec, SceneRuntime } from './runtime.ts'
import './three.css'

/** The DOM half of a 3D scene: part labels with leader lines. Text here is real text, so it is in the PDF. Positions are written straight to the elements when a frame is drawn. */
export function Overlay(props: { runtime: SceneRuntime }) {
  const { runtime } = props
  const specs = useSyncExternalStore(runtime.labels.subscribe, runtime.labels.snapshot)
  const root = useRef<HTMLDivElement>(null)
  const labelEls = useRef(new Map<string, HTMLDivElement>())
  const pathEls = useRef(new Map<string, SVGPathElement>())
  const dotEls = useRef(new Map<string, SVGCircleElement>())

  useEffect(() => {
    const draw = () => {
      const el = root.current
      const camera = runtime.camera
      if (!el || !camera) return
      place(runtime, el, camera, labelEls.current, pathEls.current, dotEls.current)
    }
    runtime.afters.add(draw)
    return () => void runtime.afters.delete(draw)
  }, [runtime])

  return (
    <div className="lab3d-overlay" ref={root} data-lab3d-overlay>
      <svg className="lab3d-leaders" aria-hidden="true">
        {specs.map((s) => (
          <g key={s.id}>
            <path ref={(e) => void (e ? pathEls.current.set(s.id, e) : pathEls.current.delete(s.id))} />
            <circle r={6} ref={(e) => void (e ? dotEls.current.set(s.id, e) : dotEls.current.delete(s.id))} />
          </g>
        ))}
      </svg>
      {specs.map((s) => (
        <div key={s.id} className="lab3d-label" data-part={s.part} ref={(e) => void (e ? labelEls.current.set(s.id, e) : labelEls.current.delete(s.id))}>
          {s.text}
        </div>
      ))}
      <div className="lab3d-tip" data-lab3d-tip style={{ visibility: 'hidden' }} />
    </div>
  )
}

const tmp = new Vector3()

function place(
  runtime: SceneRuntime, el: HTMLElement, camera: import('three').PerspectiveCamera,
  labels: Map<string, HTMLElement>, paths: Map<string, SVGPathElement>, dots: Map<string, SVGCircleElement>,
): void {
  const W = el.offsetWidth, H = el.offsetHeight
  if (W === 0 || H === 0) return
  const tip = el.querySelector<HTMLElement>('[data-lab3d-tip]')
  if (tip) {
    const h = runtime.hover
    const rig = runtime.rig
    if (h && rig) {
      const r = el.getBoundingClientRect()
      const k = r.width / W
      if (tip.textContent !== rig.title(h.part)) tip.textContent = rig.title(h.part)
      tip.style.transform = `translate(${Math.round((h.x - r.left) / k + 18)}px, ${Math.round((h.y - r.top) / k + 18)}px)`
      tip.style.visibility = 'visible'
    } else tip.style.visibility = 'hidden'
  }
  const project = (v: Vector3) => {
    tmp.copy(v).project(camera)
    return { x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H, z: tmp.z }
  }
  // The outline of what is showing, on screen: labels go beside it.
  let x0 = Infinity, x1 = -Infinity
  for (const rig of runtime.rigs) {
    const b = rig.shownBounds()
    if (b.isEmpty()) continue
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      const p = project(tmp.set(x, y, z).clone())
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x)
    }
  }
  if (!Number.isFinite(x0)) { x0 = W * 0.3; x1 = W * 0.7 }

  // Work out visible anchors and the model's outline for the state being shown, once per state, before any label is placed.
  const wanted = runtime.labels.snapshot().filter((sp) => sp.alpha.current > 0.01).map((sp) => ({ rig: sp.rig ?? runtime.rig, part: sp.part, hint: sp.point }))
  for (const rig of runtime.rigs) {
    try { rig.prepare(wanted.filter((q) => q.rig === rig).map((q) => ({ part: q.part, hint: q.hint }))) } catch (e) { console.error('prepare failed', e) }
  }
  const outline = (y0: number, y1: number) => {
    const o = runtime.rig?.outline(y0 / H, y1 / H)
    return o ? { x0: o.x0 * W, x1: o.x1 * W } : null
  }
  const items: LabelIn[] = []
  const state = new Map<string, { spec: LabelSpec; alpha: number; ax: number; ay: number }>()
  for (const spec of runtime.labels.snapshot()) {
    const node = labels.get(spec.id)
    if (!node) continue
    const rig = spec.rig ?? runtime.rig
    let alpha = spec.alpha.current
    let a: { x: number; y: number; z: number } | null = null
    if (rig) {
      const seen = alpha > 0.01 ? rig.visiblePoint(spec.part, spec.point) : null
      const world = rig.anchor(spec.part, spec.anchor ?? [0, 1, 0], seen ?? spec.point)
      const v = rig.values(spec.part)
      if (world && v) {
        alpha *= v.show
        a = project(world)
        if (a.z > 1) a = null
      } else alpha = 0
    } else alpha = 0
    const shown = alpha > 0.01 && a !== null
    node.style.visibility = shown ? 'visible' : 'hidden'
    node.style.opacity = String(Math.min(1, alpha))
    if (!shown || !a) continue
    state.set(spec.id, { spec, alpha, ax: a.x, ay: a.y })
    items.push({ id: spec.id, ax: a.x, ay: a.y, w: node.offsetWidth, h: node.offsetHeight, side: spec.side })
  }
  for (const out of layoutLabels(items, { x0, x1 }, { w: W, h: H, x0: (runtime.rig?.insets()?.left ?? runtime.frame?.left ?? 0) * W, x1: W }, undefined, outline)) {
    const node = labels.get(out.id)!
    const s = state.get(out.id)!
    node.style.transform = `translate(${Math.round(out.x)}px, ${Math.round(out.y)}px)`
    const w = node.offsetWidth, h = node.offsetHeight
    const edge = out.side === 'left' ? out.x + w : out.x
    const cy = out.y + h / 2
    const elbow = edge + (out.side === 'left' ? 28 : -28)
    const path = paths.get(out.id)
    path?.setAttribute('d', `M${s.ax.toFixed(1)} ${s.ay.toFixed(1)} L${elbow.toFixed(1)} ${cy.toFixed(1)} L${edge.toFixed(1)} ${cy.toFixed(1)}`)
    setShown(path, Math.min(1, s.alpha) * LINE_ALPHA)
    const dot = dots.get(out.id)
    dot?.setAttribute('cx', s.ax.toFixed(1))
    dot?.setAttribute('cy', s.ay.toFixed(1))
    setShown(dot, Math.min(1, s.alpha))
  }
  for (const [id, p] of paths) if (!state.has(id)) { setShown(p, 0); setShown(dots.get(id), 0) }
}

const LINE_ALPHA = 0.85 // how strong a leader line is at full visibility (was a CSS rule, which beat the opacity attribute and left hidden lines on screen)

/** Style, not attribute: a stylesheet rule outranks an SVG presentation attribute. Fully faded means not drawn at all. */
function setShown(el: Element | null | undefined, alpha: number): void {
  if (!el) return
  const st = (el as SVGElement).style
  st.opacity = String(alpha)
  st.visibility = alpha > 0.005 ? 'visible' : 'hidden'
}
