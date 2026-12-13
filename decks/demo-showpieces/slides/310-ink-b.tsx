import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'After the ink',
  transition: 'ink',
  master: false,
  component: () => <Level index={3} transition="ink" sentence="Back again, and the ink draws itself in." facts={['reversible', 'no image files']} />,
})
