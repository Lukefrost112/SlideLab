import { defineSlide } from 'slidelab'
import { HeatPathDemo } from '../components/heatpath-demo.tsx'

export default defineSlide({
  title: 'Heat path',
  steps: ['inside', 'outside', 'flows', 'stairs'],
  master: { section: 'Work' },
  component: HeatPathDemo,
})
