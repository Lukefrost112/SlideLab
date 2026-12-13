import { defineModel, exchanger } from 'slidelab'

// SAMPLE: hot water at 90 degC (2 kW/K) heating cold water at 20 degC (3 kW/K) through a wall of a given conductance.
export const exchangerAt = (UA: number, arrangement: 'counter' | 'parallel' = 'counter') => exchanger({ hot: { T: 90, C: 2000 }, cold: { T: 20, C: 3000 }, UA, arrangement })

export const heatx = defineModel({
  name: 'heatx',
  inputs: { UA: { label: 'Wall conductance UA', unit: 'W/K', min: 500, max: 20000, step: 100, value: 4000 } },
  outputs: ({ UA }) => {
    const e = exchangerAt(UA)
    return {
      heat: e.heat,
      effectiveness: e.effectiveness * 100,
      coldOut: e.coldOut,
      hotOut: e.hotOut,
      hotCurve: e.profile.map((p) => [p.x, p.hot] as [number, number]),
      coldCurve: e.profile.map((p) => [p.x, p.cold] as [number, number]),
    }
  },
  units: { heat: 'W', effectiveness: '%', coldOut: '°C', hotOut: '°C' },
})
