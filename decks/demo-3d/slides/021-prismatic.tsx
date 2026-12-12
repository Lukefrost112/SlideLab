import { defineSlide } from 'slidelab'
import { CellSlide } from '../components/CellSlide.tsx'

export default defineSlide({
  title: 'Prismatic cell',
  steps: ['whole', 'apart', 'cut', 'heat'],
  pdf: 'all',
  master: false,
  component: () => <CellSlide kind="prismatic" kicker="Prismatic cell" title="A flat stack in a rectangular can" case="Aluminium can" />,
})
