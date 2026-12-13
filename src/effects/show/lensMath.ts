/** The biggest pull `lensPull` gives, as a share of the radius (used to scale the map). */
export const LENS_MAX = 0.3

/**
 * How far towards the centre the glass looks at distance `rho` from the middle (0 centre, 1 rim), as a share of the radius: a magnifier,
 * so the pull grows in step with the distance (1.7 times magnified), and drops away over the last part of the radius so that the glass meets
 * the unbent slide at the rim.
 */
export function lensPull(rho: number): number {
  if (rho <= 0 || rho >= 1) return 0
  const edge = rho < 0.8 ? 1 : 1 - ((rho - 0.8) / 0.2) ** 2
  return 0.3 * rho * edge * 1.0
}

/** A data URL of a displacement map for feDisplacementMap: red and green carry the pull towards the centre (128 is none). */
export function lensMap(size: number): string {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const img = g.createImageData(size, size)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5) / size * 2 - 1
      const dy = (y + 0.5) / size * 2 - 1
      const rho = Math.hypot(dx, dy)
      const pull = lensPull(rho)
      // sample towards the centre: the pixel shows what is nearer the middle, so it is magnified
      const ux = rho > 1e-6 ? -dx / rho : 0
      const uy = rho > 1e-6 ? -dy / rho : 0
      const o = (y * size + x) * 4
      img.data[o] = Math.round(128 + ux * (pull / LENS_MAX) * 127)
      img.data[o + 1] = Math.round(128 + uy * (pull / LENS_MAX) * 127)
      img.data[o + 2] = 128
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c.toDataURL('image/png')
}
