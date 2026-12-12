import { defineSlide } from 'slidelab'
import { LayersDemo } from '../components/layers-demo.tsx'

export default defineSlide({
  title: 'LayerStack',
  steps: ['layers', 'curve', 'wool'],
  master: { section: 'Build' },
  component: LayersDemo,
})
