// The one thermal ramp of this deck: degrees Celsius to colour. Deep blue (cold), pale (comfortable), amber, red (hot).
// Everything saturated in the deck is taken from here, and it always means a temperature.
// The same stops are written as CSS variables in ../theme.css (--heat-*) for plain styling.

export const RAMP: readonly (readonly [number, string])[] = [
  [-20, '#1b3a8c'],
  [-5, '#2f6bc7'],
  [10, '#7fb0e0'],
  [24, '#dfe8ec'],
  [32, '#f1e2b4'],
  [42, '#f4b63f'],
  [55, '#ec6a2f'],
  [70, '#cf2a24'],
  [90, '#8f1520'],
]

const rgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const hex = (c: number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/** Colour of the ramp at `t` degrees Celsius. */
export function tempColor(t: number): string {
  if (t <= RAMP[0]![0]) return RAMP[0]![1]
  for (let i = 1; i < RAMP.length; i++) {
    const [t1, c1] = RAMP[i]!
    if (t <= t1) {
      const [t0, c0] = RAMP[i - 1]!
      const f = (t - t0) / (t1 - t0)
      const a = rgb(c0), b = rgb(c1)
      return hex(a.map((v, k) => v + (b[k]! - v) * f))
    }
  }
  return RAMP.at(-1)![1]
}

/** A CSS gradient of the ramp between two temperatures, cold at the start. */
export function rampGradient(from: number, to: number, direction: 'to top' | 'to right' = 'to top'): string {
  const stops: string[] = []
  const n = 24
  for (let i = 0; i <= n; i++) {
    const t = from + ((to - from) * i) / n
    stops.push(`${tempColor(t)} ${((i / n) * 100).toFixed(1)}%`)
  }
  return `linear-gradient(${direction}, ${stops.join(', ')})`
}

/** The ramp between two temperatures as a list of colours, cold first, for a 3D `heat` or `FlowPath` ramp. A colour at a given temperature is the one the thermometer and the charts show. */
export function rampStops(from: number, to: number, n = 10): string[] {
  return Array.from({ length: n }, (_, i) => tempColor(from + ((to - from) * i) / (n - 1)))
}
