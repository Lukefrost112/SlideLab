import { defineSlide } from 'slidelab'
import { BeforeAfterDemo } from '../components/beforeafter-demo.tsx'

export default defineSlide({
  title: 'BeforeAfter',
  steps: ['start', 'left', 'right'],
  master: { section: 'Compare' },
  component: BeforeAfterDemo,
})
