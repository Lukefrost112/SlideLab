import { defineSlide } from 'slidelab'
import { KeyIdeaDemo } from '../components/keyidea-demo.tsx'

export default defineSlide({
  title: 'Key idea',
  steps: ['sentence', 'key'],
  master: { section: 'Work' },
  component: KeyIdeaDemo,
})
