import { defineSlide } from 'slidelab'
import { ZonesDemo } from '../components/zones-demo.tsx'

export default defineSlide({
  title: 'Zones',
  steps: ['rest', 'warm', 'loss'],
  master: { section: 'Work' },
  component: ZonesDemo,
})
