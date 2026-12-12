import { COLORS, hitStrokes, WIDTH } from './ink.ts'
import type { InkMsg, InkStore, Stroke, ToolName } from './ink.ts'

// Draws the pointer tools on canvases. No React in here: every pointer event draws straight away, nothing waits for a render.
// Strokes are in stage pixels (1920x1080), so they stay on the slide whatever the window size, and look the same in both windows.
//
// Canvases, from the bottom: `hl` (committed highlighter), `pen` (committed pens, with a halo so they read on any colour),
// `live` (the stroke being drawn), `fx` (laser tail, spotlight, eraser ring).

/** Where the stage is on this surface: stage (x, y) is at (ox + x*k, oy + y*k) in CSS pixels from the surface's top left. */
export interface Xf { ox: number; oy: number; k: number }

export interface Canvases { hl: HTMLCanvasElement; pen: HTMLCanvasElement; live: HTMLCanvasElement | null; fx: HTMLCanvasElement | null }

export interface PtrEvent { phase: 'down' | 'move' | 'up' | 'hover' | 'leave'; x: number; y: number; p: number; sid: string }

export interface EngineIO {
  ink: () => InkStore
  key: () => string
  xf: () => Xf | null
  /** A change that started in this window and has to reach the others. */
  commit: (m: InkMsg) => void
}

const TAIL_MS = 520
const HL_OPACITY = 0.4

const mid = (a: number, b: number) => (a + b) / 2
const widthAt = (s: Stroke, p: number) => (s.tool === 'pen' ? s.width * (0.45 + 0.9 * Math.min(1, Math.max(0, p))) : s.width)

/** Draw the piece of a pen stroke at index i: the first and last are straight, the ones between are curves through the middles. */
export function drawPiece(ctx: CanvasRenderingContext2D, s: Stroke, i: number): void {
  const n = s.pts.length / 3
  const X = (j: number) => s.pts[3 * j]!
  const Y = (j: number) => s.pts[3 * j + 1]!
  ctx.lineWidth = widthAt(s, s.pts[3 * i + 2]!)
  ctx.beginPath()
  if (n === 1) {
    ctx.moveTo(X(0), Y(0))
    ctx.lineTo(X(0) + 0.01, Y(0))
  } else if (i === 0) {
    ctx.moveTo(X(0), Y(0))
    ctx.lineTo(n === 2 ? X(1) : mid(X(0), X(1)), n === 2 ? Y(1) : mid(Y(0), Y(1)))
  } else if (i === n - 1) {
    ctx.moveTo(mid(X(i - 1), X(i)), mid(Y(i - 1), Y(i)))
    ctx.lineTo(X(i), Y(i))
  } else {
    ctx.moveTo(mid(X(i - 1), X(i)), mid(Y(i - 1), Y(i)))
    ctx.quadraticCurveTo(X(i), Y(i), mid(X(i), X(i + 1)), mid(Y(i), Y(i + 1)))
  }
  ctx.stroke()
}

/** A whole stroke. A highlighter is one path of one width, so crossing itself does not darken it. */
export function drawStroke(ctx: CanvasRenderingContext2D, s: Stroke): void {
  ctx.strokeStyle = s.color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const n = s.pts.length / 3
  if (s.tool === 'highlighter') {
    ctx.lineWidth = s.width
    ctx.beginPath()
    ctx.moveTo(s.pts[0]!, s.pts[1]!)
    if (n === 1) ctx.lineTo(s.pts[0]! + 0.01, s.pts[1]!)
    for (let i = 1; i < n - 1; i++) ctx.quadraticCurveTo(s.pts[3 * i]!, s.pts[3 * i + 1]!, mid(s.pts[3 * i]!, s.pts[3 * i + 3]!), mid(s.pts[3 * i + 1]!, s.pts[3 * i + 4]!))
    if (n > 1) ctx.lineTo(s.pts[3 * (n - 1)]!, s.pts[3 * (n - 1) + 1]!)
    ctx.stroke()
    return
  }
  for (let i = 0; i < n; i++) drawPiece(ctx, s, i)
}

export class ToolEngine {
  tool: ToolName | null = null
  color = 0
  private c: Canvases | null = null
  private io: EngineIO
  private dpr = 1
  private cur: (Stroke & { key: string }) | null = null
  private erasing = false
  private trail: { x: number; y: number; t: number }[] = []
  private head: { x: number; y: number } | null = null // pointer position in stage pixels, for laser, spotlight, eraser ring
  private raf = 0

