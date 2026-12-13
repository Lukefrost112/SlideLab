import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Cell',
  transition: 'tower',
  master: false,
  component: () => <Level index={3} transition="tower" sentence="Where the chemistry happens: lithium moves between two layers and the charge comes out." facts={['charge', 'heat']} />,
})
