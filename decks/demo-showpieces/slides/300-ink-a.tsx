import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Before the ink',
  master: false,
  component: () => <Level index={2} transition="ink" sentence="Press next: the next slide spreads like ink in water, from blots that run together." facts={['noise', 'organic edge']} />,
})
