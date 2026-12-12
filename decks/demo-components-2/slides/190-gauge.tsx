import { defineSlide } from 'slidelab'
import { GaugeDemo } from '../components/gauge-demo.tsx'

export default defineSlide({
  title: 'Gauge',
  steps: ['idle', 'drive', 'fast', 'fault'],
  master: { section: 'Work' },
  component: GaugeDemo,
})
