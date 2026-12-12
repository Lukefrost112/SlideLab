// StackedBars maths: where each part starts and ends in its column. Pure.

export interface Segment { series: number; from: number; to: number; value: number }
export interface Column { category: string; segments: Segment[]; total: number }

/**
 * Stack `series[s][c]` for each column c, first series at the bottom. Values must be finite and not negative (parts of a whole).
 * `percent`: every column is scaled to 100, so segments show shares; a column that sums to 0 cannot be.
 */
export function stackColumns(categories: string[], series: { label: string; values: number[] }[], percent = false): Column[] {
  series.forEach((s) => {
    if (s.values.length !== categories.length) throw new Error(`<StackedBars> "${s.label}" has ${s.values.length} values for ${categories.length} categories (${categories.join(', ')})`)
    s.values.forEach((v, c) => {
      if (!Number.isFinite(v)) throw new Error(`<StackedBars> "${s.label}" at "${categories[c]}" is ${v}; values are finite numbers`)
      if (v < 0) throw new Error(`<StackedBars> "${s.label}" at "${categories[c]}" is ${v}; the parts of a whole cannot be negative. For values that go below zero use Plot with Bars.`)
    })
  })
  return categories.map((category, c) => {
    const sum = series.reduce((a, s) => a + s.values[c]!, 0)
    if (percent && sum === 0) throw new Error(`<StackedBars> the parts at "${category}" add up to 0, so there are no shares to show`)
    const k = percent ? 100 / sum : 1
    let y = 0
    const segments = series.map((s, i) => {
      const value = s.values[c]! * k
      const seg = { series: i, from: y, to: y + value, value: s.values[c]! }
      y += value
      return seg
    })
    return { category, segments, total: y }
  })
}

/** Largest column total, for the axis. */
export const maxTotal = (cols: Column[]) => Math.max(...cols.map((c) => c.total))
