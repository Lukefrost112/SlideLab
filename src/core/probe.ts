import { failedAssets } from './assets.ts'
import { describeScenes } from './scenes.ts'
import type { Box, ProbeElement, SlideProbe } from './types.ts'

// Everything inspect needs from the DOM, in 1920x1080 stage pixels. Rules run in Node, not here.

const STAGE_W = 1920
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'HEAD'])

interface Ctx { root: HTMLElement; left: number; top: number; scale: number; out: ProbeElement[]; n: number }

export function probe(): SlideProbe {
  const root = document.querySelector<HTMLElement>('[data-lab-slide]')
  if (!root) throw new Error('probe(): no slide is mounted')
  const r = root.getBoundingClientRect()
  treeOrder = 0
  const ctx: Ctx = { root, left: r.left, top: r.top, scale: r.width / STAGE_W, out: [], n: 0 }
  const guard = document.createElement('style')
  guard.textContent = '* { pointer-events: auto !important }' // hit tests see through the slide's click-through layers
  document.head.append(guard)
  try {
    for (const child of root.children) visit(ctx, child, null, 1, [])
  } finally {
    guard.remove()
  }
  ctx.out.sort(byPaintOrder)
  const failed = failedAssets()
  for (const img of root.querySelectorAll('img')) {
    if (img.complete && img.naturalWidth === 0) failed.push({ name: img.getAttribute('src') ?? '(img)', error: 'did not load' })
  }
  return { elements: ctx.out, scenes: describeScenes(), failedAssets: failed }
}

function visit(ctx: Ctx, el: Element, parent: string | null, inherited: number, allowIn: string[]): void {
  if (SKIP.has(el.tagName)) return
  const cs = getComputedStyle(el)
  const opacity = inherited * parseFloat(cs.opacity)
  if (cs.display === 'none' || opacity < 0.01) return
  const own = el.getAttribute('data-lab-allow')
  const allow = own ? [...allowIn, ...own.split(/[\s,]+/)] : allowIn

  const shown = cs.visibility !== 'hidden'
  const special = specialKind(el)
  if (special) {
    const rect = el.getBoundingClientRect()
    if (shown && rect.width > 0 && rect.height > 0) {
      const ref = record(ctx, el, cs, parent, allow, opacity, { kind: special, box: box(ctx, rect) })
      if (special === 'svg') for (const t of el.querySelectorAll('text')) svgText(ctx, t, ref, allow, opacity)
    }
    return
  }

  let mine = parent
  if (shown) {
    const texts = ownTextNodes(el)
    const gone = texts.length > 0 && hiddenByClip(el, texts)
    const { rects, ink } = gone ? { rects: [], ink: [] } : ownTextRects(ctx, el, cs)
    const isLink = el.tagName === 'A' && el.hasAttribute('href')
    if (isLink || rects.length > 0) {
      const b = isLink ? box(ctx, el.getBoundingClientRect()) : union(rects)
      mine = record(ctx, el, cs, parent, allow, opacity, { kind: isLink ? 'link' : 'text', box: b, rects, ink })
    } else if (paints(cs)) {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) mine = record(ctx, el, cs, parent, allow, opacity, { kind: 'shape', box: box(ctx, rect) })
    }
  }
  for (const child of el.children) visit(ctx, child, mine, opacity, allow)
}

/**
 * Text that a clip-path hides completely is not on the slide, whatever its box says. A hit test sees what the clip does
 * (clip-paths cut pointer events too); it only works inside the window, so a line that is all outside it is left alone
 * (off-stage reports it as it is). A line that is partly visible counts.
 */
function hiddenByClip(el: Element, nodes: Node[]): boolean {
  let clipped = false
  for (let a: Element | null = el; a && a.tagName !== 'BODY'; a = a.parentElement) {
    if (getComputedStyle(a).clipPath !== 'none') {
      clipped = true
      break
    }
  }
  if (!clipped) return false
  const range = document.createRange()
  let total = 0
  let hit = 0
  for (const n of nodes) {
    range.selectNodeContents(n)
    for (const q of range.getClientRects()) {
      if (q.width < 1 || q.height < 1) continue
      for (const fx of [0.08, 0.3, 0.5, 0.7, 0.92]) {
        for (const fy of [0.25, 0.5, 0.75]) {
          const x = q.left + q.width * fx
          const y = q.top + q.height * fy
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue
          total++
          if (document.elementsFromPoint(x, y).some((e) => e === el || el.contains(e))) hit++
        }
      }
    }
  }
  return total > 0 && hit === 0
}

