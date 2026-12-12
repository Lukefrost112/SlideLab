import { defineSlide } from 'slidelab'
import { NetworkDemo } from '../components/network-demo.tsx'

export default defineSlide({
  title: 'Network',
  steps: ['inside', 'ways', 'equiv', 'total', 'flows'],
  master: { section: 'Work' },
  component: NetworkDemo,
})
