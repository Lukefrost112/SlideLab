// Numbers for the stage: rounded sensibly, the same way every time, no minus sign on a zero.

const THIN = ' '

/** 12 345 for values from 10000 up (thin space), so that long numbers read at a glance. */
function group(s: string): string {
  const [int, frac] = s.split('.')
  const neg = int!.startsWith('-')
  const digits = neg ? int!.slice(1) : int!
  const g = digits.length >= 5 ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, THIN) : digits
  return `${neg ? '-' : ''}${g}${frac !== undefined ? `.${frac}` : ''}`
}

/**
 * `sig` significant figures (default 3), but never fewer digits than the integer part: 1234 stays 1234, 12.34 is 12.3, 0.01234 is 0.0123.
 * With `decimals` the number of decimals is fixed instead. NaN and infinity give a dash.
 */
export function formatNumber(v: number, o: { sig?: number; decimals?: number } = {}): string {
  if (!Number.isFinite(v)) return '–'
  let s: string
  if (v === 0 && o.decimals === undefined) return '0'
  if (o.decimals !== undefined) {
    s = v.toFixed(o.decimals)
  } else {
    const sig = o.sig ?? 3
    const decimalsFor = (x: number) => (x === 0 ? Math.max(0, sig - 1) : Math.max(0, sig - 1 - Math.floor(Math.log10(Math.abs(x)))))
    let d = decimalsFor(v)
    s = v.toFixed(d)
    const again = decimalsFor(Number(s)) // 9.996 became 10.00: ten needs one decimal less
    if (again !== d) {
      d = again
      s = v.toFixed(d)
    }
  }
  if (Number(s) === 0) s = s.replace('-', '')
  return group(s)
}

/** What formatRatio says when there is nothing to compare. */
export const SAME = '='

/** "x4.0", "x0.50", "x12": how many times as large as the reference. null when the reference is zero. */
export function formatRatio(value: number, reference: number): string | null {
  if (!Number.isFinite(value) || !Number.isFinite(reference) || reference === 0) return null
  const r = value / reference
  if (Math.abs(r - 1) < 0.005) return SAME
  const body = r >= 10 ? r.toFixed(0) : r >= 1 ? r.toFixed(1) : r.toFixed(2)
  return `×${body}`
}

/** Round tick values between min and max: about `count` of them, steps of 1, 2 or 5 times a power of ten. */
export function niceTicks(min: number, max: number, count: number): number[] {
  const raw = (max - min) / Math.max(1, count)
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999) ?? 10 * mag
  const first = Math.ceil(min / step - 1e-9) * step
  const out: number[] = []
  for (let v = first, i = 0; v <= max + step * 1e-9 && i < 100; v = first + ++i * step) {
    out.push(Number(v.toPrecision(12)))
  }
  return out
}
