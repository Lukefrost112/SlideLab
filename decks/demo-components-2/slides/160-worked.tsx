import { defineSlide } from 'slidelab'
import { WorkedDemo } from '../components/worked-demo.tsx'

export default defineSlide({
  title: 'Worked example',
  steps: ['symbols', 'mass', 'heat', 'rise', 'result'],
  master: { section: 'Work' },
  component: WorkedDemo,
})