  constructor(io: EngineIO) {
    this.io = io
  }

  attach(c: Canvases): void {
    this.c = c
  }

  /** Size every canvas to the surface (CSS pixels). */
  resize(w: number, h: number, dpr = window.devicePixelRatio || 1): void {
    this.dpr = dpr
    if (!this.c) return
    for (const cv of Object.values(this.c)) {
      if (!cv) continue
      cv.width = Math.max(1, Math.round(w * dpr))
      cv.height = Math.max(1, Math.round(h * dpr))
    }
    this.redraw()
  }

  setTool(tool: ToolName | null, color: number): void {
    const changed = tool !== this.tool
    this.tool = tool
    this.color = color
    if (changed) {
      this.cur = null
      this.erasing = false
      this.trail = []
      this.head = null
      this.clear(this.c?.live ?? null)
      this.paintFx()
    }
  }

  private ctx(cv: HTMLCanvasElement | null, stage = true): CanvasRenderingContext2D | null {
    const ctx = cv?.getContext('2d') ?? null
    const t = this.io.xf()
    if (!ctx || !t) return null
    if (stage) ctx.setTransform(this.dpr * t.k, 0, 0, this.dpr * t.k, this.dpr * t.ox, this.dpr * t.oy)
    else ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    return ctx
  }

