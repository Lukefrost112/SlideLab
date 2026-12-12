import { defineSlide } from 'slidelab'
import { MatrixDemo } from '../components/matrix-demo.tsx'

export default defineSlide({
  title: 'Matrix',
  steps: ['heat', 'cost', 'safety', 'tally'],
  master: { section: 'Charts' },
  component: MatrixDemo,
})
