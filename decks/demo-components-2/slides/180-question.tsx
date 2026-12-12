import { defineSlide } from 'slidelab'
import { QuestionDemo } from '../components/question-demo.tsx'

export default defineSlide({
  title: 'Question',
  steps: ['question', 'options', 'answer'],
  master: { section: 'Work' },
  component: QuestionDemo,
})
