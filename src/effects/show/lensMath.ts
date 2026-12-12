/**
 * Displacement of a thick lens at distance `rho` from its centre (0 centre, 1 rim), as a share of the radius: how far towards the centre the
 * glass looks. Zero at the centre, strongest near the rim (a bulge), none outside.
 */
export function lensPull(rho: number): number {
  if (rho >= 1) return 0
  const k = Math.max(0, rho)
  return 0.55 * (1 - Math.pow(1 - k, 2.2)) * (1 - 0.35 * k * k)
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
      img.data[o] = Math.round(128 + ux * pull * 127 * 1.8)
      img.data[o + 1] = Math.round(128 + uy * pull * 127 * 1.8)
      img.data[o + 2] = 128
      img.data[o + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c.toDataURL('image/png')
}
