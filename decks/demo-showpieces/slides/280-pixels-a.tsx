import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Before the pixels',
  master: false,
  component: () => <Level index={0} transition="pixels" sentence="Press next: the next slide comes in square by square, in an order that is the same every time." facts={['a grid of 32 by 18', 'fixed shuffle']} />,
})
