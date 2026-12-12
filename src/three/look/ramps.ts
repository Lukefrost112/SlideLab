import type { RampName } from '../rig/types.ts'

// Colour ramps for heat and flow. Ten sRGB stops each, shared by the shader and by the DOM legend so they always agree.
// thermal and viridis are sampled from the perceptually uniform maps of the same names (thermal is "inferno" without its near-black end).

// One ramp for every temperature, heat and flow alike: deep blue (cold), pale (comfortable), amber, red (hot).
const TEMPERATURE = ['#1b3a8c', '#2f6bc7', '#7fb0e0', '#dfe8ec', '#f1e2b4', '#f4b63f', '#ec6a2f', '#cf2a24', '#a01a22', '#8f1520']
export const RAMPS: Record<RampName, string[]> = {
  thermal: TEMPERATURE,
  coolant: TEMPERATURE,
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6dcd59', '#b4de2c', '#fde725'],
  diverging: ['#2c5aa8', '#4c85c4', '#86b3da', '#c3d9ea', '#eef2f4', '#f4d7c4', '#eba98a', '#d97a5e', '#bd4a3a', '#8f2327'],
}
export const RAMP_STOPS = 10

/** A ramp is a name, or its own list of colours (hex or CSS variables such as 'var(--heat-0)'), cold first. Always comes out as 10 hex stops. */
export type RampSpec = RampName | string[]

export function resolveRamp(r: RampSpec, cssVar?: (name: string) => string): string[] {
  if (typeof r === 'string') {
    const named = RAMPS[r]
    if (!named) throw new Error(`Unknown ramp "${r}". Ramps: ${Object.keys(RAMPS).join(', ')}, or a list of colours`)
    return named
  }
  if (r.length < 2) throw new Error('A ramp needs at least two colours')
  const stops = r.map((c) => {
    const v = /^var\((--[\w-]+)\)$/.exec(c.trim())
    const out = v ? (cssVar?.(v[1]!) ?? '').trim() : c.trim()
    if (!/^#[0-9a-f]{6}$/i.test(out)) throw new Error(`Ramp colour "${c}" is not a #rrggbb colour${v ? ' (the CSS variable is not set to one)' : ''}`)
    return out
  })
  return Array.from({ length: RAMP_STOPS }, (_, i) => mixHex(stops, i / (RAMP_STOPS - 1)))
}

function mixHex(stops: string[], t: number): string {
  const x = t * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const a = hex(stops[i]!), b = hex(stops[i + 1]!), f = x - i
  return '#' + [0, 1, 2].map((k) => Math.round(a[k]! + (b[k]! - a[k]!) * f).toString(16).padStart(2, '0')).join('')
}

export function rampCss(name: RampSpec, direction: 'to top' | 'to right' = 'to top'): string {
  const s = resolveRamp(name, readCssVar)
  return `linear-gradient(${direction}, ${s.map((c, i) => `${c} ${Math.round((i / (s.length - 1)) * 100)}%`).join(', ')})`
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** sRGB colour of the ramp at t in 0..1, as a CSS string (used for flow lines and labels, not for the shader). */
export function rampColor(name: RampSpec, t: number): [number, number, number] {
  const s = resolveRamp(name, readCssVar)
  const x = Math.min(1, Math.max(0, t)) * (s.length - 1)
  const i = Math.min(s.length - 2, Math.floor(x))
  const a = hex(s[i]!)
  const b = hex(s[i + 1]!)
  const f = x - i
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}

function readCssVar(name: string): string {
  return typeof document === 'undefined' ? '' : getComputedStyle(document.querySelector('[data-lab-slide]') ?? document.documentElement).getPropertyValue(name)
}
