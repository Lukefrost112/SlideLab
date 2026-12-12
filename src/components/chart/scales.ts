// Pure maths for charts: scales, ticks, number and date formatting, label spreading. No React here.

export type ScaleKind = 'linear' | 'log' | 'time' | 'band'

export interface Scale {
  kind: Exclude<ScaleKind, 'band'>
  domain: [number, number]
  range: [number, number]
  (v: number): number
}

export function makeScale(kind: Exclude<ScaleKind, 'band'>, domain: [number, number], range: [number, number]): Scale {
  const [d0, d1] = domain
  const [r0, r1] = range
  let f: (v: number) => number
  if (kind === 'log') {
    if (d0 <= 0 || d1 <= 0) throw new Error(`A log axis needs a domain above 0, got [${d0}, ${d1}]`)
    const a = Math.log10(d0), b = Math.log10(d1)
    f = (v) => r0 + ((Math.log10(Math.max(v, Number.MIN_VALUE)) - a) / (b - a)) * (r1 - r0)
  } else {
    f = (v) => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0)
  }
  return Object.assign((v: number) => f(v), { kind, domain, range })
}

/** A step of 1, 2 or 5 times a power of ten, close to span / count. */
export function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count)
  const pow = Math.pow(10, Math.floor(Math.log10(raw)))
  const m = raw / pow
  const nice = m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10
  return nice * pow
}

const fix = (v: number, step: number) => Number(v.toFixed(Math.max(0, -Math.floor(Math.log10(step)) + 2)))

export function linearTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo]
  const step = niceStep(hi - lo, count)
  const out: number[] = []
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + step * 1e-9; v += step) out.push(fix(v, step))
  return out
}

/** Round a domain outwards to tick values. */
export function niceDomain(lo: number, hi: number, count = 5): [number, number] {
  if (lo === hi) return [lo - 1, hi + 1]
  const step = niceStep(hi - lo, count)
  return [fix(Math.floor(lo / step + 1e-9) * step, step), fix(Math.ceil(hi / step - 1e-9) * step, step)]
}

export function logTicks(lo: number, hi: number): number[] {
  const a = Math.floor(Math.log10(lo) + 1e-9), b = Math.ceil(Math.log10(hi) - 1e-9)
  const out: number[] = []
  for (let e = a; e <= b; e++) out.push(Math.pow(10, e))
  return out.filter((v) => v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9))
}

// ---- time (UTC) ----
const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR
type Unit = 'ms' | 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'
const STEPS: { unit: Unit; every: number; approx: number }[] = [
  { unit: 'second', every: 1, approx: SEC }, { unit: 'second', every: 5, approx: 5 * SEC }, { unit: 'second', every: 15, approx: 15 * SEC },
  { unit: 'minute', every: 1, approx: MIN }, { unit: 'minute', every: 5, approx: 5 * MIN }, { unit: 'minute', every: 15, approx: 15 * MIN },
  { unit: 'hour', every: 1, approx: HOUR }, { unit: 'hour', every: 3, approx: 3 * HOUR }, { unit: 'hour', every: 6, approx: 6 * HOUR }, { unit: 'hour', every: 12, approx: 12 * HOUR },
  { unit: 'day', every: 1, approx: DAY }, { unit: 'day', every: 7, approx: 7 * DAY },
  { unit: 'month', every: 1, approx: 30.4 * DAY }, { unit: 'month', every: 3, approx: 91 * DAY }, { unit: 'month', every: 6, approx: 182 * DAY },
  { unit: 'year', every: 1, approx: 365.25 * DAY },
]