/** SVG <text>: a text element like any other, sized in stage pixels (the viewBox scales it) and coloured by fill or, with no fill, stroke. */
function svgText(ctx: Ctx, el: SVGTextElement, parent: string, allowIn: string[], inherited: number): void {
  const cs = getComputedStyle(el)
  if (cs.display === 'none' || cs.visibility === 'hidden' || !(el.textContent ?? '').trim()) return
  let opacity = inherited
  for (let a: Element | null = el; a && a.tagName.toLowerCase() !== 'svg'; a = a.parentElement) opacity *= parseFloat(getComputedStyle(a).opacity)
  if (opacity < 0.01 || hiddenByClip(el, [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE || n.nodeType === Node.ELEMENT_NODE))) return
  const allow = [...allowIn, ...(el.closest('[data-lab-allow]')?.getAttribute('data-lab-allow')?.split(/[\s,]+/) ?? [])]
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return
  const b = box(ctx, r)
  const ctm = el.getScreenCTM()
  const scale = ctm ? Math.hypot(ctm.a, ctm.b) / ctx.scale : 1
  const rotated = !!ctm && (Math.abs(ctm.b) > 1e-3 || Math.abs(ctm.c) > 1e-3)
  const fillIsPaint = cs.fill !== 'none' && !cs.fill.startsWith('url(')
  const stroked = cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0
  const ref = record(ctx, el, cs, parent, allow, opacity, { kind: 'text', box: b, rects: [b], svg: true })
  const e = ctx.out.find((x) => x.ref === ref)!
  const size = parseFloat(cs.fontSize) * scale
  e.font = { family: (cs.fontFamily.split(',')[0] ?? '').replace(/["']/g, '').trim(), size: Math.round(size * 10) / 10, weight: Number(cs.fontWeight), lineHeight: size * 1.2 }
  e.rotated = rotated
  e.stroked = stroked
  const paint = fillIsPaint ? { css: cs.fill, a: parseFloat(cs.fillOpacity) } : stroked && !cs.stroke.startsWith('url(') ? { css: cs.stroke, a: parseFloat(cs.strokeOpacity) } : null
  if (paint) {
    const c = rgba(paint.css)
    e.color = `rgb(${c.r}, ${c.g}, ${c.b})`
    e.alpha = c.a * paint.a * opacity
    e.gradientText = false
  } else {
    e.gradientText = cs.fill.startsWith('url(') || cs.stroke.startsWith('url(') // a gradient or pattern: colour not measurable
    e.alpha = opacity
  }
  e.text = normalise(el.textContent ?? '')
  const clipped = clippedBy(ctx, el, e.rects)
  if (clipped > 0) e.clipped = clipped
}

function specialKind(el: Element): ProbeElement['kind'] | null {
  const tag = el.tagName.toLowerCase()
  if (el.classList.contains('katex-display') || el.classList.contains('katex')) return 'math'
  if (tag === 'img') return 'image'
  if (tag === 'canvas') return 'canvas'
  if (tag === 'video') return 'video'
  if (tag === 'svg') return 'svg'
  return null
}

function paints(cs: CSSStyleDeclaration): boolean {
  return (
    alphaOf(cs.backgroundColor) > 0 ||
    cs.backgroundImage !== 'none' ||
    (parseFloat(cs.borderTopWidth) > 0 && alphaOf(cs.borderTopColor) > 0) ||
    cs.boxShadow !== 'none'
  )
}

interface Found { kind: ProbeElement['kind']; box: Box; rects?: Box[]; ink?: Box[]; svg?: boolean }

function record(ctx: Ctx, el: Element, cs: CSSStyleDeclaration, parent: string | null, allow: string[], opacity: number, f: Found): string {
  const ref = `e${++ctx.n}`
  const { src, via } = trace(ctx, el)
  const textual = f.kind === 'text' || f.kind === 'link'
  const fill = rgba(cs.getPropertyValue('-webkit-text-fill-color') || cs.color)
  const strokeWidth = parseFloat(cs.getPropertyValue('-webkit-text-stroke-width')) || 0
  const stroke = rgba(cs.getPropertyValue('-webkit-text-stroke-color') || cs.color)
  const outline = textual && !f.svg && fill.a === 0 && strokeWidth > 0 && stroke.a > 0 // hollow letters: the stroke is the colour
  const clipText = cs.getPropertyValue('-webkit-background-clip') === 'text' || cs.backgroundClip === 'text'
  const e: ProbeElement = {
    ref,
    kind: f.kind,
    box: f.box,
    src,
    via,
    parent,
    rects: f.rects ?? [],
    ink: f.ink ?? f.rects ?? [],
    allow,
    alpha: textual ? (outline ? stroke.a : fill.a) * opacity : opacity,
    gradientText: textual && clipText && fill.a === 0 && !outline,
    order: paintKey(ctx, el),
  }
  el.setAttribute('data-lab-ref', ref) // lets the lab find this element again (fonts, hiding single elements)
  if (paints(cs) && f.kind !== 'svg') {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) e.frame = box(ctx, r)
  }
  if (f.svg) e.stack = (cs.fontFamily.split(',')).map((x) => x.replace(/["']/g, '').trim())
  e.leaf = el.children.length === 0
  if (textual || f.svg) e.masked = maskedBy(ctx, el) || undefined
  if (textual && !f.svg) {
    e.stroked = strokeWidth > 0
    e.rotated = rotatedBy(ctx, el)
  }
  if (textual || f.kind === 'math') {
    const size = parseFloat(cs.fontSize)
    e.font = {
      family: (cs.fontFamily.split(',')[0] ?? '').replace(/["']/g, '').trim(),
      size,
      weight: Number(cs.fontWeight),
      lineHeight: cs.lineHeight === 'normal' ? size * 1.2 : parseFloat(cs.lineHeight),
    }
  }
  if (textual || f.kind === 'math') e.stack = cs.fontFamily.split(',').map((x) => x.replace(/["']/g, '').trim())
  if (textual && !f.svg) {
    e.text = normalise(directText(el))
    const c = outline ? stroke : fill
    e.color = `rgb(${c.r}, ${c.g}, ${c.b})`
    const clipped = clippedBy(ctx, el, e.rects)
    if (clipped > 0) e.clipped = clipped
  }
  if (f.kind === 'link') e.href = (el as HTMLAnchorElement).href
  if (f.kind === 'math') e.text = el.querySelector('annotation')?.textContent ?? normalise(el.textContent ?? '')
  if (f.kind === 'image') {
    const img = el as HTMLImageElement
    if (img.naturalWidth > 0 && img.naturalHeight > 0 && (cs.objectFit === 'fill' || cs.objectFit === '')) {
      const natural = img.naturalWidth / img.naturalHeight
      const shown = f.box.w / f.box.h
      const off = Math.abs(shown / natural - 1)
      if (off > 0.03) e.distorted = Math.round(off * 100) / 100
    }
    const alt = el.getAttribute('alt')
    e.text = alt ?? undefined
    if (alt === null && el.getAttribute('role') !== 'presentation' && el.getAttribute('aria-hidden') !== 'true') e.missingAlt = true
  }
  ctx.out.push(e)
  return ref
}

// ---- paint order ----

/**
 * Where an element paints, as a sortable key (CSS 2.1 appendix E, simplified): for every stacking context around it, from
 * the outside in, the layer it sits in (negative z-index, in flow, positioned or z-index 0, positive z-index) and the z-index;
 * then the order in the document. Compare keys element by element: the one that is smaller paints first, so the list is
 * back to front and what is later covers what is earlier.
 */
function creates(cs: CSSStyleDeclaration, parentCs: CSSStyleDeclaration | null): boolean {
  const positioned = cs.position !== 'static'
  return (
    (positioned && cs.zIndex !== 'auto') ||
    cs.position === 'fixed' ||
    cs.position === 'sticky' ||
    parseFloat(cs.opacity) < 1 ||
    cs.transform !== 'none' ||
    cs.filter !== 'none' ||
    cs.isolation === 'isolate' ||
    cs.mixBlendMode !== 'normal' ||
    cs.perspective !== 'none' ||
    cs.clipPath !== 'none' ||
    (cs.getPropertyValue('mask-image') || 'none') !== 'none' ||
    /transform|opacity|filter/.test(cs.willChange) ||
    (cs.zIndex !== 'auto' && !!parentCs && /flex|grid/.test(parentCs.display))
  )
}

let treeOrder = 0

function paintKey(ctx: Ctx, el: Element): number[] {
  const chain: Element[] = []
  for (let a: Element | null = el; a && a !== ctx.root.parentElement; a = a.parentElement) chain.unshift(a)
  const key: number[] = []
  let autoLayer = 0 // a positioned z-index:auto element above, up to the nearest stacking context: it carries everything inside it
  for (const [i, a] of chain.entries()) {
    const cs = getComputedStyle(a)
    const z = cs.zIndex === 'auto' ? 0 : parseInt(cs.zIndex, 10) || 0
    const ctxMaker = a !== ctx.root && creates(cs, i > 0 ? getComputedStyle(chain[i - 1]!) : null)
    if (ctxMaker) {
      // layer of this context inside the one around it
      const layer = autoLayer ? 2 : cs.zIndex !== 'auto' && z < 0 ? -1 : cs.zIndex !== 'auto' && z > 0 ? 3 : cs.position !== 'static' ? 2 : 0
      key.push(layer, layer === -1 || layer === 3 ? z : 0)
      autoLayer = 0
    } else if (a !== ctx.root && cs.position !== 'static' && !autoLayer) autoLayer = 1
  }
  key.push(autoLayer ? 2 : 0, treeOrder++)
  return key
}

function byPaintOrder(a: ProbeElement, b: ProbeElement): number {
  const x = a.order ?? []
  const y = b.order ?? []
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? -Infinity) - (y[i] ?? -Infinity)
    if (d !== 0) return d
  }
  return 0
}

/** A mask on the element or an ancestor: how much of the text shows is for the picture to say (inspect). */
function maskedBy(ctx: Ctx, el: Element): boolean {
  for (let a: Element | null = el; a && a !== ctx.root.parentElement; a = a.parentElement) {
    const cs = getComputedStyle(a)
    const m = cs.getPropertyValue('mask-image') || cs.getPropertyValue('-webkit-mask-image')
    if (m && m !== 'none') return true
  }
  return false
}

/** Rotated or skewed, by the element or any ancestor: its rects are then bounding boxes of slanted text. */
function rotatedBy(ctx: Ctx, el: Element): boolean {
  for (let a: Element | null = el; a && a !== ctx.root.parentElement; a = a.parentElement) {
    const t = getComputedStyle(a).transform
    if (t === 'none') continue
    const m = new DOMMatrixReadOnly(t)
    if (Math.abs(m.b) > 1e-3 || Math.abs(m.c) > 1e-3) return true
  }
  return false
}

// ---- geometry ----

function box(ctx: Ctx, r: DOMRect): Box {
  const q = (v: number) => Math.round(v * 10) / 10
  return { x: q((r.left - ctx.left) / ctx.scale), y: q((r.top - ctx.top) / ctx.scale), w: q(r.width / ctx.scale), h: q(r.height / ctx.scale) }
}

function union(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  const x2 = Math.max(...boxes.map((b) => b.x + b.w))
  const y2 = Math.max(...boxes.map((b) => b.y + b.h))
  return { x, y, w: Math.round((x2 - x) * 10) / 10, h: Math.round((y2 - y) * 10) / 10 }
}

function ownTextNodes(el: Element): Text[] {
  return [...el.childNodes].filter((n): n is Text => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '')
}

/**
 * One rect per line of this element's own text, and the same lines cut down to the glyphs' reach.
 * A Range rect is the font's whole content area (ascent + descent, about 1.2 em), which for large type with a tight line
 * height pokes far into the next line; the glyphs themselves only run from the tallest letter's top to the lowest tail.
 */
function ownTextRects(ctx: Ctx, el: Element, cs: CSSStyleDeclaration): { rects: Box[]; ink: Box[] } {
  const rects: Box[] = []
  const ink: Box[] = []
  const range = document.createRange()
  const g = measurer()
  g.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`
  const upper = cs.textTransform === 'uppercase'
  for (const node of ownTextNodes(el)) {
    range.selectNodeContents(node)
    const lines = [...range.getClientRects()].filter((r) => r.width > 0.5 && r.height > 0.5)
    for (const r of lines) rects.push(box(ctx, r))
    // Which text is on which line: walk the words and group them by the top of their rect.
    const text = node.textContent ?? ''
    const byTop = new Map<number, string>()
    for (const m of text.matchAll(/\S+/g)) {
      range.setStart(node, m.index!)
      range.setEnd(node, m.index! + m[0].length)
      const r = range.getClientRects()[0]
      if (r) byTop.set(Math.round(r.top), `${byTop.get(Math.round(r.top)) ?? ''}${byTop.has(Math.round(r.top)) ? ' ' : ''}${m[0]}`)
    }
    for (const r of lines) {
      const line = byTop.get(Math.round(r.top)) ?? [...byTop.entries()].find(([top]) => Math.abs(top - r.top) <= 2)?.[1]
      const b = box(ctx, r)
      const m = line ? g.measureText(upper ? line.toUpperCase() : line) : null
      if (!m || !m.fontBoundingBoxAscent) {
        ink.push(b)
        continue
      }
      // The element's CSS px are stage px (the stage is scaled as a whole), so the metrics need no conversion.
      const top = b.y + (b.h - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + (m.fontBoundingBoxAscent - m.actualBoundingBoxAscent)
      ink.push({ x: b.x, y: Math.round(top * 10) / 10, w: b.w, h: Math.round((m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * 10) / 10 })
    }
  }
  return { rects, ink }
}

let measure: CanvasRenderingContext2D | null = null
function measurer(): CanvasRenderingContext2D {
  measure ??= document.createElement('canvas').getContext('2d')!
  return measure
}

function directText(el: Element): string {
  return ownTextNodes(el).map((n) => n.textContent).join(' ')
}

function normalise(s: string): string {
  const t = s.replace(/\s+/g, ' ').trim()
  return t.length > 160 ? `${t.slice(0, 157)}...` : t
}

/** Largest number of stage px by which the text pokes out of an ancestor that clips it. */
function clippedBy(ctx: Ctx, el: Element, rects: Box[]): number {
  let worst = 0
  for (let a: Element | null = el; a && a !== ctx.root; a = a.parentElement) {
    const cs = getComputedStyle(a)
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue
    // Cut on purpose: an ellipsis says so, and so does a line clamp.
    if (cs.textOverflow === 'ellipsis' || cs.getPropertyValue('-webkit-line-clamp') !== 'none') continue
    const r = a.getBoundingClientRect()
    const clip = box(ctx, new DOMRect(r.left + a.clientLeft * ctx.scale, r.top + a.clientTop * ctx.scale, a.clientWidth * ctx.scale, a.clientHeight * ctx.scale))
    for (const t of rects) {
      const over = Math.max(clip.x - t.x, t.x + t.w - (clip.x + clip.w), clip.y - t.y, t.y + t.h - (clip.y + clip.h))
      worst = Math.max(worst, over)
    }
  }
  return worst > 2 ? Math.round(worst) : 0
}

// ---- colour: let the browser convert anything (oklch, hsl, names) to sRGB ----

let pixel: CanvasRenderingContext2D | null = null

function rgba(css: string): { r: number; g: number; b: number; a: number } {
  pixel ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = '#000'
  pixel.fillStyle = css
  pixel.fillRect(0, 0, 1, 1)
  const d = pixel.getImageData(0, 0, 1, 1).data
  return { r: d[0]!, g: d[1]!, b: d[2]!, a: Math.round((d[3]! / 255) * 100) / 100 }
}

function alphaOf(css: string): number {
  return rgba(css).a
}

// ---- source: which line drew this, and which component uses led to it ----

interface Fiber { type: unknown; return: Fiber | null; stateNode: unknown; memoizedProps: { labsrc?: string } | null }

function fiberOf(el: Element): Fiber | null {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
  return key ? ((el as unknown as Record<string, Fiber>)[key] ?? null) : null
}

function componentName(type: unknown): string {
  const t = type as { displayName?: string; name?: string; type?: unknown; render?: { name?: string } }
  return t.displayName ?? t.name ?? (t.type ? componentName(t.type) : undefined) ?? t.render?.name ?? 'Anonymous'
}

function trace(ctx: Ctx, el: Element): { src: string; via: string[] } {
  // Elements React did not make (KaTeX's markup is innerHTML) have no fiber: borrow the nearest ancestor that has one.
  let anchor: Element = el
  while (!fiberOf(anchor) && anchor.parentElement && anchor !== ctx.root) anchor = anchor.parentElement
  const own = anchor.getAttribute('labsrc')
  const via: string[] = []
  const ups: string[] = []
  for (let f = fiberOf(anchor)?.return ?? null; f && f.stateNode !== ctx.root; f = f.return) {
    const at = f.memoizedProps?.labsrc
    if (!at) continue
    ups.push(at)
    if (typeof f.type !== 'string') via.unshift(`${componentName(f.type)}@${at}`)
  }
  // Elements made inside a library component carry no useful tag of their own: blame the nearest use in slide code.
  const slideCode = ups.find((s) => !s.startsWith('src/'))
  return { src: (own && !own.startsWith('src/') ? own : (slideCode ?? own ?? ups[0])) ?? '', via }
}
