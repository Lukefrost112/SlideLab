import { defineSlide } from 'slidelab'
import { Contents } from '../components/Contents.tsx'
import { MOVES, TOPICS } from '../components/list.ts'

export default defineSlide({
  title: 'Pick a move',
  master: false,
  notes: 'Click a line to open that slide.',
  component: () => <Contents title="Pick a move" topics={TOPICS.filter((t) => MOVES.includes(t))} />,
})
