import { defineSlide } from 'slidelab'
import { ZoomDemo } from '../components/zoom-demo.tsx'

export default defineSlide({
  title: 'Zoom',
  steps: ['whole', 'pack', 'group', 'sensor'],
  master: { section: 'Work' },
  component: ZoomDemo,
})
