// The coolant circuits of an electric vehicle, as data: which parts there are, and for each mode which circuits the central valve joins.
// A part sits on a branch of the valve: coolant leaves the valve into the branch (its inlet), runs through the part and returns to the valve (its outlet).
// A mode lists joins: [from, to] means the outlet of branch `from` is connected to the inlet of branch `to`. Following the joins gives the loops.
// All numbers in the demo system are invented sample values, in watts. Positive heat = heat goes into the coolant, negative = the coolant gives it up.

export type PartKind = 'battery' | 'motor' | 'cabin' | 'radiator' | 'chiller' | 'heater'

export interface ThermalPart {
  id: string
  label: string
  kind: PartKind
  /** Where the branch leaves the valve, degrees clockwise from straight up (0 up, 90 right, 180 down, 270 left). */
  angle: number
}

export interface ThermalMode {
  id: string
  label: string
  /** How far the valve rotor has turned in this mode, degrees. Only the picture uses it. */
  valve: number
  /** [from, to]: the outlet of branch `from` flows into the inlet of branch `to`. */
  joins: [string, string][]
  /** W into (positive) or out of (negative) the coolant at each part in this mode. Parts not named exchange nothing. */
  heat: Record<string, number>
  /** The heat pump circuit (drawn as a block next to the chiller): heat it takes from the chiller, electric work, heat it gives away. W. */
  heatPump?: { qIn: number; work: number; qOut: number }
}

export interface ThermalSystemDef { parts: ThermalPart[]; modes: ThermalMode[] }

export class ThermalError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ThermalError'
  }
}

const TOL = 1 // W

/**
 * The closed loops of a mode, each as the list of branches in flow order. Refuses a mode in which any joined branch is a dead end
 * (its outlet goes nowhere or its inlet is fed by nobody), in which a port is used twice, or in which the heat of a loop does not add up to zero.
 */
export function loopsOf(def: ThermalSystemDef, mode: ThermalMode): string[][] {
  const ids = new Set(def.parts.map((p) => p.id))
  const next = new Map<string, string>()
  const fed = new Map<string, string>()
  for (const [a, b] of mode.joins) {
    for (const id of [a, b]) if (!ids.has(id)) throw new ThermalError(`mode '${mode.id}': there is no part '${id}' (parts: ${[...ids].join(', ')})`)
    if (next.has(a)) throw new ThermalError(`mode '${mode.id}': the outlet of '${a}' is joined twice (to '${next.get(a)}' and '${b}')`)
    if (fed.has(b)) throw new ThermalError(`mode '${mode.id}': the inlet of '${b}' is fed twice (from '${fed.get(b)}' and '${a}')`)
    next.set(a, b)
    fed.set(b, a)
  }
  for (const id of new Set([...next.keys(), ...fed.keys()])) {
    if (!next.has(id)) throw new ThermalError(`mode '${mode.id}': '${id}' receives coolant but its outlet goes nowhere, so the loop is not closed`)
    if (!fed.has(id)) throw new ThermalError(`mode '${mode.id}': the outlet of '${id}' is joined, but nothing feeds its inlet, so the loop is not closed`)
  }
  const loops: string[][] = []
  const seen = new Set<string>()
  for (const p of def.parts) {
    if (!next.has(p.id) || seen.has(p.id)) continue
    const loop: string[] = []
    for (let at = p.id; !seen.has(at); at = next.get(at)!) { seen.add(at); loop.push(at) }
    loops.push(loop)
  }
  for (const [id] of Object.entries(mode.heat)) if (!ids.has(id)) throw new ThermalError(`mode '${mode.id}': heat given for an unknown part '${id}'`)
  for (const loop of loops) {
    const sum = loop.reduce((s, id) => s + (mode.heat[id] ?? 0), 0)
    if (Math.abs(sum) > TOL) throw new ThermalError(`mode '${mode.id}': loop ${loop.join(' > ')} takes in ${sum > 0 ? 'more' : 'less'} heat than it gives up (net ${sum} W); at a steady state heat in must equal heat out`)
  }
  for (const [id, q] of Object.entries(mode.heat)) if (q !== 0 && !loops.some((l) => l.includes(id))) throw new ThermalError(`mode '${mode.id}': '${id}' exchanges ${q} W but is in no loop`)
  const hp = mode.heatPump
  if (hp) {
    if (Math.abs(hp.qIn + hp.work - hp.qOut) > TOL) throw new ThermalError(`mode '${mode.id}': the heat pump gives away ${hp.qOut} W but takes in ${hp.qIn} W of heat and ${hp.work} W of work`)
    if (!(hp.qIn >= 0 && hp.work > 0)) throw new ThermalError(`mode '${mode.id}': the heat pump needs work above zero and heat in not below zero`)
    const chiller = def.parts.find((p) => p.kind === 'chiller')
    if (!chiller || Math.abs((mode.heat[chiller.id] ?? 0) + hp.qIn) > TOL) throw new ThermalError(`mode '${mode.id}': the chiller must take exactly the ${hp.qIn} W the heat pump circuit takes in`)
  }
  return loops
}

