import type { Camera, Object3D, Scene, WebGLRenderer } from 'three'

// Drawing one picture in pieces, for machines where a whole picture takes seconds (a software renderer, an old phone). The page is
// served by the same graphics process, so one huge draw freezes the text, the fades and the key presses with it. Here the picture is
// split into slices of the scene (in the order three.js would draw them, so nothing changes in the result) and one slice is sent at a
// time; the next one goes only after the card has reported the last one finished, so the browser gets turns in between. Slice size
// follows the measured time so that one slice takes about `target` ms. Only for `still` level: the picture is drawn once per step.

type Drawable = Object3D & { isMesh?: boolean; isLine?: boolean; isPoints?: boolean; isSprite?: boolean; count?: number; geometry?: { index?: { count: number } | null; attributes?: { position?: { count: number } } }; material?: { transparent?: boolean } | { transparent?: boolean }[] }

const SLICE = 30
const drawable = (o: Object3D): o is Drawable => { const d = o as Drawable; return !!(d.isMesh || d.isLine || d.isPoints || d.isSprite) }

/** Work a thing costs the card, in triangles (plus a little for the call itself). */
export function costOf(o: Drawable): number {
  const g = o.geometry
  const verts = g?.index ? g.index.count : g?.attributes?.position?.count ?? 0
  return (verts / 3) * (o.count && (o as { isInstancedMesh?: boolean }).isInstancedMesh ? o.count : 1) + 40
}

/** The order three.js draws things in: opaque before transparent, then by `renderOrder`; ties keep the scene's own order. */
export function drawOrder(items: Drawable[]): Drawable[] {
  const tr = (o: Drawable) => (Array.isArray(o.material) ? o.material.some((m) => m.transparent) : !!o.material?.transparent)
  return items.map((o, i) => ({ o, i })).sort((a, b) => Number(tr(a.o)) - Number(tr(b.o)) || a.o.renderOrder - b.o.renderOrder || a.i - b.i).map((x) => x.o)
}

/** Cuts a list into runs of about `budget` cost each (a thing bigger than the budget goes alone). */
export function slices<T>(items: T[], cost: (t: T) => number, budget: number): T[][] {
  const out: T[][] = []
  let cur: T[] = [], sum = 0
  for (const it of items) {
    const c = cost(it)
    if (cur.length > 0 && sum + c > budget) { out.push(cur); cur = []; sum = 0 }
    cur.push(it)
    sum += c
  }
  if (cur.length > 0) out.push(cur)
  return out
}

export class Progressive {
  /** Milliseconds one slice should take on the card. */
  target = 90
  private order: Drawable[] = []
  private next = 0
  private budget = 120_000
  private fence: WebGLSync | null = null
  private sentAt = 0
  private lastBudget = 0
  busy = false
  /** Slices sent for the picture being drawn (or the last one drawn). */
  sent = 0

  /** Start a new picture; whatever was under way is dropped. The scene must already be posed. */
  begin(scene: Scene, gl: WebGLRenderer): void {
    this.release(gl)
    const items: Drawable[] = []
    scene.traverseVisible((o) => { if (drawable(o)) items.push(o) })
    this.order = drawOrder(items)
    this.next = 0
    this.sent = 0
    this.busy = true
  }

  private release(gl: WebGLRenderer): void {
    if (this.fence) { (gl.getContext() as WebGL2RenderingContext).deleteSync(this.fence); this.fence = null }
  }

  /** Call once per animation frame while `busy`. Sends the next slice if the card is done with the last. Returns true when the picture is complete. */
  advance(gl: WebGLRenderer, scene: Scene, camera: Camera, now: number): boolean {
    if (!this.busy) return true
    const ctx = gl.getContext() as WebGL2RenderingContext
    if (this.fence) {
      const r = ctx.clientWaitSync(this.fence, 0, 0)
      if (r === ctx.TIMEOUT_EXPIRED) return false
      ctx.deleteSync(this.fence)
      this.fence = null
      // Aim the next slice at `target` ms; the frame granularity (about 16 ms) is the best the poll can tell.
      const took = Math.max(8, now - this.sentAt)
      this.budget = Math.min(2_000_000, Math.max(20_000, this.budget * Math.min(2, Math.max(0.5, this.target / took))))
      if (this.next >= this.order.length) { this.busy = false; return true }
    }
    const first = this.next === 0
    const upto = this.take(this.budget)
    const mine = new Set(this.order.slice(this.next, upto))
    // Only the slice is drawn: it is put on a layer of its own that the camera looks at (a hidden parent would hide its children, which
    // is what the section caps are). Lights and everything that is not drawn itself are on it too.
    const lit: Object3D[] = []
    scene.traverse((o) => { if (!drawable(o) || mine.has(o)) { o.layers.enable(SLICE); lit.push(o) } })
    const mask = camera.layers.mask
    camera.layers.mask = 1 << SLICE
    const was = gl.autoClear
    gl.autoClear = first
    try { gl.render(scene, camera) } finally {
      gl.autoClear = was
      camera.layers.mask = mask
      for (const o of lit) o.layers.disable(SLICE)
    }
    this.next = upto
    this.sent++
    this.lastBudget = this.budget
    this.fence = ctx.fenceSync(ctx.SYNC_GPU_COMMANDS_COMPLETE, 0)
    ctx.flush()
    this.sentAt = now
    return false
  }

  private take(budget: number): number {
    let sum = 0, k = this.next
    while (k < this.order.length) {
      const c = costOf(this.order[k]!)
      if (k > this.next && sum + c > budget) break
      sum += c
      k++
    }
    return k
  }

  cancel(gl: WebGLRenderer): void {
    this.release(gl)
    this.busy = false
  }

  get slice(): number { return this.lastBudget }
}
