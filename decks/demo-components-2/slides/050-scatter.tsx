import { defineSlide } from 'slidelab'
import { ScatterDemo } from '../components/scatter-demo.tsx'

export default defineSlide({
  title: 'Scatter',
  steps: ['a', 'b', 'c'],
  master: { section: 'Charts', tone: 'dark' },
  component: ScatterDemo,
})
