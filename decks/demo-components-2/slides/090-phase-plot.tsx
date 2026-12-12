import { defineSlide } from 'slidelab'
import { PhaseDemo } from '../components/phase-demo.tsx'

export default defineSlide({
  title: 'Phase plot',
  steps: ['ab', 'bc', 'cd', 'de', 'ea', 'net'],
  master: { section: 'Work' },
  component: PhaseDemo,
})