/** Checks every mode of a system; returns the loops of each. Throws `ThermalError` at the first mode that is not closed or not balanced. */
export function checkSystem(def: ThermalSystemDef): Record<string, string[][]> {
  const ids = def.parts.map((p) => p.id)
  if (new Set(ids).size !== ids.length) throw new ThermalError('two parts have the same id')
  if (def.parts.length < 2) throw new ThermalError('a system needs at least two parts')
  const out: Record<string, string[][]> = {}
  for (const m of def.modes) {
    if (out[m.id]) throw new ThermalError(`two modes are called '${m.id}'`)
    out[m.id] = loopsOf(def, m)
  }
  return out
}

/** A sample system: six branches on one valve. No brand, no real vehicle: invented numbers. */
export const SAMPLE_SYSTEM: ThermalSystemDef = {
  parts: [
    { id: 'cabin', label: 'Cabin', kind: 'cabin', angle: 0 },
    { id: 'radiator', label: 'Radiator', kind: 'radiator', angle: 60 },
    { id: 'chiller', label: 'Chiller', kind: 'chiller', angle: 120 },
    { id: 'heater', label: 'Electric heater', kind: 'heater', angle: 180 },
    { id: 'motor', label: 'Motor and electronics', kind: 'motor', angle: 240 },
    { id: 'battery', label: 'Battery', kind: 'battery', angle: 300 },
  ],
  modes: [
    { id: 'warm-battery', label: 'Warm the battery with motor heat', valve: 0, joins: [['motor', 'battery'], ['battery', 'motor']], heat: { motor: 1500, battery: -1500 } },
    {
      id: 'chiller', label: 'Cool the battery through the chiller', valve: 60,
      joins: [['battery', 'chiller'], ['chiller', 'battery'], ['motor', 'radiator'], ['radiator', 'motor']],
      heat: { battery: 3000, chiller: -3000, motor: 1800, radiator: -1800 }, heatPump: { qIn: 3000, work: 1000, qOut: 4000 },
    },
    { id: 'radiator', label: 'Cool the battery through the radiator', valve: 120, joins: [['battery', 'motor'], ['motor', 'radiator'], ['radiator', 'battery']], heat: { battery: 1200, motor: 800, radiator: -2000 } },
    { id: 'cabin-heat', label: 'Heat the cabin with battery and motor heat', valve: 180, joins: [['battery', 'motor'], ['motor', 'cabin'], ['cabin', 'battery']], heat: { battery: 600, motor: 1400, cabin: -2000 } },
    { id: 'cold-start', label: 'Cold start with the electric heater', valve: 240, joins: [['heater', 'battery'], ['battery', 'cabin'], ['cabin', 'heater']], heat: { heater: 4000, battery: -1000, cabin: -3000 } },
  ],
}
