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
  const ctx: Ctx = { root, left: r.left, top: r.top, scale: r.width / STAGE_W, out: [], n: 0 }
  for (const child of root.children) visit(ctx, child, null, 1, [])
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
    if (shown && rect.width > 0 && rect.height > 0) record(ctx, el, cs, parent, allow, opacity, { kind: special, box: box(ctx, rect) })
    return
  }

  let mine = parent
  if (shown) {
    const rects = ownTextRects(ctx, el)
    const isLink = el.tagName === 'A' && el.hasAttribute('href')
    if (isLink || rects.length > 0) {
      const b = isLink ? box(ctx, el.getBoundingClientRect()) : union(rects)
      mine = record(ctx, el, cs, parent, allow, opacity, { kind: isLink ? 'link' : 'text', box: b, rects })
    } else if (paints(cs)) {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) mine = record(ctx, el, cs, parent, allow, opacity, { kind: 'shape', box: box(ctx, rect) })
    }
  }
  for (const child of el.children) visit(ctx, child, mine, opacity, allow)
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

interface Found { kind: ProbeElement['kind']; box: Box; rects?: Box[] }

function record(ctx: Ctx, el: Element, cs: CSSStyleDeclaration, parent: string | null, allow: string[], opacity: number, f: Found): string {
  const ref = `e${++ctx.n}`
  const { src, via } = trace(ctx, el)
  const textual = f.kind === 'text' || f.kind === 'link'
  const fill = rgba(cs.getPropertyValue('-webkit-text-fill-color') || cs.color)
  const clipText = cs.getPropertyValue('-webkit-background-clip') === 'text' || cs.backgroundClip === 'text'
  const e: ProbeElement = {
    ref,
    kind: f.kind,
    box: f.box,
    src,
    via,
    parent,
    rects: f.rects ?? [],
    allow,
    alpha: textual ? fill.a * opacity : opacity,
    gradientText: textual && clipText && fill.a === 0,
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
  if (textual) {
    e.text = normalise(directText(el))
    e.color = `rgb(${fill.r}, ${fill.g}, ${fill.b})`
    const clipped = clippedBy(ctx, el, e.rects)
    if (clipped > 0) e.clipped = clipped
  }
  if (f.kind === 'link') e.href = (el as HTMLAnchorElement).href
  if (f.kind === 'math') e.text = el.querySelector('annotation')?.textContent ?? normalise(el.textContent ?? '')
  if (f.kind === 'image') {
    const alt = el.getAttribute('alt')
    e.text = alt ?? undefined
    if (alt === null && el.getAttribute('role') !== 'presentation' && el.getAttribute('aria-hidden') !== 'true') e.missingAlt = true
  }
  ctx.out.push(e)
  return ref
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

function ownTextRects(ctx: Ctx, el: Element): Box[] {
  const out: Box[] = []
  const range = document.createRange()
  for (const node of ownTextNodes(el)) {
    range.selectNodeContents(node)
    for (const r of range.getClientRects()) if (r.width > 0.5 && r.height > 0.5) out.push(box(ctx, r))
  }
  return out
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
  const own = el.getAttribute('labsrc')
  const via: string[] = []
  const ups: string[] = []
  for (let f = fiberOf(el)?.return ?? null; f && f.stateNode !== ctx.root; f = f.return) {
    const at = f.memoizedProps?.labsrc
    if (!at) continue
    ups.push(at)
    if (typeof f.type !== 'string') via.unshift(`${componentName(f.type)}@${at}`)
  }
  // Elements made inside a library component carry no tag of their own: blame the nearest use in slide code.
  return { src: own ?? ups.find((s) => !s.startsWith('src/')) ?? ups[0] ?? '', via }
}
