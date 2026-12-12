// Pure helpers for Morph: boxes, colours, and the transform that makes one box look like another.

export interface Box { x: number; y: number; w: number; h: number }
export type Rgba = [number, number, number, number]

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function lerpBox(a: Box, b: Box, t: number): Box {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), w: lerp(a.w, b.w, t), h: lerp(a.h, b.h, t) }
}

export function sameBox(a: Box, b: Box, tol = 0.75): boolean {
  return Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol && Math.abs(a.w - b.w) <= tol && Math.abs(a.h - b.h) <= tol
}

/** CSS transform that makes an element laid out in `natural` appear in `shown` (origin: top left). */
export function boxTransform(natural: Box, shown: Box): string {
  const sx = natural.w > 0 ? shown.w / natural.w : 1
  const sy = natural.h > 0 ? shown.h / natural.h : 1
  const r = (n: number) => Math.round(n * 1000) / 1000
  return `translate(${r(shown.x - natural.x)}px, ${r(shown.y - natural.y)}px) scale(${r(sx)}, ${r(sy)})`
}

/** True when a flight between the boxes would stretch content noticeably (the aspect ratios differ). */
export function stretches(a: Box, b: Box): boolean {
  if (a.w <= 0 || a.h <= 0 || b.w <= 0 || b.h <= 0) return false
  return Math.abs(Math.log(a.w / a.h / (b.w / b.h))) > 0.22
}

export function smooth(a: number, b: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

export function parseColor(s: string): Rgba | null {
  const m = /^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(s.trim())
  if (!m) return null
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4])
  return [Number(m[1]), Number(m[2]), Number(m[3]), a]
}

export function lerpColor(a: Rgba, b: Rgba, t: number): Rgba {
  // A transparent end borrows the other end's colour so that "nothing to something" does not pass through grey.
  const from: Rgba = a[3] === 0 ? [b[0], b[1], b[2], 0] : a
  const to: Rgba = b[3] === 0 ? [a[0], a[1], a[2], 0] : b
  return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t), lerp(from[3], to[3], t)]
}

export function css(c: Rgba): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${Math.round(c[3] * 1000) / 1000})`
}
