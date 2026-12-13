import { useStep } from '../../core/steps.ts'
import { Tex } from '../Tex.tsx'
import type { TermDef, TexProps } from '../Tex.tsx'
import { fillTemplate, resultTex, texNumber, validateWorked } from './worked.ts'
import type { Quantity } from './worked.ts'

export type { Quantity } from './worked.ts'

export interface WorkedExampleProps {
  /**
   * The formula as one aligned line, with `{{id}}` where a quantity goes: `Q &= {{m}} \cdot {{c}} \cdot {{dT}}`.
   * Until its step a quantity shows as its symbol; from its step on, as its number with its unit.
   */
  formula: string
  /** Every `{{id}}` of the formula, each with the symbol (TeX), the value, the unit (TeX), the step at which it is filled in, and what it means. */
  quantities: Record<string, Quantity>
  /** The answer: computed from the values, written on a second line with its unit at its step. */
  result: {
    /** Computes the result from `{ id: value }`. */
    compute: (values: Record<string, number>) => number
    /** Unit as TeX: `\text{J}`. */
    unit?: string
    /** Step at which it appears. */
    at: string
    /** What it means, written under the formula. */
    label?: string
  }
  size?: TexProps['size']
}

/** A formula whose symbols get their numbers one after the other, then the result with its unit. Built on `Tex`; the result is computed, not typed. */
export function WorkedExample(props: WorkedExampleProps) {
  validateWorked(props.formula, props.quantities)
  const step = useStep()
  const ids = Object.keys(props.quantities)
  const values = Object.fromEntries(ids.map((id) => [id, props.quantities[id]!.value]))
  const res = resultTex(values, props.result.compute, props.result.unit)
  const filled = fillTemplate(props.formula, props.quantities, (at) => step.reached(at))
  const terms: Record<string, TermDef> = {}
  ids.forEach((id, i) => { const q = props.quantities[id]!; terms[id] = { color: q.color ?? `series-${(i % 6) + 1}`, label: q.label } })
  terms.result = { color: 'fg', label: props.result.label }
  return (
    <Tex
      size={props.size ?? 'large'}
      terms={terms}
      lines={[
        { tex: filled },
        { tex: `&= \\term{result}{${res.tex}}`, at: props.result.at },
      ]}
    />
  )
}
export { texNumber }
