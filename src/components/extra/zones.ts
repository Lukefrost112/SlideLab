// Zones maths: named ranges along one axis and where a value sits among them. Pure.

export interface ZoneSpec { from: number; to: number; label: string }

/** Throws unless the zones run from low to high, each starting where the one before ended (no gap, no overlap). */
export function validateZones(zones: readonly ZoneSpec[]): void {
  if (zones.length < 2 || zones.length > 6) throw new Error(`<Zones> takes 2 to 6 ranges, got ${zones.length}`)
  zones.forEach((z, i) => {
    if (!Number.isFinite(z.from) || !Number.isFinite(z.to)) throw new Error(`<Zones> range "${z.label}" has a limit that is not a finite number`)
    if (!(z.to > z.from)) throw new Error(`<Zones> range "${z.label}" runs from ${z.from} to ${z.to}; it must go up`)
    if (i > 0) {
      const prev = zones[i - 1]!
      if (z.from > prev.to) throw new Error(`<Zones> there is a gap between "${prev.label}" (ends at ${prev.to}) and "${z.label}" (starts at ${z.from}); every value must belong to a range`)
      if (z.from < prev.to) throw new Error(`<Zones> "${prev.label}" (ends at ${prev.to}) and "${z.label}" (starts at ${z.from}) overlap; each range starts where the one before ends`)
    }
  })
}

/** The domain the zones cover. */
export const zonesDomain = (zones: readonly ZoneSpec[]): [number, number] => [zones[0]!.from, zones[zones.length - 1]!.to]

/** Index of the range a value is in. A value on a boundary belongs to the upper range, except the very top, which belongs to the last. Throws outside the domain. */
export function zoneIndex(zones: readonly ZoneSpec[], v: number): number {
  const [lo, hi] = zonesDomain(zones)
  if (!Number.isFinite(v) || v < lo || v > hi) throw new Error(`<Zones> the value ${v} is outside the ranges (${lo} to ${hi})`)
  for (let i = zones.length - 1; i >= 0; i--) if (v >= zones[i]!.from) return i
  return 0
}

/**
 * Where a value sits along the bar, 0 to 1. Proportional: by value. `even`: every range gets the same width and the value is placed
 * inside its own range, so a narrow range (a thin danger band) stays readable.
 */
export function zoneFraction(zones: readonly ZoneSpec[], v: number, even = false): number {
  const i = zoneIndex(zones, v)
  const [lo, hi] = zonesDomain(zones)
  if (!even) return (v - lo) / (hi - lo)
  const z = zones[i]!
  return (i + (v - z.from) / (z.to - z.from)) / zones.length
}

/** Left edge and width of each range, as fractions of the bar. */
export function zoneSpans(zones: readonly ZoneSpec[], even = false): { x: number; w: number }[] {
  const [lo, hi] = zonesDomain(zones)
  return zones.map((z, i) => (even ? { x: i / zones.length, w: 1 / zones.length } : { x: (z.from - lo) / (hi - lo), w: (z.to - z.from) / (hi - lo) }))
}
