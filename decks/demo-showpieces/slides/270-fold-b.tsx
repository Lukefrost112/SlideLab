import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'After the fold',
  transition: 'fold',
  master: false,
  component: () => <Level index={3} transition="fold" sentence="Go back and the page turns back over, the same way, without a jump." facts={['reversible', 'one slide at a time']} />,
})
