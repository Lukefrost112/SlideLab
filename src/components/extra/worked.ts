// WorkedExample maths: fill the symbols of a formula with numbers one at a time and compute the result. Pure.

export interface Quantity { symbol: string; value: number; unit?: string; at: string; label?: string; color?: string }

/** A number as TeX: plain when it is of everyday size, `a \times 10^{b}` when very large or small; 3 significant digits at most. */
export function texNumber(v: number): string {
  if (!Number.isFinite(v)) throw new Error(`<WorkedExample> ${v} is not a finite number`)
  if (v === 0) return '0'
  const a = Math.abs(v)
  const sign = v < 0 ? '-' : ''
  if (a >= 1e5 || a < 1e-3) {
    const [m, e] = v.toExponential(2).replace('+', '').split('e')
    const mant = String(Number(Math.abs(Number(m))))
    return `${sign}${mant}\\times 10^{${Number(e)}}`
  }
  const s = Number.isInteger(a) ? String(a) : String(Number(a.toPrecision(3)))
  return sign + s
}

/** The ids used in a template, in order: `{{m}}` -> `m`. */
export function placeholders(template: string): string[] {
  return [...template.matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)].map((m) => m[1]!)
}

/** Throws unless every placeholder has a quantity and every quantity is used, with finite values. */
export function validateWorked(template: string, quantities: Record<string, Quantity>): void {
  const used = placeholders(template)
  for (const id of used) if (!(id in quantities)) throw new Error(`<WorkedExample> the formula uses {{${id}}} but there is no quantity "${id}"; the quantities are ${Object.keys(quantities).join(', ') || '(none)'}`)
  for (const [id, q] of Object.entries(quantities)) {
    if (!used.includes(id)) throw new Error(`<WorkedExample> quantity "${id}" is not in the formula; put {{${id}}} where it belongs, or remove it`)
    if (!Number.isFinite(q.value)) throw new Error(`<WorkedExample> quantity "${id}" has value ${q.value}; it must be a finite number`)
  }
}

/**
 * The formula for one moment: each `{{id}}` whose quantity has been reached becomes its number with its unit, the others stay as the symbol.
 * Every part is wrapped as `\term{id}{...}` so it can be coloured and focused.
 */
export function fillTemplate(template: string, quantities: Record<string, Quantity>, reached: (at: string) => boolean): string {
  return template.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (_, id: string) => {
    const q = quantities[id]!
    const inner = reached(q.at) ? `${texNumber(q.value)}${q.unit ? `\\,${q.unit}` : ''}` : q.symbol
    return `\\term{${id}}{${inner}}`
  })
}

/** The result of the computation as TeX with its unit; throws if it is not a finite number. */
export function resultTex(values: Record<string, number>, compute: (v: Record<string, number>) => number, unit: string | undefined): { value: number; tex: string } {
  const value = compute(values)
  if (!Number.isFinite(value)) throw new Error(`<WorkedExample> the result is ${value}; check the formula and the values (a division by zero?)`)
  return { value, tex: `${texNumber(value)}${unit ? `\\,${unit}` : ''}` }
}
