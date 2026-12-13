import { defineSlide } from 'slidelab'
import { StackedDemo } from '../components/stacked-demo.tsx'

export default defineSlide({
  title: 'Stacked bars',
  steps: ['cells', 'wiring'],
  master: { section: 'Charts' },
  component: StackedDemo,
})
