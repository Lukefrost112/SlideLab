import { defineSlide } from 'slidelab'
import { UnitsDemo } from '../components/units-demo.tsx'

export default defineSlide({
  title: 'Units',
  steps: ['start', 'warm', 'hot', 'fixed'],
  master: { section: 'Work' },
  component: UnitsDemo,
})
