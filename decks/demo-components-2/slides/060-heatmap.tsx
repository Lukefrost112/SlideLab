import { defineSlide } from 'slidelab'
import { HeatmapDemo } from '../components/heatmap-demo.tsx'

export default defineSlide({
  title: 'Heatmap',
  steps: ['cool', 'warm', 'hot'],
  master: { section: 'Charts' },
  component: HeatmapDemo,
})
