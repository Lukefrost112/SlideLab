import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Vehicle',
  master: false,
  component: () => <Level index={0} transition="start" sentence="Where the energy is used: it only has to get you there and home again." facts={['moves', 'carries people']} />,
})