  private clear(cv: HTMLCanvasElement | null): void {
    const ctx = cv?.getContext('2d')
    if (!ctx || !cv) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, cv.width, cv.height)
  }

  /** Draw the committed strokes of the slide and step on show again, and drop the unfinished one. */
  redraw(): void {
    if (!this.c) return
    this.clear(this.c.hl)
    this.clear(this.c.pen)
    if (!this.cur) this.clear(this.c.live)
    const hl = this.ctx(this.c.hl)
    const pen = this.ctx(this.c.pen)
    for (const s of this.io.ink().get(this.io.key())) {
      if (s.tool === 'highlighter') hl && drawStroke(hl, s)
      else pen && drawStroke(pen, s)
    }
  }

  /** Forget what is drawn without drawing the next slide yet (the slide is still on its way in). */
  blank(): void {
    if (!this.c) return
    this.clear(this.c.hl)
    this.clear(this.c.pen)
  }

  // ---- input ----

  /** One pointer event in stage pixels. `local`: it came from this window's own pointer, so this window commits what it makes. */
  handle(e: PtrEvent, local: boolean): void {
    switch (this.tool) {
      case 'pen':
      case 'highlighter':
        return this.writing(this.tool, e, local)
      case 'eraser':
        return local ? this.erase(e) : undefined
      case 'laser':
        return this.laser(e)
      case 'spotlight':
        return this.spot(e)
      default:
    }
  }

  private writing(tool: 'pen' | 'highlighter', e: PtrEvent, local: boolean): void {
    const live = this.c?.live ?? null
    if (e.phase === 'down') {
      this.cur = { id: e.sid, tool, color: COLORS[this.color] ?? COLORS[0], width: WIDTH[tool], pts: [e.x, e.y, e.p], key: this.io.key() }
      this.clear(live)
      this.paintLive(true)
    } else if (e.phase === 'move' && this.cur) {
      this.cur.pts.push(e.x, e.y, e.p)
      this.paintLive(false)
    } else if (e.phase === 'up' && this.cur) {
      const { key, ...stroke } = this.cur
      this.cur = null
      if (local && stroke.pts.length >= 3) this.io.commit({ t: 'add', key, strokes: [stroke] })
      else if (!local) return // the stroke arrives as an ink message; the live copy stays until then (redraw clears it)
      this.clear(live)
      this.redraw()
    }
  }

  private paintLive(first: boolean): void {
    const live = this.c?.live
    const s = this.cur
    if (!live || !s) return
    live.style.opacity = s.tool === 'highlighter' ? String(HL_OPACITY) : '1'
    const ctx = this.ctx(live)
    if (!ctx) return
    ctx.strokeStyle = s.color
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (s.tool === 'highlighter') {
      this.clear(live)
      const again = this.ctx(live)
      if (again) drawStroke(again, s)
      return
    }
    const n = s.pts.length / 3
    if (first) drawPiece(ctx, s, 0)
    else {
      // The middle piece for the point before the last, and the straight tail up to the last. Both opaque, so drawing twice is harmless.
      if (n >= 3) drawPiece(ctx, s, n - 2)
      drawPiece(ctx, s, n - 1)
      if (n === 2) drawPiece(ctx, s, 0)
    }
  }

  private erase(e: PtrEvent): void {
    if (e.phase === 'down') this.erasing = true
    if (e.phase === 'up' || e.phase === 'leave') this.erasing = false
    this.head = e.phase === 'leave' ? null : { x: e.x, y: e.y }
    if (this.erasing && e.phase !== 'up') {
      const key = this.io.key()
      const ids = hitStrokes(this.io.ink().get(key), e.x, e.y, 20)
      if (ids.length) this.io.commit({ t: 'remove', key, ids })
    }
    this.paintFx()
  }

  private laser(e: PtrEvent): void {
    if (e.phase === 'leave') this.head = null
    else {
      this.head = { x: e.x, y: e.y }
      this.trail.push({ x: e.x, y: e.y, t: performance.now() })
      if (this.trail.length > 90) this.trail.splice(0, this.trail.length - 90)
    }
    this.loop()
  }

  private spot(e: PtrEvent): void {
    this.head = e.phase === 'leave' ? null : { x: e.x, y: e.y }
    this.paintFx()
  }

  private loop(): void {
    if (this.raf) return
    const frame = () => {
      this.raf = 0
      this.paintFx()
      const now = performance.now()
      if (this.tool === 'laser' && this.trail.some((p) => now - p.t < TAIL_MS)) this.raf = requestAnimationFrame(frame)
    }
    this.raf = requestAnimationFrame(frame)
  }

  stop(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  // ---- the effects canvas ----

  private paintFx(): void {
    const fx = this.c?.fx
    if (!fx) return
    this.clear(fx)
    const t = this.io.xf()
    if (!t) return
    const px = (p: { x: number; y: number }) => ({ x: t.ox + p.x * t.k, y: t.oy + p.y * t.k })
    const ctx = this.ctx(fx, false)
    if (!ctx) return
    const color = COLORS[this.color] ?? COLORS[0]
    if (this.tool === 'spotlight' && this.head) {
      const c = px(this.head)
      const r = 210 * t.k
      ctx.fillStyle = 'rgba(0,0,0,0.74)'
      ctx.fillRect(0, 0, fx.width / this.dpr, fx.height / this.dpr)
      ctx.globalCompositeOperation = 'destination-out'
      const g = ctx.createRadialGradient(c.x, c.y, r * 0.72, c.x, c.y, r)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(c.x, c.y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'source-over'
    } else if (this.tool === 'laser') {
      const now = performance.now()
      this.trail = this.trail.filter((p) => now - p.t < TAIL_MS)
      // One tapered shape filled once. Separate see-through pieces would add up to dots where they overlap.
      const pts = this.trail.map((p) => ({ ...px(p), w: 1.5 + 4.5 * (1 - (now - p.t) / TAIL_MS) })).filter((p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1]!.x, p.y - all[i - 1]!.y) > 0.5)
      const tail = pts[0]
      const tip = pts.at(-1)
      if (tail && tip && pts.length > 1) {
        const side = (dir: 1 | -1) => pts.map((p, i) => {
          const from = pts[Math.max(0, i - 1)]!
          const to = pts[Math.min(pts.length - 1, i + 1)]!
          const len = Math.hypot(to.x - from.x, to.y - from.y) || 1
          return { x: p.x - (dir * p.w * (to.y - from.y)) / len, y: p.y + (dir * p.w * (to.x - from.x)) / len }
        })
        ctx.beginPath()
        for (const p of [...side(1), ...side(-1).reverse()]) ctx.lineTo(p.x, p.y)
        ctx.closePath()
        ctx.globalAlpha = 0.6
        ctx.fillStyle = color
        ctx.fill()
      }
      ctx.globalAlpha = 1
      if (this.head) {
        const c = px(this.head)
        const g = ctx.createRadialGradient(c.x, c.y, 2, c.x, c.y, 30)
        g.addColorStop(0, color)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.globalAlpha = 0.55
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(c.x, c.y, 30, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        ctx.fillStyle = color
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2.5
        ctx.beginPath()
        ctx.arc(c.x, c.y, 8, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        ctx.strokeStyle = 'rgba(0,0,0,0.45)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(c.x, c.y, 10.5, 0, Math.PI * 2)
        ctx.stroke()
      }
    } else if (this.tool === 'eraser' && this.head) {
      const c = px(this.head)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(c.x, c.y, 20 * t.k + 2, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = 'rgba(0,0,0,0.6)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(c.x, c.y, 20 * t.k + 4, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}
