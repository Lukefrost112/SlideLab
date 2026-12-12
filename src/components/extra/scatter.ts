// Scatter maths: the least-squares line and where the group names go. Pure.

export interface Fit { slope: number; intercept: number; r2: number }

/** Ordinary least squares y = intercept + slope * x, with r squared. Needs at least 2 points with different x. */
export function linearFit(points: [number, number][]): Fit {
  const n = points.length
  if (n < 2) throw new Error(`<Scatter> a trend line needs at least 2 points, got ${n}`)
  const mx = points.reduce((a, p) => a + p[0], 0) / n
  const my = points.reduce((a, p) => a + p[1], 0) / n
  let sxx = 0, sxy = 0, syy = 0
  for (const [x, y] of points) {
    sxx += (x - mx) ** 2
    sxy += (x - mx) * (y - my)
    syy += (y - my) ** 2
  }
  if (sxx === 0) throw new Error('<Scatter> a trend line needs points with different x values')
  const slope = sxy / sxx
  return { slope, intercept: my - slope * mx, r2: syy === 0 ? 1 : (sxy * sxy) / (sxx * syy) }
}

export interface LabelBox { x: number; y: number; w: number; h: number }

/**
 * Name tags for groups, one per group, each centred above its group's highest point (`anchors`: x and top y in pixels, `widths`).
 * A tag that would sit on an earlier one (same stretch of x, less than its height apart) is moved up until it clears.
 * Returns the y of each tag's middle line.
 */
export function placeGroupTags(anchors: { x: number; y: number }[], widths: number[], height: number, lift: number): number[] {
  const placed: LabelBox[] = []
  const order = anchors.map((_, i) => i).sort((a, b) => anchors[b]!.y - anchors[a]!.y) // lowest group first
  const out = new Array<number>(anchors.length)
  for (const i of order) {
    let y = anchors[i]!.y - lift
    const x = anchors[i]!.x - widths[i]! / 2
    for (let guard = 0; guard < 20; guard++) {
      const hit = placed.find((b) => x < b.x + b.w && b.x < x + widths[i]! && Math.abs(b.y - y) < height)
      if (!hit) break
      y = hit.y - height
    }
    placed.push({ x, y, w: widths[i]!, h: height })
    out[i] = y
  }
  return out
}
