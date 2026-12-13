// LayerStack layout: heights of layers, boundaries, and the curve through them. Pure.

export interface LayerBand { index: number; y: number; h: number }

/**
 * Heights of the layers in a column `height` tall, top to bottom, with `gap` between layers.
 * `toScale`: heights are exactly proportional to thickness.
 * Otherwise heights follow the square root of the thickness and no layer is thinner than `minH`, so thin layers stay visible.
 */
export function layerBands(thickness: number[], height: number, opts: { toScale: boolean; minH?: number; gap?: number }): LayerBand[] {
  if (thickness.length === 0) throw new Error('<LayerStack> needs at least one layer')
  thickness.forEach((t, i) => {
    if (!(t > 0) || !Number.isFinite(t)) throw new Error(`<LayerStack> layer ${i} has thickness ${t}; thickness must be a number above 0`)
  })
  const gap = opts.gap ?? 0
  const room = height - gap * (thickness.length - 1)
  let heights: number[]
  if (opts.toScale) {
    const sum = thickness.reduce((a, b) => a + b, 0)
    heights = thickness.map((t) => (t / sum) * room)
  } else {
    const minH = Math.min(opts.minH ?? 84, room / thickness.length)
    const w = thickness.map((t) => Math.sqrt(t))
    // water-filling: layers whose share is below minH are pinned to minH, the rest share what is left in proportion
    const pinned = new Set<number>()
    heights = w.map(() => 0)
    for (let round = 0; round <= thickness.length; round++) {
      const free = w.map((_, i) => i).filter((i) => !pinned.has(i))
      const left = room - pinned.size * minH
      const sw = free.reduce((a, i) => a + w[i]!, 0)
      let again = false
      for (const i of free) {
        heights[i] = (w[i]! / sw) * left
        if (heights[i]! < minH - 1e-9) { pinned.add(i); again = true }
      }
      for (const i of pinned) heights[i] = minH
      if (!again) break
    }
  }
  let y = 0
  return heights.map((h, index) => {
    const band = { index, y, h }
    y += h + gap
    return band
  })
}

/** Where the boundaries between layers lie (n + 1 values: the top, between every pair, the bottom). */
export function boundaries(bands: LayerBand[]): number[] {
  return [bands[0]!.y, ...bands.map((b) => b.y + b.h)]
}

/** Points of a curve that has one value at each boundary: [value, y]. Straight between boundaries, which is what steady conduction does inside a layer. */
export function curvePoints(values: number[], bands: LayerBand[]): [number, number][] {
  if (values.length !== bands.length + 1) {
    throw new Error(`<LayerStack> curve has ${values.length} values but ${bands.length} layers need ${bands.length + 1}: one at the top, one between every pair of layers and one at the bottom`)
  }
  values.forEach((v, i) => {
    if (!Number.isFinite(v)) throw new Error(`<LayerStack> curve value ${i} is ${v}; values must be finite numbers`)
  })
  const ys = boundaries(bands)
  return values.map((v, i) => [v, ys[i]!])
}

/** Total thickness. */
export const totalThickness = (t: number[]) => t.reduce((a, b) => a + b, 0)
