// defineModel: inputs a presenter can drag, and everything that follows from them by calculation.
// Pure: nothing here knows about React, the clock or the page.

export interface InputDef {
  label: string
  unit?: string
  min: number
  max: number
  /** Smallest change a drag or an arrow key makes. Values snap to min + k step. */
  step: number
  /** The value the model starts with, and the one a step uses unless it says otherwise. */
  value: number
}
export type Point = readonly [x: number, y: number]
/** A number; `null` for "does not happen here" (the limit is never reached); or a curve of [x, y] points. */
export type OutputValue = number | null | readonly Point[]
export type Values<I> = { [K in keyof I]: number }

export interface ModelDef<I extends Record<string, InputDef>, O extends Record<string, OutputValue>> {
  /** Names the model for `onModelChange` and error messages. Default: model-1, model-2, ... in order of definition. */
  name?: string
  inputs: I
  /** Pure. Everything that follows from the inputs. SI units inside, convert for display in the Readout's `scale`. */
  outputs: (inputs: Values<I>) => O
  /** Units of the scalar outputs, for Readout: `{ heat: 'W' }`. */
  units?: { [K in keyof O]?: string }
}

export interface LiveModel<I extends Record<string, InputDef> = Record<string, InputDef>, O extends Record<string, OutputValue> = Record<string, OutputValue>> {
  readonly id: string
  readonly inputs: I
  readonly units: { [K in keyof O]?: string }
  readonly inputNames: (keyof I & string)[]
  /** Smallest and largest value each scalar output takes over the corners of the input ranges (seen when the model was defined). */
  readonly ranges: { [K in keyof O]?: [number, number] }
  defaults(): Values<I>
  /** Outputs for these inputs, checked: a name that is missing, or a value that is not a finite number, throws an error that says which. */
  compute(values: Values<I>): O
}

let counter = 0

function isFiniteNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

function describe(values: Record<string, number>): string {
  return Object.entries(values).map(([k, v]) => `${k}=${v}`).join(', ')
}

function checkInputs(id: string, inputs: Record<string, InputDef>): void {
  const names = Object.keys(inputs)
  if (names.length === 0) throw new Error(`defineModel "${id}": inputs is empty`)
  for (const [name, d] of Object.entries(inputs)) {
    const where = `defineModel "${id}": input "${name}"`
    if (typeof d.label !== 'string' || d.label === '') throw new Error(`${where} needs a label`)
    for (const key of ['min', 'max', 'step', 'value'] as const) {
      if (!isFiniteNumber(d[key])) throw new Error(`${where}: ${key} must be a finite number, got ${String(d[key])}`)
    }
    if (!(d.min < d.max)) throw new Error(`${where}: min (${d.min}) must be below max (${d.max})`)
    if (!(d.step > 0)) throw new Error(`${where}: step must be above 0, got ${d.step}`)
    if (d.step > d.max - d.min) throw new Error(`${where}: step (${d.step}) is larger than the range ${d.min}..${d.max}`)
    if (d.value < d.min || d.value > d.max) throw new Error(`${where}: value ${d.value} is outside ${d.min}..${d.max}`)
  }
}

function checkOutputs<O extends Record<string, OutputValue>>(id: string, out: O, values: Record<string, number>): void {
  if (typeof out !== 'object' || out === null) throw new Error(`defineModel "${id}": outputs() must return an object, got ${String(out)} (inputs: ${describe(values)})`)
  for (const [name, v] of Object.entries(out)) {
    const where = `defineModel "${id}": output "${name}" (inputs: ${describe(values)})`
    if (v === null) continue
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new Error(`${where} is ${v}, not a finite number. Return null for "does not happen".`)
    } else if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) {
        const p = v[i] as Point | undefined
        if (!Array.isArray(p) || p.length !== 2 || !isFiniteNumber(p[0]) || !isFiniteNumber(p[1])) {
          throw new Error(`${where}: point ${i} is ${JSON.stringify(p)}, not a pair of finite numbers [x, y]`)
        }
      }
    } else {
      throw new Error(`${where} must be a number, null or a list of [x, y] points, got ${typeof v}`)
    }
  }
}

/** Every input at min or max (all combinations, up to 64; with more inputs, one at a time), plus the defaults and the middle. */
function probePoints<I extends Record<string, InputDef>>(inputs: I): Values<I>[] {
  const names = Object.keys(inputs)
  const def = Object.fromEntries(names.map((n) => [n, inputs[n]!.value])) as Values<I>
  const mid = Object.fromEntries(names.map((n) => [n, (inputs[n]!.min + inputs[n]!.max) / 2])) as Values<I>
  const out: Values<I>[] = [def, mid]
  if (names.length <= 6) {
    for (let mask = 0; mask < 1 << names.length; mask++) {
      out.push(Object.fromEntries(names.map((n, i) => [n, mask & (1 << i) ? inputs[n]!.max : inputs[n]!.min])) as Values<I>)
    }
  } else {
    for (const n of names) {
      out.push({ ...def, [n]: inputs[n]!.min }, { ...def, [n]: inputs[n]!.max })
    }
  }
  return out
}

