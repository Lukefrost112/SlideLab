// Scale maths: things of very different size on one line, linear or logarithmic. Pure.
import { niceDomain } from '../chart/scales.ts'

export interface ScaleItem { name: string; value: number }
export type ScaleMode = 'log' | 'linear'

const PREFIX: Record<number, string> = { [-24]: 'y', [-21]: 'z', [-18]: 'a', [-15]: 'f', [-12]: 'p', [-9]: 'n', [-6]: 'µ', [-3]: 'm', 0: '', 3: 'k', 6: 'M', 9: 'G', 12: 'T', 15: 'P', 18: 'E' }
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const sup = (n: number) => (n < 0 ? '⁻' : '') + String(Math.abs(n)).split('').map((d) => SUP[Number(d)]).join('')

/** A number with 3 significant digits at most: `20 µm`, `1.5 kg`, `700 mm`. With `prefix` false the unit is left alone and big or small numbers use powers of ten: `3.6×10⁶ J`. */
export function formatValue(v: number, unit = '', prefix = true): string {
  if (!Number.isFinite(v)) throw new Error(`<Scale> ${v} is not a finite number`)
  if (v === 0) return unit ? `0 ${unit}` : '0'
  const a = Math.abs(v)
  const clean = (x: number) => String(Number(x.toPrecision(3)))
  if (prefix && unit) {
    const e3 = Math.max(-24, Math.min(18, Math.floor(Math.log10(a) / 3 + 1e-9) * 3))
    let m = v / Math.pow(10, e3)
    let e = e3
    if (Math.abs(Number(m.toPrecision(3))) >= 1000 && e < 18) { m /= 1000; e += 3 }
    return `${clean(m)} ${PREFIX[e]}${unit}`
  }
  if (a >= 1e6 || a < 1e-3) {
    const e = Math.floor(Math.log10(a) + 1e-9)
    const m = Number((v / Math.pow(10, e)).toPrecision(3))
    return `${m}×10${sup(e)}${unit ? ` ${unit}` : ''}`
  }
  return `${clean(v)}${unit ? ` ${unit}` : ''}`
}

export function validateScale(items: readonly ScaleItem[], mode: ScaleMode): void {
  if (items.length < 2 || items.length > 12) throw new Error(`<Scale> takes 2 to 12 things, got ${items.length}`)
  const names = new Set<string>()
  for (const it of items) {
    if (!Number.isFinite(it.value)) throw new Error(`<Scale> "${it.name}" has a value that is not a finite number`)
    if (mode === 'log' && !(it.value > 0)) throw new Error(`<Scale> "${it.name}" is ${it.value}; a logarithmic scale takes only values above zero (use mode="linear" for zero or negative values)`)
    if (mode === 'linear' && it.value < 0) throw new Error(`<Scale> "${it.name}" is ${it.value}; a linear scale starts at zero, values below it are not shown`)
    if (names.has(it.name)) throw new Error(`<Scale> the name "${it.name}" is used twice`)
    names.add(it.name)
  }
}

/** The range of the axis: whole powers of ten around the values for log (at least 2 decades), 0 to a nice top for linear. */
export function scaleDomain(items: readonly ScaleItem[], mode: ScaleMode): [number, number] {
  validateScale(items, mode)
  const vs = items.map((i) => i.value)
  if (mode === 'log') {
    let a = Math.floor(Math.log10(Math.min(...vs)) + 1e-9), b = Math.ceil(Math.log10(Math.max(...vs)) - 1e-9)
    if (b === a) b = a + 1
    return [Math.pow(10, a), Math.pow(10, b)]
  }
  return [0, niceDomain(0, Math.max(...vs))[1]]
}

/** Position of a value on the axis, 0 to 1. Log: equal ratios are equal distances. */
export function scalePos(v: number, domain: readonly [number, number], mode: ScaleMode): number {
  if (mode === 'log') {
    if (!(v > 0)) throw new Error(`<Scale> ${v} cannot be placed on a logarithmic axis`)
    return (Math.log10(v) - Math.log10(domain[0])) / (Math.log10(domain[1]) - Math.log10(domain[0]))
  }
  return (v - domain[0]) / (domain[1] - domain[0])
}

