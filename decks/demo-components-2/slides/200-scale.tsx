import { defineSlide } from 'slidelab'
import { ScaleDemo } from '../components/scale-demo.tsx'

export default defineSlide({
  title: 'Scale',
  steps: ['inside', 'cell', 'pack', 'ratio'],
  master: { section: 'Work' },
  component: ScaleDemo,
})
