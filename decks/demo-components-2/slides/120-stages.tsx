import { defineSlide } from 'slidelab'
import { StagesDemo } from '../components/stages-demo.tsx'

export default defineSlide({
  title: 'Stages',
  steps: ['onset', 'venting', 'runaway', 'spreads'],
  master: { section: 'Work' },
  component: StagesDemo,
})
