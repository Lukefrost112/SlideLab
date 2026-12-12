// Matrix maths: which option wins each criterion, and how many criteria each option wins. Pure.

export interface MatrixCell { text: string; score: number }
export interface MatrixRow { label: string; values: MatrixCell[]; better?: 'higher' | 'lower' }

export function validateMatrix(options: readonly string[], rows: readonly MatrixRow[]): void {
  if (options.length < 2 || options.length > 5) throw new Error(`<Matrix> takes 2 to 5 options, got ${options.length}`)
  if (rows.length < 1 || rows.length > 8) throw new Error(`<Matrix> takes 1 to 8 criteria, got ${rows.length}`)
  rows.forEach((r) => {
    if (r.values.length !== options.length) throw new Error(`<Matrix> criterion "${r.label}" has ${r.values.length} values for ${options.length} options (${options.join(', ')})`)
    r.values.forEach((c, j) => { if (!Number.isFinite(c.score)) throw new Error(`<Matrix> criterion "${r.label}", option "${options[j]}": score ${c.score} is not a finite number`) })
    if (r.better !== undefined && r.better !== 'higher' && r.better !== 'lower') throw new Error(`<Matrix> criterion "${r.label}": better is "${String(r.better)}"; use "higher" or "lower"`)
  })
}

/** Indices of the winning option(s) of one criterion: the highest score, or the lowest when `better` is `lower`. Ties all win. */
export function winners(row: MatrixRow): number[] {
  const s = row.values.map((c) => c.score)
  const best = row.better === 'lower' ? Math.min(...s) : Math.max(...s)
  return s.flatMap((v, j) => (v === best ? [j] : []))
}

/** How many criteria each option wins (a tie counts for every tied option), and the option(s) with the most. */
export function tally(options: readonly string[], rows: readonly MatrixRow[]): { wins: number[]; best: number[] } {
  validateMatrix(options, rows)
  const wins = options.map(() => 0)
  for (const r of rows) for (const j of winners(r)) wins[j]!++
  const top = Math.max(...wins)
  return { wins, best: wins.flatMap((w, j) => (w === top ? [j] : [])) }
}
