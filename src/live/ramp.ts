// The temperature ramp: the theme's sequential colours (--seq-1 ... --seq-7), blended between neighbours.
// Use it for temperatures and for nothing else: colour must keep one meaning in a deck.

const STOPS = 7

/** CSS colour for fraction f (0 = coolest, 1 = hottest; out-of-range values are held at the ends). */
export function rampColor(f: number): string {
  const x = Math.min(1, Math.max(0, Number.isFinite(f) ? f : 0)) * (STOPS - 1)
  const i = Math.min(STOPS - 2, Math.floor(x))
  const pct = Math.round((x - i) * 1000) / 10
  if (pct === 0) return `var(--seq-${i + 1})`
  if (pct === 100) return `var(--seq-${i + 2})`
  return `color-mix(in oklab, var(--seq-${i + 2}) ${pct}%, var(--seq-${i + 1}))`
}

/** Where a temperature sits between the ends of a fixed scale. A fixed scale is what makes colours comparable between drags. */
export function rampFraction(value: number, domain: readonly [number, number]): number {
  return (value - domain[0]) / (domain[1] - domain[0])
}

/** A CSS gradient along the whole ramp, for legends. */
export const RAMP_GRADIENT = `linear-gradient(in oklab to right, ${Array.from({ length: STOPS }, (_, i) => `var(--seq-${i + 1})`).join(', ')})`
