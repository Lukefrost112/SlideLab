import { defineSlide } from 'slidelab'
import { Contents } from '../components/Contents.tsx'
import { MOVES, TOPICS } from '../components/list.ts'

export default defineSlide({
  title: 'Pick a number',
  master: false,
  notes: 'Click a line to open that slide. Press o for pictures of all slides. Next page: the moves.',
  component: () => <Contents title="Pick a number" topics={TOPICS.filter((t) => !MOVES.includes(t))} />,
})