/**
 * Describe a model. It checks itself right away, at the defaults, the middle and every corner of the input ranges:
 * a bad definition throws when the slide file loads, not while somebody drags in front of an audience.
 */
export function defineModel<I extends Record<string, InputDef>, O extends Record<string, OutputValue>>(def: ModelDef<I, O>): LiveModel<I, O> {
  const id = def.name ?? `model-${++counter}`
  checkInputs(id, def.inputs)
  const inputNames = Object.keys(def.inputs) as (keyof I & string)[]
  const ranges: { [K in keyof O]?: [number, number] } = {}
  let names: string[] | null = null
  const run = (values: Values<I>): O => {
    const out = def.outputs(values)
    checkOutputs(id, out, values)
    const keys = Object.keys(out)
    if (names && (keys.length !== names.length || keys.some((k) => !names!.includes(k)))) {
      throw new Error(`defineModel "${id}": outputs() returned ${keys.join(', ')} for inputs ${describe(values)}, but ${names.join(', ')} before. The names must not change.`)
    }
    names ??= keys
    return out
  }
  for (const p of probePoints(def.inputs)) {
    const out = run(p)
    for (const [k, v] of Object.entries(out)) {
      if (typeof v !== 'number') continue
      const r = (ranges as Record<string, [number, number] | undefined>)[k]
      ;(ranges as Record<string, [number, number]>)[k] = r ? [Math.min(r[0], v), Math.max(r[1], v)] : [v, v]
    }
  }
  for (const u of Object.keys(def.units ?? {})) {
    if (!names!.includes(u)) throw new Error(`defineModel "${id}": units names "${u}", but the outputs are: ${names!.join(', ')}`)
  }
  return {
    id,
    inputs: def.inputs,
    units: def.units ?? ({} as { [K in keyof O]?: string }),
    inputNames,
    ranges,
    defaults: () => Object.fromEntries(inputNames.map((n) => [n, def.inputs[n]!.value])) as Values<I>,
    compute: run,
  }
}

/** Snap to the input's grid and keep inside its range. */
export function snapInput(d: InputDef, v: number): number {
  const k = Math.round((v - d.min) / d.step)
  const decimals = Math.max(decimalsOf(d.step), decimalsOf(d.min))
  const snapped = Number((d.min + k * d.step).toFixed(decimals))
  return Math.min(d.max, Math.max(d.min, snapped))
}

/** Digits after the decimal point that a step needs: 0.05 gives 2. */
export function decimalsOf(step: number): number {
  const s = String(step)
  if (s.includes('e-')) return Number(s.split('e-')[1]) + (s.split('e-')[0]!.split('.')[1]?.length ?? 0)
  return s.split('.')[1]?.length ?? 0
}

/**
 * The inputs a step shows: the model's defaults, then each step's entries in order up to this one, so a step that says nothing
 * about an input keeps what the one before it said. Unknown input or step names and values outside the range throw errors that list the right ones.
 */
export function stepInputs<I extends Record<string, InputDef>>(
  model: LiveModel<I, Record<string, OutputValue>>,
  steps: Record<string, Partial<Values<I>>> | undefined,
  stepIds: readonly string[],
  index: number,
): Values<I> {
  const out = { ...model.defaults() } as Record<string, number>
  if (!steps) return out as Values<I>
  for (const id of Object.keys(steps)) {
    if (!stepIds.includes(id)) throw new Error(`<Model> steps names step "${id}", but this slide has: ${stepIds.join(', ')}`)
    for (const [name, v] of Object.entries(steps[id]!)) {
      const d = (model.inputs as Record<string, InputDef>)[name]
      if (!d) throw new Error(`<Model> step "${id}" sets input "${name}", but the model "${model.id}" has: ${model.inputNames.join(', ')}`)
      if (!isFiniteNumber(v) || v < d.min || v > d.max) throw new Error(`<Model> step "${id}": ${name} = ${String(v)} is outside ${d.min}..${d.max}`)
    }
  }
  for (let i = 0; i <= index && i < stepIds.length; i++) {
    const s = steps[stepIds[i]!]
    if (s) Object.assign(out, s)
  }
  return out as Values<I>
}
