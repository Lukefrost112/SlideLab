import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'step-no-change',
  steps: ['one', 'two'],
  component: () => <p style={{ position: 'absolute', left: 200, top: 400, margin: 0 }}>Both steps look the same</p>,
})
