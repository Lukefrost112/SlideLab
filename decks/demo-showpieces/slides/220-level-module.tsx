import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Module',
  transition: 'rise',
  master: false,
  component: () => <Level index={2} transition="rise" sentence="A handful of cells joined side by side, so that one can be swapped for a whole row." facts={['joined cells', 'one row']} />,
})
