import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Pack',
  transition: 'dive',
  master: false,
  component: () => <Level index={1} transition="dive" sentence="Cells bundled with cooling, wiring and a controller that watches every one of them." facts={['cooling', 'controller']} />,
})
