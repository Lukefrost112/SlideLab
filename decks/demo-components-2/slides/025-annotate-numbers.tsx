import { defineSlide } from 'slidelab'
import { AnnotateNumbersDemo } from '../components/annotate-demo.tsx'

export default defineSlide({
  title: 'Annotate with numbers',
  steps: ['one', 'two', 'three', 'four'],
  master: { section: 'Build' },
  component: AnnotateNumbersDemo,
})
