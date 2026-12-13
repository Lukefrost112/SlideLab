import { defineSlide } from 'slidelab'
import { Level } from '../components/Level.tsx'

export default defineSlide({
  title: 'Before the fold',
  master: false,
  component: () => <Level index={2} transition="fold" sentence="Press next: this page turns like the page of a book, and the next one is already under it." facts={['hinged on the left', 'shaded as it turns']} />,
})
