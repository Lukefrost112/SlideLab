import { defineSlide } from 'slidelab'
import { AnnotateDemo } from '../components/annotate-demo.tsx'

export default defineSlide({
  title: 'Annotate',
  steps: ['cap', 'vent', 'roll', 'pin', 'can'],
  master: { section: 'Build', tone: 'dark' },
  component: AnnotateDemo,
})
