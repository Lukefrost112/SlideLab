import { airSourceHeatPump, cabinCooling, defineModel } from 'slidelab'

// SAMPLE DATA for the demo, not a measured product: a refrigerant circuit like the one in an electric car, heating the cabin.
// R1234yf, refrigerant 10 K colder than the outdoor air, 50 degC condensing, 5 K superheat and subcooling, 3 kW of heat wanted.
// The compressor's isentropic efficiency falls with the pressure ratio (a plausible shape, invented numbers).
export const HEAT_DEMAND = 3000 // W of heat the cabin needs

export const carCycle = (outdoor: number) => airSourceHeatPump({ outdoor, heat: HEAT_DEMAND })

/** Summer, the same circuit as an air conditioner: 3 kW out of a 25 degC cabin into 35 degC air (invented conditions). */
export const hotDay = () => cabinCooling({ outdoor: 35, load: HEAT_DEMAND })

const outdoor = { label: 'Outdoor temperature', unit: '°C', min: -20, max: 20, step: 1, value: 5 }

export const heating = defineModel({
  name: 'heatpump',
  inputs: { outdoor },
  outputs: ({ outdoor }) => {
    const c = carCycle(outdoor)
    const curve = Array.from({ length: 41 }, (_, i) => [-20 + i, carCycle(-20 + i).copHeating] as [number, number])
    return { cop: c.copHeating, power: c.work, heater: HEAT_DEMAND, ratio: c.pressureRatio, curve, here: [[outdoor, c.copHeating]] as [number, number][] }
  },
  units: { cop: '', power: 'W', heater: 'W' },
})
