import { defineModel, pumpCurve } from 'slidelab'

// SAMPLE: a small coolant pump, 80 kPa at no flow and no pressure at 40 L/min, and a channel that drops 40 kPa at 20 L/min when it is 10 mm wide
// (turbulent: the drop goes with the square of the flow). The pump and motor together turn 45 % of the electric power into flow power. All invented.
export const pumpcool = defineModel({
  name: 'pumpcool',
  inputs: {
    flow: { label: 'Flow', unit: 'L/min', min: 2, max: 20, step: 1, value: 10 },
    widthMm: { label: 'Channel width', unit: 'mm', min: 5, max: 14, step: 1, value: 10 },
  },
  outputs: ({ flow, widthMm }) => {
    const r = pumpCurve({ flow, widthMm })
    return { drop: r.atFlow.drop, power: r.atFlow.electricW, powerDouble: pumpCurve({ flow: 2 * flow, widthMm }).atFlow.electricW, hydraulic: r.atFlow.hydraulicW }
  },
  units: { drop: 'kPa', power: 'W', powerDouble: 'W', hydraulic: 'W' },
})
