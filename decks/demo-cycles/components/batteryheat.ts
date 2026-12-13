import { arrhenius, defineModel, heatSplit, slab } from 'slidelab'

// SAMPLE values, all invented for the demo. Cell: 60 Ah, 1 mOhm, entropy coefficient dU/dT = -0.1 mV/K, 25 degC.
export const heatsplit = defineModel({
  name: 'heatsplit',
  inputs: {
    cRate: { label: 'Speed', unit: 'C', min: 0.1, max: 3, step: 0.1, value: 1 },
    // not shown as a slider: the steps set it. +1 discharge, -1 charge.
    dir: { label: 'Direction', min: -1, max: 1, step: 2, value: 1 },
  },
  outputs: ({ cRate, dir }) => {
    const s = heatSplit({ cRate, direction: dir > 0 ? 'discharge' : 'charge' })
    return { resistive: s.resistive, reaction: s.reaction, total: s.total, current: Math.abs(s.current) }
  },
  units: { resistive: 'W', reaction: 'W', total: 'W', current: 'A' },
})

// SAMPLE: a 10 mm thick cell (L = 5 mm), k = 1 W/(m K) across the thickness, 25 kW/m3 of heat (5 W in a 0.2 L cell), coolant at 25 degC.
export const SLAB = { halfThicknessMm: 5, k: 1, qGen: 25000, fluidC: 25 }
export const biot = defineModel({
  name: 'biot',
  inputs: { h: { label: 'Cooling strength h', unit: 'W/m²K', min: 5, max: 300, step: 5, value: 15 } },
  outputs: ({ h }) => {
    const r = slab({ ...SLAB, h })
    return { Bi: r.Bi, midRise: r.midRise, faceRise: r.faceRise, midC: r.midC }
  },
  units: { Bi: '', midRise: 'K', faceRise: 'K', midC: '°C' },
})

// SAMPLE: ageing by heat, one mechanism, 10 years of life at 25 degC. A model, not a measurement.
export const rate = defineModel({
  name: 'rate',
  inputs: {
    tempC: { label: 'Cell temperature', unit: '°C', min: 0, max: 60, step: 1, value: 25 },
    eaKJ: { label: 'Activation energy', unit: 'kJ/mol', min: 30, max: 80, step: 10, value: 50 },
  },
  outputs: ({ tempC, eaKJ }) => {
    const a = arrhenius({ tempC, eaKJ })
    return { rate: a.rate, life: a.lifeYears }
  },
  units: { rate: '×', life: 'years' },
})
