import { Question, Slide } from 'slidelab'
import { Sample } from './Sample.tsx'

export function QuestionDemo() {
  return (
    <Slide>
      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Question
          question="Which part of the heat path costs the most degrees?"
          options={['The jelly roll', 'The can', 'The thermal pad', 'The cold plate']}
          answer={2}
          optionsAt="options"
          answerAt="answer"
          explain="The pad: 15 K of the 40 K, because its resistance (1.5 K/W) is the largest."
        />
      </div>
      <Sample>values from the heat-path slide</Sample>
    </Slide>
  )
}
