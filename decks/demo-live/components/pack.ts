import { defineModel, thermal } from 'slidelab'

// SAMPLE DATA for the demo, invented: a module of cells, not a measured product. SI units inside, minutes for the plots.
export const RESISTANCE = 0.008 // ohm, internal resistance of the module
export const LIMIT = 45 // degC, the temperature the module should stay under
export const AMBIENT = 25 // degC
const DT = 5 // s, solver step
const HORIZON = 3600 // s, the plots show one hour

const minutes = (t: readonly number[], T: readonly number[]) => thermal.thin(t.map((s, i) => [s / 60, T[i]!] as [number, number]), 180)

const current = { label: 'Charging current', unit: 'A', min: 0, max: 250, step: 5, value: 100 }

/** One module that warms with the heat of its own resistance and gives it up to the air. */
export const heating = defineModel({
  name: 'heating',
  inputs: { current },
  outputs: ({ current }) => {
    const body = { capacity: 5400, conductance: 5, ambient: AMBIENT }
    const heat = thermal.jouleHeat(current, RESISTANCE)
    const run = thermal.lumpedCurve(body, heat, { t: HORIZON, dt: DT })
    return {
      heat, // W
      settles: thermal.steadyTemperature(body, heat), // degC, where it ends up if left long enough
      reach: thermal.lumpedTimeToReach(body, heat, LIMIT), // s, null when it never gets there
      curve: minutes(run.t, run.temperature),
    }
  },
  units: { heat: 'W', settles: '°C' },
})

/** The same module with a wax layer that melts at 40 degC; the amount of wax is the input. Heat fixed at 200 W. */
export const melting = defineModel({
  name: 'melting',
  inputs: { wax: { label: 'Wax in the module', unit: 'kg', min: 0, max: 1.5, step: 0.1, value: 0.5 } },
  outputs: ({ wax }) => {
    const base = { capacitySolid: 5400, capacityLiquid: 5400, latent: 0, meltAt: 40, conductance: 5, ambient: AMBIENT }
    const withWax = { ...base, capacitySolid: 5400 + 2000 * wax, capacityLiquid: 5400 + 2200 * wax, latent: 200000 * wax }
    const a = thermal.simulateMelting(withWax, 200, { t: HORIZON, dt: DT })
    const b = thermal.simulateMelting(base, 200, { t: HORIZON, dt: DT })
    const start = wax > 0 ? thermal.crossingTime(a.t, a.temperature, 40 - 1e-9) : null
    const end = wax > 0 ? thermal.crossingTime(a.t, a.liquid, 1 - 1e-9) : null
    return {
      curve: minutes(a.t, a.temperature),
      without: minutes(b.t, b.temperature),
      reach: thermal.crossingTime(a.t, a.temperature, LIMIT), // s, null: not within the hour
      reachWithout: thermal.crossingTime(b.t, b.temperature, LIMIT),
      plateau: start !== null && end !== null ? end - start : null, // s: how long it sits at the melting temperature
      meltStart: start,
      meltEnd: end,
    }
  },
})

const WATER = 4180 // J/(kg K)
const LITRE_PER_MIN = 1 / 60 // kg/s per L/min of water

/** The module cooled by water: two inputs. Steady state, water in at 25 degC. */
export const cooled = defineModel({
  name: 'cooled',
  inputs: { current, flow: { label: 'Coolant flow', unit: 'L/min', min: 0.2, max: 6, step: 0.1, value: 1.5 } },
  outputs: ({ current, flow }) => {
    const UA = 20 // W/K, surface between module and water
    const heat = thermal.jouleHeat(current, RESISTANCE)
    const steady = (f: number) => AMBIENT + heat / thermal.coolingConductance(UA, f * LITRE_PER_MIN, WATER)
    const curve = Array.from({ length: 59 }, (_, i) => [0.2 + i * 0.1, steady(0.2 + i * 0.1)] as [number, number])
    return {
      heat,
      rise: thermal.coolantRise(heat, flow * LITRE_PER_MIN, WATER), // K the water warms by on its way through
      steady: steady(flow), // degC
      curve,
      here: [[flow, steady(flow)]] as [number, number][],
    }
  },
  units: { heat: 'W', rise: 'K', steady: '°C' },
})

export const CELLS = 12

/** A row of cells along one cooling channel: the water warms as it goes. Steady state, 0.5 L/min. */
export const channel = defineModel({
  name: 'channel',
  inputs: { current },
  outputs: ({ current }) => {
    const heat = thermal.jouleHeat(current, RESISTANCE)
    const T = thermal.coolantRow({ cells: CELLS, heatPerCell: heat / CELLS, inlet: AMBIENT, flow: 0.5 * LITRE_PER_MIN, specificHeat: WATER, cellConductance: 2 })
    return { heat, cells: T.map((v, i) => [i, v] as [number, number]), hottest: Math.max(...T), spread: Math.max(...T) - Math.min(...T) }
  },
  units: { heat: 'W', hottest: '°C', spread: 'K' },
})
