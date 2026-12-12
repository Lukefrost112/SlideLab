import { defineDeck } from 'slidelab'
import { Thermometer } from './components/Thermometer.tsx'

// Graphite and off-white. The only saturated colours are the thermal ramp (components/ramp.ts), and they always mean degrees.
export default defineDeck({
  title: 'Keeping a battery cool',
  theme: 'signal',
  master: Thermometer,
  defaults: { transition: 'fade' },
  pdf: { maxMB: 25, fileName: 'keeping-a-battery-cool.pdf' },
})
