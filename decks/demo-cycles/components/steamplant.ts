import { defineModel, rankine } from 'slidelab'

// SAMPLE: a steam power cycle, water, 0.1 bar in the condenser (46 degC), turbine and pump 85 % efficient (invented). The boiler pressure and the
// temperature of the steam into the turbine are the inputs; the sliders stay in the range where the steam is superheated.
export const CONDENSER_BAR = 0.1
export const plant = (boilerBar: number, inletTemp: number) => rankine({ boilerBar, condenserBar: CONDENSER_BAR, inletTemp, turbineEfficiency: 0.85, pumpEfficiency: 0.85 })

export const steam = defineModel({
  name: 'steamplant',
  inputs: {
    boilerBar: { label: 'Boiler pressure', unit: 'bar', min: 10, max: 100, step: 5, value: 30 },
    inletTemp: { label: 'Steam temperature', unit: '°C', min: 350, max: 550, step: 10, value: 400 },
  },
  outputs: ({ boilerBar, inletTemp }) => {
    const c = plant(boilerBar, inletTemp)
    return { work: c.netWork / 1000, efficiency: c.efficiency * 100, carnot: c.carnot * 100, wet: (1 - c.exitQuality) * 100 }
  },
  units: { work: 'kJ/kg', efficiency: '%', carnot: '%', wet: '%' },
})
