import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Vehicle',
  transition: 'drop',
  master: false,
  component: () => <Level index={0} transition="drop" sentence="And back up: everything above depends on what happens down there." facts={['moves', 'carries people']} />,
})
