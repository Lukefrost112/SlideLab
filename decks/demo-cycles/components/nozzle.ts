import { defineModel, nozzleFlow } from 'slidelab'

// SAMPLE: air from a reservoir at 500 kPa and 600 K through a nozzle whose exit is wider or narrower than its throat. Isentropic, shock-free design flow.
export const P0 = 500e3
export const T0 = 600
export const nozzleAt = (exitRatio: number) => nozzleFlow({ p0: P0, T0, inletToThroat: 2.6, exitToThroat: exitRatio })

const curve = (f: ReturnType<typeof nozzleAt>, pick: (p: ReturnType<typeof nozzleAt>['points'][number]) => number) => f.points.map((p) => [p.x, pick(p)] as [number, number])

export const nozzle = defineModel({
  name: 'nozzle',
  inputs: { exitRatio: { label: 'Exit area over throat area', unit: '×', min: 1.1, max: 6, step: 0.05, value: 1.69 } },
  outputs: ({ exitRatio }) => {
    const f = nozzleAt(exitRatio)
    return {
      mach: f.exit.M,
      speed: f.exit.v,
      exitT: f.exit.T - 273.15,
      flowKgS: f.massFlow,
      machCurve: curve(f, (p) => p.M),
      pressureCurve: curve(f, (p) => p.p / P0),
      tempCurve: curve(f, (p) => p.T / T0),
    }
  },
  units: { mach: '', speed: 'm/s', exitT: '°C', flowKgS: 'kg/s' },
})
