import { defineSlide } from 'slidelab'
import { CellSlide } from '../components/CellSlide.tsx'

export default defineSlide({
  title: 'Pouch cell',
  steps: ['whole', 'apart', 'cut', 'heat'],
  pdf: 'all',
  master: false,
  component: () => <CellSlide kind="pouch" kicker="Pouch cell" title="The same stack in a foil bag" case="Foil pouch" />,
})
