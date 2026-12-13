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
  const dims = useSyncExternalStore(runtime.dims.subscribe, runtime.dims.snapshot)
  const dimEls = useRef(new Map<string, { text: HTMLDivElement | null; line: SVGPathElement | null; ends: SVGPathElement | null }>())

  useEffect(() => {
    const draw = () => {
      const el = root.current
      const camera = runtime.camera
      if (!el || !camera) return
      place(runtime, el, camera, labelEls.current, pathEls.current, dotEls.current)
      placeDimensions(runtime, el, camera, dimEls.current)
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
      <svg className="lab3d-leaders lab3d-dims" aria-hidden="true">
        {dims.map((d) => (
          <g key={d.id}>
            <path className="lab3d-dim-line" ref={(e) => { slot(dimEls.current, d.id).line = e }} />
            <path className="lab3d-dim-ends" ref={(e) => { slot(dimEls.current, d.id).ends = e }} />
          </g>
        ))}
      </svg>
      {dims.map((d) => (
        <div key={d.id} className="lab3d-dim" ref={(e) => { slot(dimEls.current, d.id).text = e }}>{d.text}</div>
      ))}
      <div className="lab3d-tip" data-lab3d-tip style={{ visibility: 'hidden' }} />
    </div>
  )
}

const tmp = new Vector3()

type DimEls = { text: HTMLDivElement | null; line: SVGPathElement | null; ends: SVGPathElement | null }
const slot = (m: Map<string, DimEls>, id: string): DimEls => {
  let s = m.get(id)
  if (!s) { s = { text: null, line: null, ends: null }; m.set(id, s) }
  return s
}

/** Measurements: a line between two projected points with an arrowhead and a stroke across at each end, and the length on it (or beside it when the line is shorter than the words). */
function placeDimensions(runtime: SceneRuntime, el: HTMLElement, camera: import('three').PerspectiveCamera, els: Map<string, DimEls>): void {
  const W = el.offsetWidth, H = el.offsetHeight
  if (W === 0 || H === 0) return
  for (const d of runtime.dims.snapshot()) {
    const e = els.get(d.id)
    if (!e || !e.text || !e.line || !e.ends) continue
    const rig = d.rig ?? runtime.rig
    let alpha = d.alpha.current
    const pts: { x: number; y: number }[] = []
    if (rig && alpha > 0.01) {
      if (d.part) {
        const v = rig.values(d.part)
        if (!v) alpha = 0
        else alpha *= v.show
      }
      for (const p of [d.from, d.to]) {
        const w = d.part ? rig.anchor(d.part, undefined, p) : new Vector3(p[0], p[1], p[2])
        if (!w) { alpha = 0; break }
        tmp.copy(w).project(camera)
        if (tmp.z > 1) { alpha = 0; break }
        pts.push({ x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H })
      }
    } else alpha = 0
    const shown = alpha > 0.01 && pts.length === 2
    for (const n of [e.line, e.ends]) { n.style.opacity = shown ? String(Math.min(1, alpha)) : '0'; n.style.visibility = shown ? 'visible' : 'hidden' }
    e.text.style.visibility = shown ? 'visible' : 'hidden'
    e.text.style.opacity = String(Math.min(1, alpha))
    if (!shown) continue
    const [a, b] = pts as [{ x: number; y: number }, { x: number; y: number }]
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len
    const nx = -uy, ny = ux // across the line
    const tick = 11, head = 14
    e.line.setAttribute('d', `M${a.x.toFixed(1)} ${a.y.toFixed(1)} L${b.x.toFixed(1)} ${b.y.toFixed(1)}`)
    const arrow = (p: { x: number; y: number }, s: number) => {
      const bx = p.x + ux * head * s, by = p.y + uy * head * s
      return `M${p.x.toFixed(1)} ${p.y.toFixed(1)} L${(bx + nx * 5).toFixed(1)} ${(by + ny * 5).toFixed(1)} L${(bx - nx * 5).toFixed(1)} ${(by - ny * 5).toFixed(1)} Z`
    }
    const stroke = (p: { x: number; y: number }) => `M${(p.x + nx * tick).toFixed(1)} ${(p.y + ny * tick).toFixed(1)} L${(p.x - nx * tick).toFixed(1)} ${(p.y - ny * tick).toFixed(1)}`
    e.ends.setAttribute('d', `${arrow(a, 1)} ${arrow(b, -1)} ${stroke(a)} ${stroke(b)}`)
    const tw = e.text.offsetWidth, th = e.text.offsetHeight
    let cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2
    if (len < tw + 2 * head + 16) {
      // Too short to hold the words: they go beside the line, on the upper side.
      const side = ny <= 0 ? 1 : -1
      cx += nx * side * (th / 2 + 18); cy += ny * side * (th / 2 + 18)
    }
    e.text.style.transform = `translate(${Math.round(cx - tw / 2)}px, ${Math.round(cy - th / 2)}px)`
  }
}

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
  for (const out of layoutLabels(items, { x0, x1 }, { w: W, h: H, x0: 0, x1: W }, undefined, outline)) {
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
