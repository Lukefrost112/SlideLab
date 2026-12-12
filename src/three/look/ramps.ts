import type { RampName } from '../rig/types.ts'

// Colour ramps for heat and flow. Ten sRGB stops each, shared by the shader and by the DOM legend so they always agree.
// thermal and viridis are sampled from the perceptually uniform maps of the same names (thermal is "inferno" without its near-black end).

export const RAMPS: Record<RampName, string[]> = {
  thermal: ['#2d1a6e', '#5b1b84', '#8a2480', '#b73779', '#dc4f5d', '#f06e3a', '#f9962a', '#fbbd2e', '#f6e05c', '#fcf9a6'],
  coolant: ['#1f5fd0', '#2b86d9', '#31abd6', '#60cdb6', '#a6dc8a', '#e5de6a', '#f5bb4a', '#f58d3a', '#ec5f34', '#d2362f'],
  viridis: ['#440154', '#482878', '#3e4a89', '#31688e', '#26828e', '#1f9e89', '#35b779', '#6dcd59', '#b4de2c', '#fde725'],
  diverging: ['#2c5aa8', '#4c85c4', '#86b3da', '#c3d9ea', '#eef2f4', '#f4d7c4', '#eba98a', '#d97a5e', '#bd4a3a', '#8f2327'],
}
export const RAMP_STOPS = 10

export function rampCss(name: RampName, direction: 'to top' | 'to right' = 'to top'): string {
  const s = RAMPS[name]
  return `linear-gradient(${direction}, ${s.map((c, i) => `${c} ${Math.round((i / (s.length - 1)) * 100)}%`).join(', ')})`
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** sRGB colour of the ramp at t in 0..1, as a CSS string (used for flow lines and labels, not for the shader). */
export function rampColor(name: RampName, t: number): [number, number, number] {
  const s = RAMPS[name]
  const x = Math.min(1, Math.max(0, t)) * (s.length - 1)
  const i = Math.min(s.length - 2, Math.floor(x))
  const a = hex(s[i]!)
  const b = hex(s[i + 1]!)
  const f = x - i
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]
}
