import { defineSlide } from 'slidelab'

export default defineSlide({
  title: 'off-stage',
  component: () => <p style={{ position: 'absolute', left: 1700, top: 400, margin: 0, whiteSpace: 'nowrap' }}>This runs off the right edge</p>,
})
