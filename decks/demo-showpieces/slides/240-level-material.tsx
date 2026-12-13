import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Material',
  transition: 'lift',
  master: false,
  component: () => <Level index={4} transition="lift" sentence="Layers of atoms that hold lithium: this is where heat and ageing start." facts={['lithium', 'layers']} />,
})
