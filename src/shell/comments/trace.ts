import { describeScenes } from '../../core/scenes.ts'
import type { CommentBox, CommentTarget } from '../comment-types.ts'

// What is under the pointer, as a comment target. Picks DOM elements of the slide on show (and the named part of a 3D scene),
// and says where each was written: the line in the slide file, and the component use that led to it.

export const STAGE_W = 1920

interface Fiber { type: unknown; return: Fiber | null; stateNode: unknown; memoizedProps: { labsrc?: string } | null }

function fiberOf(el: Element): Fiber | null {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
  return key ? ((el as unknown as Record<string, Fiber>)[key] ?? null) : null
}

function componentName(type: unknown): string {
  const t = type as { displayName?: string; name?: string; type?: unknown; render?: { name?: string } }
  return t.displayName ?? t.name ?? (t.type ? componentName(t.type) : undefined) ?? t.render?.name ?? 'Anonymous'
}

const inFile = (at: string | undefined | null, file: string): boolean => !!at && at.startsWith(`${file}:`)

/**
 * Which line to send an agent to. The slide file's own line when the element is written there; otherwise the line in the
 * slide file that uses the component the element is inside; otherwise the best tag there is. `own` is the element's own
 * tag when that is somewhere else (a shared component), so both lines are known.
 */
export function chooseSrc(own: string | null, ups: string[], slideFile: string): { src: string; own?: string } {
  const src = inFile(own, slideFile) ? own! : (ups.find((u) => inFile(u, slideFile)) ?? own ?? ups[0] ?? `${slideFile}:1:1`)
  return own && own !== src ? { src, own } : { src }
}

/** "Stat in 030-cycle" for a component used by the slide; `<h2> "Cooling needs..." in 030-cycle` for plain elements. */
export function labelFor(o: { via: string[]; tag: string; text?: string; slideFile: string; part?: string; own?: string | null }): string {
  const where = (o.slideFile.split('/').pop() ?? o.slideFile).replace(/\.tsx$/, '')
  if (o.part) return `part "${o.part}" in ${where}`
  // An element written in the slide file itself is named for what it is, whatever component it sits in.
  const direct = inFile(o.own, o.slideFile) ? undefined : [...o.via].reverse().find((v) => inFile(v.slice(v.indexOf('@') + 1), o.slideFile))
  if (direct && direct.indexOf('@') > 2) return `${direct.slice(0, direct.indexOf('@'))} in ${where}`
  const t = o.text ? ` "${o.text.length > 28 ? `${o.text.slice(0, 27)}…` : o.text}"` : ''
  return `<${o.tag}>${t} in ${where}`
}

export interface Hit {
  el: Element | null
  box: CommentBox // stage pixels
  target: CommentTarget
}

export function rectToStage(r: DOMRect, root: Element): CommentBox {
  const base = root.getBoundingClientRect()
  const k = base.width / STAGE_W || 1
  return { x: round((r.left - base.left) / k), y: round((r.top - base.top) / k), w: round(r.width / k), h: round(r.height / k) }
}

const round = (n: number) => Math.round(n * 10) / 10

export function describeElement(el: Element, root: Element, slideFile: string): CommentTarget {
  let anchor: Element = el
  while (!fiberOf(anchor) && anchor.parentElement && anchor !== root) anchor = anchor.parentElement
  const own = anchor.getAttribute('labsrc')
  const via: string[] = []
  const ups: string[] = []
  for (let f = fiberOf(anchor)?.return ?? null; f && f.stateNode !== root; f = f.return) {
    const at = f.memoizedProps?.labsrc
    if (!at) continue
    ups.push(at)
    if (typeof f.type !== 'string') via.unshift(`${componentName(f.type)}@${at}`)
  }
  const { src, own: elsewhere } = chooseSrc(own, ups, slideFile)
  const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined
  return { src, own: elsewhere, via, box: rectToStage(el.getBoundingClientRect(), root), text, label: labelFor({ via, tag: el.tagName.toLowerCase(), text, slideFile, own }) }
}

/** The slide root on show (never a slide on its way out). */
export const slideRoot = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-lab-slide]')

interface PickScene { parts?: { name: string; visible: boolean; box: CommentBox | null }[]; pick?: (x: number, y: number) => string | null; box?: CommentBox }

/**
 * The named part of a 3D scene under a stage point. A scene may offer `pick(x, y)` (the real ray hit); when it does not, the
 * smallest on-screen box of a visible named part that holds the point is the answer.
 */
export function partAt(x: number, y: number): { name: string; box: CommentBox } | null {
  for (const s of describeScenes() as unknown as PickScene[]) {
    if (s.box && (x < s.box.x || y < s.box.y || x > s.box.x + s.box.w || y > s.box.y + s.box.h)) continue
    const parts = (s.parts ?? []).filter((p) => p.visible && p.box)
    const named = s.pick?.(x, y)
    if (named) {
      const p = parts.find((q) => q.name === named)
      return { name: named, box: p?.box ?? s.box ?? { x, y, w: 1, h: 1 } }
    }
    let best: { name: string; box: CommentBox; area: number } | null = null
    for (const p of parts) {
      const b = p.box!
      if (x < b.x || y < b.y || x > b.x + b.w || y > b.y + b.h) continue
      const area = b.w * b.h
      if (!best || area < best.area) best = { name: p.name, box: b, area }
    }
    if (best) return { name: best.name, box: best.box }
  }
  return null
}

/**
 * Everything pickable under a client point, innermost first, each larger than the one before. Elements outside the slide
 * (the comment tools themselves) and the slide's own root are left out; wrappers with the same box and name as a child are folded in.
 */
export function chainAt(clientX: number, clientY: number, slideFile: string): Hit[] {
  const root = slideRoot()
  if (!root) return []
  const base = root.getBoundingClientRect()
  const k = base.width / STAGE_W || 1
  const sx = (clientX - base.left) / k
  const sy = (clientY - base.top) / k
  const hits = document.elementsFromPoint(clientX, clientY).filter((e) => e !== root && root.contains(e))
  const out: Hit[] = []
  const part = partAt(sx, sy)
  if (part) {
    const canvas = hits.find((e) => e.tagName === 'CANVAS')
    const base3d = canvas ? describeElement(canvas, root, slideFile) : null
    out.push({
      el: canvas ?? null,
      box: part.box,
      target: { src: base3d?.src ?? `${slideFile}:1:1`, own: base3d?.own, via: base3d?.via ?? [], box: part.box, part: part.name, label: labelFor({ via: [], tag: 'canvas', slideFile, part: part.name }) },
    })
  }
  const first = hits[0]
  if (!first) return out
  const seen = new Set<Element>()
  for (let el: Element | null = first; el && el !== root && root.contains(el); el = el.parentElement) {
    if (seen.has(el)) break
    seen.add(el)
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) continue
    const target = describeElement(el, root, slideFile)
    const prev = out[out.length - 1]
    if (prev && sameBox(prev.box, target.box) && prev.target.label === target.label) continue
    out.push({ el, box: target.box, target })
  }
  return out
}

const sameBox = (a: CommentBox, b: CommentBox) => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.w - b.w) < 2 && Math.abs(a.h - b.h) < 2
