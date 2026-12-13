import { defineModel, simulateSpread } from 'slidelab'

// SAMPLE DATA for the demo, invented: a pack of 40 round cells (see src/live/spread.ts for every assumption). Time in minutes on the slider, seconds inside.
export const CELLS = 40

/** The barrier is quantised to whole per cent, so a drag does not fill the memory of runs with 0.4999 and 0.5001. */
export const runFor = (barrierPercent: number) => simulateSpread({ barrier: Math.round(barrierPercent) / 100 })

export const spread = defineModel({
  name: 'spread',
  inputs: {
    time: { label: 'Minutes after the first cell', unit: 'min', min: 0, max: 6, step: 0.1, value: 0 },
    barrier: { label: 'Heat the barrier stops', unit: '%', min: 0, max: 100, step: 5, value: 0 },
  },
  outputs: ({ time, barrier }) => {
    const run = runFor(barrier)
    return { count: run.countAt(time * 60), hottest: Math.max(...run.temperatureAt(time * 60)) }
  },
  units: { count: `of ${CELLS}`, hottest: '°C' },
})