/** Values of the marks on the axis: every power of ten (log) or a round step (linear). */
export function scaleTicks(domain: readonly [number, number], mode: ScaleMode): number[] {
  if (mode === 'log') {
    const a = Math.round(Math.log10(domain[0])), b = Math.round(Math.log10(domain[1]))
    if (b - a > 14) throw new Error(`<Scale> the values span ${b - a} powers of ten; more than 14 cannot be read on one line. Split them over two scales.`)
    const out: number[] = []
    for (let e = a; e <= b; e++) out.push(Math.pow(10, e))
    return out
  }
  const step = (domain[1] - domain[0]) / 5
  const nice = niceDomain(domain[0], domain[1], 5)
  const s = (nice[1] - nice[0]) / Math.max(1, Math.round((nice[1] - nice[0]) / step))
  const out: number[] = []
  for (let v = nice[0]; v <= domain[1] + s * 1e-6; v += s) out.push(Number(v.toPrecision(12)))
  return out
}

export interface Placed { index: number; x: number; lane: number; side: 'above' | 'below'; x0: number; x1: number }

/**
 * Put the labels in lanes above and below the axis so that no two overlap and no leader line passes through another label.
 * Lanes are tried nearest first, alternating above and below. Throws when 4 lanes are not enough (more things crowded in one place than can be named).
 */
export function placeLabels(xs: readonly number[], widths: readonly number[], W: number, laneCount = 4, gap = 16): Placed[] {
  const order = xs.map((_, i) => i).sort((a, b) => xs[a]! - xs[b]!)
  const placed: Placed[] = []
  const clash = (p: Placed, q: Placed) => {
    if (p.side !== q.side) return false
    if (p.lane === q.lane) return p.x0 < q.x1 + gap && q.x0 < p.x1 + gap
    const [near, far] = p.lane < q.lane ? [p, q] : [q, p]
    return far.x > near.x0 - gap / 2 && far.x < near.x1 + gap / 2 // the far leader crosses the near label
  }
  for (const i of order) {
    const w = widths[i]!
    const x0 = Math.max(0, Math.min(W - w, xs[i]! - w / 2))
    let done = false
    for (let k = 0; k < laneCount && !done; k++) {
      const p: Placed = { index: i, x: xs[i]!, lane: Math.floor(k / 2), side: k % 2 === 0 ? 'above' : 'below', x0, x1: x0 + w }
      if (placed.every((q) => !clash(p, q))) { placed.push(p); done = true }
    }
    if (!done) throw new Error('<Scale> too many things crowd one place on the line to name them all; remove some, or use two scales')
  }
  return placed.sort((a, b) => a.index - b.index)
}

/** The value of `to` divided by the value of `from`. Throws on a name that is not among the things, or on the same name twice. */
export function ratioOf(items: readonly ScaleItem[], from: string, to: string): number {
  const a = items.find((i) => i.name === from), b = items.find((i) => i.name === to)
  if (!a) throw new Error(`<Scale> ratio.from "${from}" is not one of the things (${items.map((i) => i.name).join(', ')})`)
  if (!b) throw new Error(`<Scale> ratio.to "${to}" is not one of the things (${items.map((i) => i.name).join(', ')})`)
  if (a === b) throw new Error('<Scale> a ratio needs two different things')
  if (!(a.value > 0) || !(b.value > 0)) throw new Error('<Scale> a ratio needs values above zero')
  return b.value / a.value
}

/** `440 000×`, `2.5×`, `0.5×`: three significant digits, spaces between thousands. */
export function formatRatio(r: number): string {
  const x = Number(r.toPrecision(3))
  const [i, f] = String(x).includes('e') ? [String(Math.round(x)), undefined] : String(x).split('.')
  const grouped = i!.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${grouped}${f ? '.' + f : ''}\u00d7`
}
