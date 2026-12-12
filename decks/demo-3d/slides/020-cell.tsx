import { defineSlide } from 'slidelab'
import { CellSlide } from '../components/CellSlide.tsx'

export default defineSlide({
  title: 'Cylindrical cell',
  steps: ['whole', 'apart', 'cut', 'heat'],
  pdf: 'all',
  master: false,
  component: () => <CellSlide kind="cylindrical" kicker="Cylindrical cell" title="A steel can around a rolled sandwich" case="Steel can" />,
})
