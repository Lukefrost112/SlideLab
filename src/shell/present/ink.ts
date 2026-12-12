// Pen strokes: where they are kept, how they change, how they are undone. Pure data, no DOM, so it can be tested and shared by
// the audience window and the presenter window. Every change is an "add" or a "remove" of strokes, both safe to apply twice,
// which is what lets two windows (and a reload) agree.

export interface Stroke {
  id: string
  tool: 'pen' | 'highlighter'
  color: string
  /** Width in stage pixels at full pressure. */
  width: number
  /** x, y, pressure triples, in stage pixels. */
  pts: number[]
}

export type InkMsg = { t: 'add'; key: string; strokes: Stroke[]; undo?: boolean } | { t: 'remove'; key: string; ids: string[]; undo?: boolean }

export const inkKey = (deck: string, slide: string, step: string): string => `${deck}/${slide}/${step}`

export class InkStore {
  private strokes = new Map<string, Stroke[]>()
  private undoStack: InkMsg[] = [] // the inverse of each change, newest last
  private save?: (key: string, strokes: Stroke[]) => void
  constructor(save?: (key: string, strokes: Stroke[]) => void) {
    this.save = save
  }

  get(key: string): Stroke[] {
    return this.strokes.get(key) ?? []
  }

  load(key: string, strokes: Stroke[]): void {
    this.strokes.set(key, strokes)
  }

  /** Apply a change from here or from another window. Returns whether anything changed. */
  apply(m: InkMsg): boolean {
    const cur = this.get(m.key)
    let next: Stroke[]
    let inverse: InkMsg
    if (m.t === 'add') {
      const fresh = m.strokes.filter((s) => !cur.some((c) => c.id === s.id))
      if (fresh.length === 0) return false
      next = [...cur, ...fresh]
      inverse = { t: 'remove', key: m.key, ids: fresh.map((s) => s.id), undo: true }
    } else {
      const gone = cur.filter((s) => m.ids.includes(s.id))
      if (gone.length === 0) return false
      next = cur.filter((s) => !m.ids.includes(s.id))
      inverse = { t: 'add', key: m.key, strokes: gone, undo: true }
    }
    this.strokes.set(m.key, next)
    this.save?.(m.key, next)
    if (!m.undo) this.undoStack.push(inverse)
    return true
  }

  /** The change that takes back the last one, already applied. Send it to the other windows. */
  undo(): InkMsg | null {
    for (let m = this.undoStack.pop(); m; m = this.undoStack.pop()) {
      if (this.apply({ ...m, undo: true })) return { ...m, undo: true }
    }
    return null
  }

  clear(key: string): InkMsg | null {
    const cur = this.get(key)
    if (cur.length === 0) return null
    const m: InkMsg = { t: 'remove', key, ids: cur.map((s) => s.id) }
    this.apply(m)
    return m
  }
}

/** Strokes that come within `radius` of a point (stage pixels): what the eraser takes. */
export function hitStrokes(strokes: Stroke[], x: number, y: number, radius: number): string[] {
  const hit: string[] = []
  for (const s of strokes) {
    const r = radius + s.width / 2
    let near = false
    for (let i = 0; i < s.pts.length && !near; i += 3) {
      const ax = s.pts[i]!
      const ay = s.pts[i + 1]!
      if (i + 3 >= s.pts.length) near = Math.hypot(x - ax, y - ay) <= r
      else near = distToSegment(x, y, ax, ay, s.pts[i + 3]!, s.pts[i + 4]!) <= r
    }
    if (near) hit.push(s.id)
  }
  return hit
}

export function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2))
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy))
}

export const COLORS = ['#ef2b2d', '#f5a800', '#1fae5b', '#2d6cdf', '#15151a'] as const
export const WIDTH = { pen: 7, highlighter: 34 } as const

export type ToolName = 'laser' | 'spotlight' | 'pen' | 'highlighter' | 'eraser'
export const TOOL_KEYS: Record<string, ToolName> = { l: 'laser', s: 'spotlight', d: 'pen', h: 'highlighter', e: 'eraser' }

// ---- storage ----

const storeKey = (deck: string) => `slidelab.ink.${deck}`

/** All strokes of a deck as saved by `saveInk`: one object, so a deck's ink can be wiped by removing one key. */
export function loadInk(deck: string, storage: Pick<Storage, 'getItem'> = localStorage): Record<string, Stroke[]> {
  try {
    const raw = storage.getItem(storeKey(deck))
    const v = raw ? (JSON.parse(raw) as Record<string, Stroke[]>) : {}
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

export function saveInk(deck: string, all: Record<string, Stroke[]>, storage: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  try {
    const keep = Object.fromEntries(Object.entries(all).filter(([, v]) => v.length > 0))
    if (Object.keys(keep).length === 0) storage.removeItem(storeKey(deck))
    else storage.setItem(storeKey(deck), JSON.stringify(keep))
  } catch {
    /* storage full: the strokes still show in this window */
  }
}
