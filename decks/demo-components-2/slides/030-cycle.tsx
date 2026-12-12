import { defineSlide } from 'slidelab'
import { CycleDemo } from '../components/cycle-demo.tsx'

export default defineSlide({
  title: 'Cycle',
  steps: ['start', 'compress', 'condense', 'throttle', 'evaporate'],
  master: { section: 'Work' },
  component: CycleDemo,
})