export function timeTicks(lo: number, hi: number, count = 6): { ticks: number[]; unit: Unit; every: number } {
  const target = (hi - lo) / count
  let pick = STEPS.find((s) => s.approx >= target * 0.7) ?? STEPS.at(-1)!
  let every = pick.every
  let unit = pick.unit
  if (unit === 'year' && target > pick.approx * 1.5) {
    every = niceStep((hi - lo) / (365.25 * DAY), count)
    every = Math.max(1, Math.round(every))
  }
  const out: number[] = []
  const d = new Date(lo)
  if (unit === 'year') {
    for (let y = Math.ceil(d.getUTCFullYear() / every) * every; ; y += every) {
      const t = Date.UTC(y, 0, 1)
      if (t > hi) break
      if (t >= lo) out.push(t)
    }
  } else if (unit === 'month') {
    let y = d.getUTCFullYear(), m = Math.ceil(d.getUTCMonth() / every) * every
    for (;;) {
      const t = Date.UTC(y + Math.floor(m / 12), m % 12, 1)
      if (t > hi) break
      if (t >= lo) out.push(t)
      m += every
    }
  } else {
    const size = pick.approx
    for (let t = Math.ceil(lo / size) * size; t <= hi; t += size) out.push(t)
    if (unit === 'day' && every === 7) pick = STEPS.find((s) => s.unit === 'day' && s.every === 7)!
  }
  return { ticks: out, unit, every }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const p2 = (n: number) => String(n).padStart(2, '0')
export function formatTime(t: number, unit: Unit): string {
  const d = new Date(t)
  switch (unit) {
    case 'year': return String(d.getUTCFullYear())
    case 'month': return d.getUTCMonth() === 0 ? String(d.getUTCFullYear()) : MONTHS[d.getUTCMonth()]!
    case 'day': return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`
    case 'hour': case 'minute': return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`
    default: return `${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`
  }
}

// ---- numbers ----
/** 1200 -> "1,200"; with `compact`, 1200000 -> "1.2M". Decimals follow the tick step so labels agree. */
export function formatNumber(v: number, step = 1, compact = false): string {
  if (compact) {
    const a = Math.abs(v)
    for (const [size, suffix] of [[1e12, 'T'], [1e9, 'G'], [1e6, 'M'], [1e3, 'k']] as const) {
      if (a >= size) return `${trim(v / size)}${suffix}`
    }
  }
  const decimals = Math.max(0, Math.min(6, -Math.floor(Math.log10(step) + 1e-9)))
  return v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).replace('-', '−')
}
const trim = (v: number) => String(Number(v.toFixed(2)))

/** Axis ticks with labels, for any scale kind. */
export function axisTicks(kind: 'linear' | 'log' | 'time', domain: [number, number], count: number, compact: boolean, format?: (v: number) => string): { value: number; label: string }[] {
  const [lo, hi] = domain
  if (kind === 'log') return logTicks(lo, hi).map((v) => ({ value: v, label: format ? format(v) : formatNumber(v, v < 1 ? v : 1, v >= 1000 || compact) }))
  if (kind === 'time') {
    const { ticks, unit } = timeTicks(lo, hi, count)
    return ticks.map((v) => ({ value: v, label: format ? format(v) : formatTime(v, unit) }))
  }
  const step = niceStep(hi - lo, count)
  return linearTicks(lo, hi, count).map((v) => ({ value: v, label: format ? format(v) : formatNumber(v, step, compact) }))
}

/** Place labels at wanted y positions without letting them touch: keeps order, pushes apart, stays inside [lo, hi]. */
export function spreadLabels(wanted: number[], minGap: number, lo: number, hi: number): number[] {
  const idx = wanted.map((_, i) => i).sort((a, b) => wanted[a]! - wanted[b]!)
  const pos = idx.map((i) => wanted[i]!)
  for (let pass = 0; pass < 50; pass++) {
    let moved = false
    for (let k = 1; k < pos.length; k++) {
      const gap = pos[k]! - pos[k - 1]!
      if (gap < minGap - 1e-6) {
        const push = (minGap - gap) / 2
        pos[k - 1]! -= push
        pos[k]! += push
        moved = true
      }
    }
    if (pos.length) {
      if (pos[0]! < lo) { pos[0] = lo; moved = true }
      if (pos.at(-1)! > hi) { pos[pos.length - 1] = hi; moved = true }
    }
    if (!moved) break
  }
  const out = new Array<number>(wanted.length)
  idx.forEach((orig, k) => { out[orig] = pos[k]! })
  return out
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v))

/**
 * Room to the right of a plot for direct labels at line ends: the dot and gap (24), the text (about 20.5 px a character for a
 * 30 px semibold label, which covers the widest theme font) and a little air. Capped, so a long label wraps its own problem.
 */
export function labelRoom(labels: string[]): number {
  if (labels.length === 0) return 0
  return Math.min(380, Math.max(...labels.map((l) => l.length)) * 20.5 + 56)
}
