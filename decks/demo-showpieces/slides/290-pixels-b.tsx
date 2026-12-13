import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'After the pixels',
  transition: 'pixels',
  master: false,
  component: () => <Level index={1} transition="pixels" sentence="Going back takes the squares away again in the reverse order." facts={['reversible', 'cheap']} />,
})
